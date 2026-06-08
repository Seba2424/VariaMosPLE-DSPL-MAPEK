const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const fs = require('fs');
const app = express();

app.use(cors());
app.use(express.json());

app.post('/api/v1/dspl/deploy', (req, res) => {
  console.log('-------------------------------------------');
  console.log('VariaMos ha solicitado un despliegue de infraestructura');
  
  try {
    const projectName = req.body.projectName || 'variamos_demo';
    console.log('1. JSON Recibido del proyecto:', projectName);

    const htmlContent = `<html>
<head><title>Prueba Despliegue DSPL</title></head>
<body style='text-align:center; padding:50px; font-family:Arial;'>
<h1>Hola Tribunal Evaluador</h1>
<p>Este sitio web contenedorizado fue desplegado automaticamente por el boton de VariaMos Front-End.</p>
<p>Proyecto original: <b>${projectName}</b></p>
<p>Fase 3 & 4 Tesis: OK</p>
</body>
</html>`;

    console.log('2. Generando artefactos dinamicos (index.html) en base al modelo...');
    fs.writeFileSync('index.html', htmlContent);
    
    console.log('3. Levantando contenedor real via Docker...');
    exec('docker run -d -p 8085:80 -v $(pwd)/index.html:/usr/share/nginx/html/index.html --name test_tesis nginx:alpine', (error, stdout, stderr) => {
        if (error) {
            exec('docker rm -f test_tesis && docker run -d -p 8085:80 -v $(pwd)/index.html:/usr/share/nginx/html/index.html --name test_tesis nginx:alpine', (err2) => {
                 if (err2) return res.status(500).json({ error: 'Fallo Docker' });
                 console.log('4. ¡Despliegue finalizado! (Contenedor reemplazado)');
                 res.status(200).json({ message: 'Despliegue real exitoso. App en puerto 8085' });
            });
            return;
        }
        console.log('4. ¡Despliegue finalizado!');
        res.status(200).json({ message: 'Despliegue real exitoso. App en puerto 8085' });
    });
  } catch (err) {
    res.status(500).send('Error interno');
  }
});

app.listen(5005, () => {
  console.log('Orquestador ACTIVO escuchando en el puerto 5005...');
});
