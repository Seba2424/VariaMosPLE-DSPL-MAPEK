const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const app = express();

const BASE_REPO_URL = "https://raw.githubusercontent.com/Seba2424/dspl-core-assets/main/domains/gestor_aire/";

app.use(cors());
app.use(express.json());

// Base de conocimiento en memoria para guardar el último estado de derivación
let lastDeployment = { projectName: 'Ninguno', productLines: [] };

// Endpoint GET para monitoreo de la base de conocimiento
app.get('/api/v1/dspl/status', (req, res) => {
  res.status(200).json(lastDeployment);
});

// Endpoint POST para derivación genérica (Fase Execute)
app.post('/api/v1/dspl/deploy', async (req, res) => {
  console.log('------------------------------------------------------------');
  console.log('📬 Solicitud de derivación genérica recibida');

  try {
    const projectName = req.body.projectName || 'variamos_demo';
    lastDeployment = req.body;
    console.log(`Proyecto: "${projectName}"`);

    // 1. Filtrado dinámico de características seleccionadas y sus relaciones
    const productLines = req.body.productLines || [];
    let elements = [];
    let relationships = [];
    if (productLines.length > 0 && productLines[0].domainEngineering) {
      const models = productLines[0].domainEngineering.models || [];
      if (models.length > 0) {
        elements = models[0].elements || [];
        relationships = models[0].relationships || [];
      }
    }

    // Identificar IDs de elementos directamente seleccionados
    const selectedIds = new Set(
      elements
        .filter((el) => el.properties && el.properties.some((prop) => prop.name === 'Selected' && prop.value === 'Selected'))
        .map((el) => el.id)
    );

    const selectedElements = elements.filter((el) => selectedIds.has(el.id));
    console.log(`Características seleccionadas (${selectedElements.length}):`, selectedElements.map(el => el.name));

    // Identificar IDs de componentes/elementos relacionados (implementados por las características seleccionadas)
    const relatedTargetIds = new Set();
    relationships.forEach((rel) => {
      if (selectedIds.has(rel.sourceId)) {
        relatedTargetIds.add(rel.targetId);
      }
    });

    // Elementos activos son los seleccionados directamente + los relacionados por relaciones desde los seleccionados
    const activeElements = elements.filter((el) => {
      return selectedIds.has(el.id) || relatedTargetIds.has(el.id);
    });

    // 2. Extraer propiedades artifact_url de los elementos activos
    const targets = activeElements.map((el) => {
      const artProp = el.properties ? el.properties.find((prop) => prop.name === 'artifact_url' || prop.name === 'artifact url') : null;
      return {
        name: el.name,
        url: artProp ? artProp.value : null
      };
    }).filter((t) => t.url != null);

    console.log(`URLs de recursos externos detectadas (${targets.length}):`);
    targets.forEach(t => console.log(` - [${t.name}]: ${t.url} (URL completa: ${BASE_REPO_URL}${t.url})`));

    // 3. Recuperación asíncrona y concurrente de los assets
    const downloadPromises = targets.map((target) => {
      const fullUrl = BASE_REPO_URL + target.url;
      console.log(`Iniciando descarga: ${fullUrl}`);
      return fetch(fullUrl)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Estado HTTP ${response.status}`);
          }
          return response.text();
        })
        .then((htmlCode) => {
          console.log(`Descarga completa: ${target.name}`);
          return `<!-- Inicio de Componente: ${target.name} -->\n${htmlCode}\n<!-- Fin de Componente: ${target.name} -->`;
        })
        .catch((error) => {
          console.error(`Fallo descarga de "${target.name}" (${fullUrl}):`, error.message);
          return `<!-- Error al cargar característica "${target.name}" desde ${fullUrl}: ${error.message} -->`;
        });
    });

    const htmlSnippets = await Promise.all(downloadPromises);
    const compiledContent = htmlSnippets.join('\n');

    // 4. Ensamblaje agnóstico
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
    <!-- Encabezado genérico del producto derivado -->
    <header class="bg-slate-800 text-white shadow-md">
      <div class="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
        <div class="flex items-center space-x-3">
          <span class="text-3xl">🧩</span>
          <div>
            <h1 class="text-xl font-bold tracking-tight">${projectName}</h1>
            <p class="text-xs text-slate-300">Configuración y visualización de activos derivados</p>
          </div>
        </div>
        <div class="bg-slate-700 px-4 py-2 rounded-lg border border-slate-600 text-xs font-semibold">
          Derivación Activa
        </div>
      </div>
    </header>

    <!-- Grid de inyección genérico -->
    <main class="max-w-7xl mx-auto px-6 py-10 w-full">
      <div id="spl-container" class="bg-gray-100 p-6 rounded-xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        ${compiledContent || `
          <div class="col-span-full bg-gray-50 border border-dashed border-gray-300 rounded-xl p-12 text-center">
            <span class="text-4xl">📭</span>
            <h3 class="mt-4 text-lg font-medium text-gray-900">Sin componentes seleccionados</h3>
            <p class="mt-1 text-sm text-gray-500">Configure características en su modelador para derivar dinámicamente.</p>
          </div>
        `}
      </div>
    </main>
  </div>

  <!-- Footer genérico -->
  <footer class="bg-white border-t border-gray-200 py-6 text-center text-xs text-gray-400 mt-12">
    <div>&copy; 2026 ${projectName} • Generado automáticamente mediante pipeline de derivación genérico.</div>
  </footer>
</body>
</html>`;

    // Escribir el archivo final index.html en dist/
    const distPath = path.join(__dirname, 'dist');
    if (!fs.existsSync(distPath)) {
      fs.mkdirSync(distPath, { recursive: true });
    }

    fs.writeFileSync(path.join(distPath, 'index.html'), htmlContent);
    console.log('Archivo index.html generado en dist/ con éxito.');

    // 5. Despliegue Físico
    console.log('Levantando contenedor Nginx en puerto 8085 (dspl_real_app)...');
    exec('docker rm -f dspl_real_app', (rmErr) => {
      const absoluteDistPath = path.resolve(distPath);
      const runCmd = `docker run -d -p 8085:80 -v "${absoluteDistPath}":/usr/share/nginx/html --name dspl_real_app nginx:alpine`;

      exec(runCmd, (runErr, stdout, stderr) => {
        if (runErr) {
          console.warn('Advertencia: No se pudo levantar el contenedor en Docker (servicio Docker no disponible):', runErr.message);
          return res.status(200).json({
            message: 'Derivación genérica exitosa (Docker no se pudo ejecutar en el host, archivos generados en dist/)',
            derivedFeatures: selectedElements.map(el => el.name),
            distPath: absoluteDistPath,
            warning: runErr.message
          });
        }
        console.log(`Despliegue finalizado de forma atómica en el puerto 8085. ID: ${stdout.trim()}`);
        return res.status(200).json({
          message: 'Despliegue dinámico genérico exitoso',
          derivedFeatures: selectedElements.map(el => el.name),
          distPath: absoluteDistPath
        });
      });
    });

  } catch (err) {
    console.error('Error interno en el pipeline de derivación:', err);
    res.status(500).send('Error interno en la ejecución del pipeline');
  }
});

app.listen(5005, () => {
  console.log('Orquestador ACTIVO escuchando en el puerto 5005...');
});
