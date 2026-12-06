const express = require('express');
const cors = require('cors');
const amz = require('./amz-health');               // ← AJOUT 1

function createServer(onDataReceived) {
  const app = express();
  const port = 3000;

  app.use(cors());
  app.use(express.json());

  amz.attach(app, {                                 // ← AJOUT 2 (avant les routes)
    game: 'arcade basket',
    version: require('./package.json').version,
  });

  app.get('/api/test', (req, res) => { res.json({ message: 'Server is running!' }); });

  app.post('/api/data', (req, res) => {
    const data = req.body;
    console.log('Received data from external front-end:', data);
    if (onDataReceived) { onDataReceived(data); }
    res.json({ success: true, received: data, config: 'ok' });
  });

  const serverInstance = app.listen(port, '0.0.0.0', () => {   // ← AJOUT 3
    console.log(`Server running on port ${port}`);
  });
  amz.attachServer(serverInstance);

  return serverInstance;
}

module.exports = { createServer };