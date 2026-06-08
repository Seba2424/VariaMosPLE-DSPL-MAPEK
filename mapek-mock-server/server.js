const express = require('express');
const cors = require('cors');
const app = express();

app.use(cors());
app.use(express.json());

app.post('/api/v1/dspl/deploy', (req, res) => {
  console.log('--- NUEVO DESPLIEGUE RECIBIDO (MAPE-K) ---');
  console.log('Proyecto:', req.body.projectName);
  console.log('Elementos encontrados:', req.body.productLines[0]?.domainEngineering?.models?.[0]?.elements?.length || 0);
  res.status(200).json({ message: 'Despliegue simulado con éxito' });
});

app.listen(5005, () => {
  console.log('Orquestador de prueba MAPE-K escuchando en el puerto 5005...');
});
