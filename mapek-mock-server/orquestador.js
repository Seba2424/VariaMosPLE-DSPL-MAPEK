const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const axios = require('axios'); // Requerido para llamadas de red y monitorización externa

const app = express();

const BASE_REPO_URL = "https://raw.githubusercontent.com/Seba2424/dspl-core-assets/main/domains/gestor_aire/";

app.use(cors());
app.use(express.json());

// Base de conocimiento en memoria para guardar el último estado de derivación
let lastDeployment = { projectName: 'Ninguno', productLines: [] };

// Ruta al archivo de telemetría simulada y estado persistido
const telemetryPath = path.join(__dirname, 'telemetry.json');
const statusPath = path.join(__dirname, 'status.json');

// Inicializar telemetría por defecto si no existe
if (!fs.existsSync(telemetryPath)) {
  fs.writeFileSync(telemetryPath, JSON.stringify({ aqi: 45, temperature: 22 }, null, 2));
}

// Cargar último estado desde status.json si existe para inicializar K en el arranque
try {
  if (fs.existsSync(statusPath)) {
    const rawStatus = fs.readFileSync(statusPath, 'utf8');
    lastDeployment = JSON.parse(rawStatus);
    console.log('[KNOWLEDGE] Base de conocimiento (K) inicializada desde status.json en el arranque.');
  }
} catch (err) {
  console.error('[KNOWLEDGE] Error al cargar status.json en el arranque:', err.message);
}

// Mapa de fallback de características a URLs en caso de que falten en el modelo JSON
const FEATURE_URL_FALLBACK = {
  'Ambientes Abiertos': 'ambientes_abiertos.html',
  'Ambientes Cerrados': 'ambientes_cerrados.html',
  'Deportes': 'deportes.html',
  'Entretenimiento Familiar': 'entretenimiento_familiar.html',
  'Entrenamiento Adulto': 'entretenimiento_adulto.html',
  'Entretenimiento tercera edad': 'entretenimiento_tercera_edad.html',
  'Visualizador calidad de aire': 'visualizador_calidad_aire.html',
  'Visualizador restriccion de leña': 'visualizador_restriccion_uso_lena.html'
};

// Variable para el control del bucle MAPE-K autónomo
let currentAutonomicState = 'normal'; // normal o alerta

// Endpoint GET para monitoreo de la base de conocimiento
app.get('/api/v1/dspl/status', (req, res) => {
  res.status(200).json(lastDeployment);
});

// Helper para modificar el estado de selección de una característica en memoria
function setFeatureSelection(payload, featureName, isSelected) {
  try {
    const productLines = payload.productLines || [];
    if (productLines.length === 0 || !productLines[0].domainEngineering) return false;
    const models = productLines[0].domainEngineering.models || [];
    if (models.length === 0) return false;

    const elements = models[0].elements || [];
    const element = elements.find(el => el.type === 'DomainFeature' && el.name === featureName);
    if (!element) return false;

    const selectedProp = element.properties.find(p => p.name === 'Selected');
    if (!selectedProp) return false;

    const targetValue = isSelected ? 'Selected' : 'Undefined';
    if (selectedProp.value !== targetValue) {
      console.log(`[PLAN] Planificando cambio de característica: "${featureName}" -> ${targetValue}`);
      selectedProp.value = targetValue;
      return true; // Indica que hubo un cambio real
    }
  } catch (err) {
    console.error('[PLAN] Error al modificar característica en memoria:', err.message);
  }
  return false;
}

// Pipeline de ejecución del despliegue (Fases Plan y Execute)
async function runDeploymentPipeline(payload) {
  const projectName = payload.projectName || 'variamos_demo';
  console.log('------------------------------------------------------------');
  console.log(`[EXECUTE] Iniciando pipeline de derivación para: "${projectName}"`);

  // Guardar nuevo estado en status.json para persistencia
  try {
    fs.writeFileSync(statusPath, JSON.stringify(payload, null, 2));
    console.log('[KNOWLEDGE] Estado del proyecto guardado exitosamente en status.json.');
  } catch (err) {
    console.error('[KNOWLEDGE] Error al persistir estado en status.json:', err.message);
  }

  // 1. Filtrado dinámico de características seleccionadas y sus relaciones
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

  // Identificar IDs de elementos directamente seleccionados
  const selectedIds = new Set(
    elements
      .filter((el) => el.properties && el.properties.some((prop) => prop.name === 'Selected' && prop.value === 'Selected'))
      .map((el) => el.id)
  );

  const selectedElements = elements.filter((el) => selectedIds.has(el.id));
  console.log(`[EXECUTE] Características activas en K (${selectedElements.length}):`, selectedElements.map(el => el.name));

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

  // 2. Extraer propiedades artifact_url de los elementos activos con resolución fallback inteligente
  const targetsMap = new Map();

  // Primero, intentar resolver por relaciones tradicionales
  activeElements.forEach((el) => {
    if (el.type === "ArchitectureComponent") {
      const artProp = el.properties ? el.properties.find((prop) => prop.name === 'artifact_url' || prop.name === 'artifact url') : null;
      if (artProp && artProp.value) {
        targetsMap.set(el.name, artProp.value);
      }
    }
  });

  // Segundo, aplicar fallback por nombres de características seleccionadas para auto-sanar el lienzo si faltan relaciones
  selectedElements.forEach((el) => {
    if (FEATURE_URL_FALLBACK[el.name]) {
      const fallbackUrl = FEATURE_URL_FALLBACK[el.name];
      // Si la URL no fue mapeada ya a través de un componente conectado, se agrega
      if (!Array.from(targetsMap.values()).includes(fallbackUrl)) {
        console.log(`[PLAN/FALLBACK] Auto-sanación: Asociando "${el.name}" a asset "${fallbackUrl}"`);
        targetsMap.set(el.name, fallbackUrl);
      }
    }
  });

  const targets = Array.from(targetsMap.entries()).map(([name, url]) => ({ name, url }));
  console.log(`[PLAN] URLs de recursos externos detectadas (${targets.length}):`);
  targets.forEach(t => console.log(` - [${t.name}]: ${t.url} (URL completa: ${BASE_REPO_URL}${t.url})`));

  // 3. Recuperación asíncrona y concurrente de los assets usando Axios
  const downloadPromises = targets.map((target) => {
    const fullUrl = BASE_REPO_URL + target.url;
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
          Derivación Activa: ${currentAutonomicState.toUpperCase()}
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
    <div>&copy; 2026 ${projectName} • Generado dinámicamente y adaptado de forma autónoma (MAPE-K).</div>
  </footer>
</body>
</html>`;

  // Escribir el archivo final index.html en dist/
  const distPath = path.join(__dirname, 'dist');
  if (!fs.existsSync(distPath)) {
    fs.mkdirSync(distPath, { recursive: true });
  }

  fs.writeFileSync(path.join(distPath, 'index.html'), htmlContent);
  console.log('[EXECUTE] Archivo index.html generado en dist/ con éxito.');

  // 5. Despliegue Físico
  console.log('[EXECUTE] Levantando contenedor Nginx en puerto 8085 (dspl_real_app)...');
  return new Promise((resolve, reject) => {
    exec('docker rm -f dspl_real_app', (rmErr) => {
      const absoluteDistPath = path.resolve(distPath);
      const runCmd = `docker run -d -p 8085:80 -v "${absoluteDistPath}":/usr/share/nginx/html --name dspl_real_app nginx:alpine`;

      exec(runCmd, (runErr, stdout, stderr) => {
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

// Endpoint POST para derivación genérica (Fase Execute)
app.post('/api/v1/dspl/deploy', async (req, res) => {
  console.log('------------------------------------------------------------');
  console.log('📬 Solicitud de derivación genérica manual recibida desde Frontend');

  try {
    lastDeployment = req.body;
    const result = await runDeploymentPipeline(lastDeployment);
    return res.status(200).json({
      message: 'Despliegue manual exitoso',
      ...result
    });
  } catch (err) {
    console.error('Error en endpoint de despliegue manual:', err);
    res.status(500).send('Error interno en la ejecución del pipeline');
  }
});

// Endpoint POST para el Simulador de Contexto (Dashboard)
app.post('/api/v1/dspl/telemetry', (req, res) => {
  console.log('------------------------------------------------------------');
  console.log('Simulador de Contexto: Nueva telemetría recibida desde la UI');

  try {
    const { aqi, temperature, rain } = req.body;

    // Escribir los valores en telemetry.json
    const newTelemetry = {
      aqi: aqi !== undefined ? Number(aqi) : 45,
      temperature: temperature !== undefined ? Number(temperature) : 22,
      rain: rain === true || rain === 'true'
    };

    fs.writeFileSync(telemetryPath, JSON.stringify(newTelemetry, null, 2), 'utf8');
    console.log(`[SIMULADOR] telemetry.json actualizado: AQI=${newTelemetry.aqi}, Temp=${newTelemetry.temperature}°C, Lluvia=${newTelemetry.rain}`);

    return res.status(200).json({
      message: 'Contexto actualizado exitosamente',
      telemetry: newTelemetry
    });
  } catch (err) {
    console.error('[SIMULADOR] Error al sobreescribir telemetría:', err);
    res.status(500).send('Error al actualizar el contexto');
  }
});

// ==========================================
// 🔄 BUCLE AUTONÓMICO MAPE-K (Models@Runtime)
// ==========================================

// Función Monitor: Consulta telemetría simulada y métricas de Docker
async function monitorMetrics() {
  let cpu = 0;
  let mem = 0;
  let dockerActive = false;

  // Intentar obtener métricas de Docker (Física)
  try {
    dockerActive = await new Promise((resolve) => {
      exec('docker stats dspl_real_app --no-stream --format "{{.CPUPerc}} {{.MemPerc}}"', (err, stdout) => {
        if (err || !stdout) {
          resolve(false);
        } else {
          const parts = stdout.trim().split(/\s+/);
          cpu = parseFloat(parts[0]) || 0;
          mem = parseFloat(parts[1]) || 0;
          resolve(true);
        }
      });
    });
  } catch (e) {
    // Docker no disponible o contenedor no iniciado
  }

  // Obtener telemetría ambiental simulada de la calidad de aire (Lógica)
  let aqi = 45;
  let temperature = 22;
  let isRaining = false;
  try {
    if (fs.existsSync(telemetryPath)) {
      const raw = fs.readFileSync(telemetryPath, 'utf8');
      const telemetry = JSON.parse(raw);
      aqi = telemetry.aqi !== undefined ? telemetry.aqi : 45;
      temperature = telemetry.temperature !== undefined ? telemetry.temperature : 22;
      isRaining = telemetry.rain !== undefined ? telemetry.rain : false;
    }
  } catch (err) {
    console.error('[MONITOR] Error leyendo archivo de telemetría:', err.message);
  }

  return { aqi, temperature, isRaining, cpu, mem, dockerActive };
}

// Lógica de Adaptación Autónoma (Fases Analyze, Plan y Execute)
async function autonomicLoopStep() {
  // Comprobar si hay una base de conocimiento activa cargada
  if (!lastDeployment || !lastDeployment.productLines || lastDeployment.productLines.length === 0) {
    console.log('[MONITOR] Esperando primer despliegue manual desde VariaMos frontend para inicializar K...');
    return;
  }

  console.log('[MONITOR] Leyendo sensores y métricas...');
  const metrics = await monitorMetrics();

  let dockerStr = metrics.dockerActive
    ? `CPU: ${metrics.cpu}%, MEM: ${metrics.mem}%`
    : 'Inactivo';
  console.log(`[MONITOR] AQI: ${metrics.aqi} | Temp: ${metrics.temperature}°C | Lluvia: ${metrics.isRaining} | Contenedor: ${dockerStr}`);

  // FASE ANALYZE: Evaluar motor de reglas declarativas genéricas
  let desiredState = 'normal';
  let appliedRule = null;
  let changed = false;

  try {
    const rulesPath = path.join(__dirname, 'adaptation_rules.json');
    if (fs.existsSync(rulesPath)) {
      const rules = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
      
      // Pasar todo el objeto telemetry para evaluación dinámica
      const telemetry = metrics;
      
      for (const rule of rules) {
        // Evaluación dinámica segura y agnóstica de la condición
        const isMatch = new Function('telemetry', `return ${rule.condition};`)(telemetry);
        
        if (isMatch) {
          desiredState = rule.desiredStateName || rule.name;
          appliedRule = rule;
          break; // Primera regla que coincida se aplica (como un switch case de prioridad)
        }
      }
    } else {
      console.warn('[ANALYZE] Archivo adaptation_rules.json no encontrado, operando sin reglas.');
    }
  } catch (err) {
    console.error('[ANALYZE] Error evaluando motor de reglas:', err.message);
  }

  // Si el estado analizado difiere del estado actual del bucle, planificar la reconfiguración
  if (currentAutonomicState !== desiredState) {
    console.log(`[ANALYZE] ¡CAMBIO DE CONTEXTO DETECTADO! Estado actual: ${currentAutonomicState} -> Estado deseado: ${desiredState}`);

    // FASE PLAN: Modificar el modelo en ejecución (K)
    changed = true;

    // Lógica de Adaptación genérica basada en JSON
    if (appliedRule && appliedRule.actions) {
      appliedRule.actions.forEach(action => {
        setFeatureSelection(lastDeployment, action.feature, action.state);
      });
    }

    currentAutonomicState = desiredState;

    // FASE EXECUTE: Si el plan generó cambios, aplicarlos de forma atómica en el sistema administrado
    if (changed) {
      console.log('[PLAN] Reconfiguración adaptativa calculada con éxito. Ejecutando cambios...');
      try {
        await runDeploymentPipeline(lastDeployment);
        console.log(`[ANALYZE] Adaptación completada con éxito al estado: ${currentAutonomicState.toUpperCase()}`);
      } catch (err) {
        console.error('[EXECUTE] Fallo al aplicar el plan de adaptación autonómica:', err);
      }
    } else {
      console.log('[PLAN] El plan no generó cambios en la configuración activa.');
    }
  } else {
    console.log('[ANALYZE] Sistema estable. No se requieren acciones de adaptación.');
  }
}

// Iniciar el ciclo autónomo para ejecutarse cada 10 segundos
const LOOP_INTERVAL_MS = 10000;
setInterval(() => {
  autonomicLoopStep().catch(err => {
    console.error('[MAPE-K] Error inesperado en el ciclo autonómico:', err);
  });
}, LOOP_INTERVAL_MS);

app.listen(5005, () => {
  console.log('Orquestador ACTIVO escuchando en el puerto 5005...');
  console.log(`Bucle autónomo MAPE-K iniciado con intervalo de ${LOOP_INTERVAL_MS / 1000}s`);
});
