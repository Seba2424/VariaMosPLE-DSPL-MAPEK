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
      return true;
    }
  } catch (err) {
    console.error('[PLAN] Error al modificar característica en memoria:', err.message);
  }
  return false;
}

function generateAdaptationPlan(deploymentState, appliedRule) {
  let changed = false;
  if (appliedRule && appliedRule.actions) {
    appliedRule.actions.forEach(action => {
      const mod = setFeatureSelection(deploymentState, action.feature, action.state);
      if (mod) changed = true;
    });
  }
  return changed;
}

module.exports = {
  setFeatureSelection,
  generateAdaptationPlan
};
