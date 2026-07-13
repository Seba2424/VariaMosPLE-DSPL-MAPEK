const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { exec } = require('child_process');
const knowledge = require('./knowledge');

async function runDeploymentPipeline(payload) {
  const projectName = payload.projectName || 'variamos_demo';
  console.log('------------------------------------------------------------');
  console.log(`[EXECUTE] Iniciando pipeline de derivación para: "${projectName}"`);

  knowledge.setDeploymentState(payload);
  knowledge.persistDeploymentState();

  const productLines = payload.productLines || [];
  let elements = [];
  let relationships = [];
  if (productLines.length > 0 && productLines[0].domainEngineering) {
    const models = productLines[0].domainEngineering.models || [];
    if (models.length > 0) {
      elements = models[0].elements || [];
      relationships = models[0].relationships || [];
    }
  }

  const selectedIds = new Set(
    elements
      .filter((el) => el.properties && el.properties.some((prop) => prop.name === 'Selected' && prop.value === 'Selected'))
      .map((el) => el.id)
  );

  const selectedElements = elements.filter((el) => selectedIds.has(el.id));
  console.log(`[EXECUTE] Características activas en K (${selectedElements.length}):`, selectedElements.map(el => el.name));

  const relatedTargetIds = new Set();
  relationships.forEach((rel) => {
    if (selectedIds.has(rel.sourceId)) {
      relatedTargetIds.add(rel.targetId);
    }
  });

  const activeElements = elements.filter((el) => {
    return selectedIds.has(el.id) || relatedTargetIds.has(el.id);
  });

  const targetsMap = new Map();

  activeElements.forEach((el) => {
    if (el.type === "ArchitectureComponent") {
      const artProp = el.properties ? el.properties.find((prop) => prop.name === 'artifact_url' || prop.name === 'artifact url') : null;
      if (artProp && artProp.value) {
        targetsMap.set(el.name, artProp.value);
      }
    }
  });

  selectedElements.forEach((el) => {
    if (knowledge.FEATURE_URL_FALLBACK[el.name]) {
      const fallbackUrl = knowledge.FEATURE_URL_FALLBACK[el.name];
      if (!Array.from(targetsMap.values()).includes(fallbackUrl)) {
        console.log(`[PLAN/FALLBACK] Auto-sanación: Asociando "${el.name}" a asset "${fallbackUrl}"`);
        targetsMap.set(el.name, fallbackUrl);
      }
    }
  });

  const targets = Array.from(targetsMap.entries()).map(([name, url]) => ({ name, url }));
  console.log(`[PLAN] URLs de recursos externos detectadas (${targets.length}):`);
  targets.forEach(t => console.log(` - [${t.name}]: ${t.url} (URL completa: ${knowledge.BASE_REPO_URL}${t.url})`));

  const downloadPromises = targets.map((target) => {
    const fullUrl = knowledge.BASE_REPO_URL + target.url;
    console.log(`[EXECUTE] Iniciando descarga: ${fullUrl}`);
    return axios.get(fullUrl)
      .then((response) => {
        console.log(`[EXECUTE] Descarga completa: ${target.name}`);
        return `<!-- Inicio de Componente: ${target.name} -->\n${response.data}\n<!-- Fin de Componente: ${target.name} -->`;
      })
      .catch((error) => {
        console.error(`[EXECUTE] Fallo descarga de "${target.name}" (${fullUrl}):`, error.message);
        return `<!-- Error al cargar característica "${target.name}" desde ${fullUrl}: ${error.message} -->`;
      });
  });

  const htmlSnippets = await Promise.all(downloadPromises);
  const compiledContent = htmlSnippets.join('\n');
  const currentAutonomicState = knowledge.getAutonomicState();

  const htmlContent = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${projectName}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;700&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Outfit', sans-serif; }
  </style>
</head>
<body class="bg-gray-50 min-h-screen flex flex-col justify-between">
  <div>
    <header class="bg-slate-800 text-white shadow-md">
      <div class="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
        <div class="flex items-center space-x-3">
          <span class="text-3xl"></span>
          <div>
            <h1 class="text-xl font-bold tracking-tight">${projectName}</h1>
            <p class="text-xs text-slate-300">Configuración y visualización de activos derivados</p>
          </div>
        </div>
        <div class="bg-slate-700 px-4 py-2 rounded-lg border border-slate-600 text-xs font-semibold">
          Derivación Activa: ${currentAutonomicState.toUpperCase()}
        </div>
      </div>
    </header>

    <main class="max-w-7xl mx-auto px-6 py-10 w-full">
      <div id="spl-container" class="bg-gray-100 p-6 rounded-xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        ${compiledContent || `
          <div class="col-span-full bg-gray-50 border border-dashed border-gray-300 rounded-xl p-12 text-center">
            <span class="text-4xl"></span>
            <h3 class="mt-4 text-lg font-medium text-gray-900">Sin componentes seleccionados</h3>
            <p class="mt-1 text-sm text-gray-500">Configure características en su modelador para derivar dinámicamente.</p>
          </div>
        `}
      </div>
    </main>
  </div>

  <footer class="bg-white border-t border-gray-200 py-6 text-center text-xs text-gray-400 mt-12">
    <div>&copy; 2026 ${projectName} • Generado dinámicamente y adaptado de forma autónoma (MAPE-K).</div>
  </footer>
</body>
</html>`;

  const distPath = path.join(__dirname, 'dist');
  if (!fs.existsSync(distPath)) {
    fs.mkdirSync(distPath, { recursive: true });
  }

  fs.writeFileSync(path.join(distPath, 'index.html'), htmlContent);
  console.log('[EXECUTE] Archivo index.html generado en dist/ con éxito.');

  console.log('[EXECUTE] Levantando contenedor Nginx en puerto 8085 (dspl_real_app)...');
  return new Promise((resolve) => {
    exec('docker rm -f dspl_real_app', (rmErr) => {
      const absoluteDistPath = path.resolve(distPath);
      const runCmd = `docker run -d -p 8085:80 -v "${absoluteDistPath}":/usr/share/nginx/html --name dspl_real_app nginx:alpine`;

      exec(runCmd, (runErr, stdout) => {
        if (runErr) {
          console.warn('[EXECUTE] Advertencia: No se pudo levantar el contenedor en Docker:', runErr.message);
          resolve({
            success: true,
            derivedFeatures: selectedElements.map(el => el.name),
            distPath: absoluteDistPath,
            warning: runErr.message
          });
        } else {
          console.log(`[EXECUTE] Despliegue finalizado de forma atómica en el puerto 8085. ID: ${stdout.trim()}`);
          resolve({
            success: true,
            derivedFeatures: selectedElements.map(el => el.name),
            distPath: absoluteDistPath
          });
        }
      });
    });
  });
}

module.exports = {
  runDeploymentPipeline
};
