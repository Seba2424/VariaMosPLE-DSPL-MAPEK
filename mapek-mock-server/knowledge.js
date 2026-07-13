const fs = require('fs');
const path = require('path');

const statusPath = path.join(__dirname, 'status.json');
const BASE_REPO_URL = "https://raw.githubusercontent.com/Seba2424/dspl-core-assets/main/domains/gestor_aire/";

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

let lastDeployment = { projectName: 'Ninguno', productLines: [] };
let currentAutonomicState = 'normal';

function initKnowledge() {
  try {
    if (fs.existsSync(statusPath)) {
      const rawStatus = fs.readFileSync(statusPath, 'utf8');
      lastDeployment = JSON.parse(rawStatus);
      console.log('[KNOWLEDGE] Base de conocimiento (K) inicializada desde status.json en el arranque.');
    }
  } catch (err) {
    console.error('[KNOWLEDGE] Error al cargar status.json en el arranque:', err.message);
  }
}

function getDeploymentState() {
  return lastDeployment;
}

function setDeploymentState(newState) {
  lastDeployment = newState;
}

function persistDeploymentState() {
  try {
    fs.writeFileSync(statusPath, JSON.stringify(lastDeployment, null, 2));
    console.log('[KNOWLEDGE] Estado del proyecto guardado exitosamente en status.json.');
  } catch (err) {
    console.error('[KNOWLEDGE] Error al persistir estado en status.json:', err.message);
  }
}

function getAutonomicState() {
  return currentAutonomicState;
}

function setAutonomicState(state) {
  currentAutonomicState = state;
}

module.exports = {
  initKnowledge,
  getDeploymentState,
  setDeploymentState,
  persistDeploymentState,
  getAutonomicState,
  setAutonomicState,
  FEATURE_URL_FALLBACK,
  BASE_REPO_URL
};
