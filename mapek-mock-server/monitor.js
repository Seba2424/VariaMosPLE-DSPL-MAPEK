const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const telemetryPath = path.join(__dirname, 'telemetry.json');

function initTelemetry() {
  if (!fs.existsSync(telemetryPath)) {
    fs.writeFileSync(telemetryPath, JSON.stringify({ aqi: 45, temperature: 22 }, null, 2));
  }
}

async function monitorMetrics() {
  let cpu = 0;
  let mem = 0;
  let dockerActive = false;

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
  } catch (e) {}

  let aqi = 45;
  let temperature = 22;
  let isRaining = false;
  let fullTelemetry = { aqi: 45, temperature: 22, rain: false };
  
  try {
    if (fs.existsSync(telemetryPath)) {
      const raw = fs.readFileSync(telemetryPath, 'utf8');
      fullTelemetry = JSON.parse(raw);
      aqi = fullTelemetry.aqi !== undefined ? fullTelemetry.aqi : 45;
      temperature = fullTelemetry.temperature !== undefined ? fullTelemetry.temperature : 22;
      isRaining = fullTelemetry.rain !== undefined ? fullTelemetry.rain : false;
    }
  } catch (err) {
    console.error('[MONITOR] Error leyendo archivo de telemetría:', err.message);
  }

  fullTelemetry.dockerCpu = cpu;
  fullTelemetry.dockerMem = mem;
  fullTelemetry.dockerActive = dockerActive;
  fullTelemetry.isRaining = isRaining; 
  fullTelemetry.aqi = aqi; 
  fullTelemetry.temperature = temperature; 

  return fullTelemetry;
}

module.exports = {
  initTelemetry,
  monitorMetrics,
  telemetryPath
};
