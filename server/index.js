const fs = require('fs');
const path = require('path');
const express = require('express');
const { app, ensureDatabase, PORT } = require('./app');

// Serve built React frontend in standalone Node production
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

ensureDatabase().then((res) => {
  if (res.connected) {
    console.log(`✅ Connected to MongoDB Atlas (${res.database})`);
  } else {
    console.warn(`⚠️ ${res.error}`);
  }
  app.listen(PORT, () => {
    console.log(`🚀 Zaynlo WhatsApp Attendance Admin API listening on http://localhost:${PORT}`);
  });
});
