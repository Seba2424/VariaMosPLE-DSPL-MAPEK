const express = require('express');
const cors = require('cors');
const fs = require('fs');

const knowledge = require('./knowledge');
const monitor = require('./monitor');
const analyze = require('./analyze');
const plan = require('./plan');
const execute = require('./execute');

const app = express();
app.use(cors());
app.use(express.json());

// Inicializar estado base
monitor.initTelemetry();
knowledge.initKnowledge();

// Endpoints REST para VariaMos
app.get('/api/v1/dspl/status', (req, res) => {
  res.status(200).json(knowledge.getDeploymentState());
});

app.post('/api/v1/dspl/deploy', async (req, res) => {
  console.log('------------------------------------------------------------');
  console.log('Solicitud de derivación genérica manual recibida desde Frontend');

  try {
    const result = await execute.runDeploymentPipeline(req.body);
    return res.status(200).json({
      message: 'Despliegue manual exitoso',
      ...result
    });
  } catch (err) {
    console.error('Error en endpoint de despliegue manual:', err);
    res.status(500).send('Error interno en la ejecución del pipeline');
  }
});

app.post('/api/v1/dspl/telemetry', (req, res) => {
  console.log('------------------------------------------------------------');
  console.log('Simulador de Contexto: Nueva telemetría recibida desde la UI');

  try {
    const newTelemetry = req.body;
    fs.writeFileSync(monitor.telemetryPath, JSON.stringify(newTelemetry, null, 2), 'utf8');
    console.log(`[SIMULADOR] telemetry.json actualizado:`, newTelemetry);

    return res.status(200).json({
      message: 'Contexto actualizado exitosamente',
      telemetry: newTelemetry
    });
  } catch (err) {
    console.error('[SIMULADOR] Error al sobreescribir telemetría:', err);
    res.status(500).send('Error al actualizar el contexto');
  }
});

// BUCLE AUTONÓMICO MAPE-K (Models@Runtime)

async function autonomicLoopStep() {
  const lastDeployment = knowledge.getDeploymentState();
  if (!lastDeployment || !lastDeployment.productLines || lastDeployment.productLines.length === 0) {
    console.log('[MONITOR] Esperando primer despliegue manual desde VariaMos frontend para inicializar K...');
    return;
  }

  // 1. MONITOR
  const metrics = await monitor.monitorMetrics();
  let dockerStr = metrics.dockerActive ? `CPU: ${metrics.dockerCpu}%, MEM: ${metrics.dockerMem}%` : 'Inactivo';

  // Extraemos las métricas limpias para mostrarlas dinámicamente en consola (ignorando datos internos de docker)
  const cleanMetrics = { ...metrics };
  delete cleanMetrics.dockerCpu;
  delete cleanMetrics.dockerMem;
  delete cleanMetrics.dockerActive;

  console.log(`[MONITOR] Lectura completa: ${JSON.stringify(cleanMetrics)} | Contenedor: ${dockerStr}`);

  // 2. ANALYZE
  const { desiredState, appliedRule } = analyze.analyzeContext(metrics);
  const currentState = knowledge.getAutonomicState();

  if (currentState !== desiredState) {
    console.log(`[ANALYZE] ¡CAMBIO DE CONTEXTO DETECTADO! Estado actual: ${currentState} -> Estado deseado: ${desiredState}`);

    // 3. PLAN
    const changed = plan.generateAdaptationPlan(lastDeployment, appliedRule);
    knowledge.setAutonomicState(desiredState);

    // 4. EXECUTE
    if (changed) {
      console.log('[PLAN] Reconfiguración adaptativa calculada con éxito. Ejecutando cambios...');
      try {
        await execute.runDeploymentPipeline(lastDeployment);
        console.log(`[ANALYZE] Adaptación completada con éxito al estado: ${desiredState.toUpperCase()}`);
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

const LOOP_INTERVAL_MS = 1000;
setInterval(() => {
  autonomicLoopStep().catch(err => {
    console.error('[MAPE-K] Error inesperado en el ciclo autonómico:', err);
  });
}, LOOP_INTERVAL_MS);

app.listen(5005, () => {
  console.log('Orquestador ACTIVO escuchando en el puerto 5005...');
  console.log(`Bucle autónomo MAPE-K iniciado con intervalo de ${LOOP_INTERVAL_MS / 1000}s`);
});
