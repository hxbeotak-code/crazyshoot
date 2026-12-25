const express = require('express');
const cors = require('cors');
const amz = require('./amz-health');               // ← AJOUT 1
const { attachEventRoutes } = require('./amz-event');  // ← AMZ mode grand événement

function createServer(onDataReceived, eventStore, onEventConfig) {
  const app = express();
  const port = 3000;

  app.use(cors());
  app.use(express.json());

  amz.attach(app, {                                 // ← AJOUT 2 (avant les routes)
    game: 'arcade basket',
    version: require('./package.json').version,
  });

  /* AMZ — /api/event/config, /api/event/games, /api/event/summary… */
  if (eventStore) {
    attachEventRoutes(app, eventStore, { onConfig: onEventConfig });
  }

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
  /* AMZ — après une relance, l'ancienne instance peut tenir le port quelques
     instants : on réessaie au lieu de laisser le processus mourir. */
  let amzEssaisPort = 0;
  serverInstance.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE' && amzEssaisPort < 24) {
      amzEssaisPort += 1;
      setTimeout(() => { serverInstance.listen(port, '0.0.0.0'); }, 250);
      return;
    }
    console.log('serveur : ' + (err && err.message));
  });
  amz.attachServer(serverInstance);

  return serverInstance;
}

module.exports = { createServer };