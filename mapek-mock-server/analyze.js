const fs = require('fs');
const path = require('path');

function analyzeContext(metrics) {
  let desiredState = 'normal';
  let appliedRule = null;

  try {
    const rulesPath = path.join(__dirname, 'adaptation_rules.json');
    if (fs.existsSync(rulesPath)) {
      const rules = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
      
      const telemetry = metrics;
      
      for (const rule of rules) {
        const isMatch = new Function('telemetry', `return ${rule.condition};`)(telemetry);
        
        if (isMatch) {
          desiredState = rule.desiredStateName || rule.name;
          appliedRule = rule;
          break; 
        }
      }
    } else {
      console.warn('[ANALYZE] Archivo adaptation_rules.json no encontrado, operando sin reglas.');
    }
  } catch (err) {
    console.error('[ANALYZE] Error evaluando motor de reglas:', err.message);
  }

  return { desiredState, appliedRule };
}

module.exports = {
  analyzeContext
};
