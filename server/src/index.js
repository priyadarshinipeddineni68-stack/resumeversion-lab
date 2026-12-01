const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const app = require('./app');

// In production, serve the built client from server/public (filled by `npm run build`).
// Any route that isn't /api/* falls through to the SPA's index.html so client-side
// routing works on a hard reload.
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
if (fs.existsSync(path.join(PUBLIC_DIR, 'index.html'))) {
  app.use(express.static(PUBLIC_DIR));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));
}

// Hosts like Render / Railway / Fly set PORT; fall back to API_PORT for local dev.
const PORT = Number(process.env.PORT || process.env.API_PORT) || 3101;
app.listen(PORT, () => console.log(`ResumeVersion Lab listening on http://localhost:${PORT}`));
