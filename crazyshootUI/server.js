const express = require('express');

const cors = require('cors');

function createServer(onDataReceived) {
  const app = express();
  const port = 3000;

    // Enable CORS
    app.use(cors());

  // Body parser for JSON
  app.use(express.json());

  // Example GET endpoint (test)
  app.get('/api/test', (req, res) => {
    res.json({ message: 'Server is running!' });
  });

  // POST endpoint to receive data from the external front-end
  app.post('/api/data', (req, res) => {
    const data = req.body; // { ... }

    // Do something with the data, e.g., store in a database or log it
    console.log('Received data from external front-end:', data);

        // Call the callback passed in from main.js
        if (onDataReceived) {
          onDataReceived(data);
        }

    // Respond with status or message
    res.json({ success: true, received: data , config: "ok"});
  });

  const IP = "192.168.1.202";  

  // Start the server
  const serverInstance = app.listen(port, IP,() => {
    console.log(`Server running at http://${IP}:${port}`);
  });

  return serverInstance;
}

module.exports = { createServer };
