// Vercel serverless entry. Vercel auto-detects this file as a Node function
// and vercel.json rewrites every /api/* request to it. The Express app
// handles the path-level routing itself.
//
// Vercel has no writable disk. We seed /tmp from the bundled demo data on
// each cold start so the demo data is always visible. Anything written
// through the API only lives until the serverless instance is recycled.
const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = process.env.DATA_DIR || '/tmp/resumeversion-data';
process.env.DATA_DIR = DATA_DIR;

try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const seedDir = path.join(__dirname, '..', 'server', 'data');
  for (const name of ['resumes.json', 'applications.json']) {
    const src = path.join(seedDir, name);
    const dst = path.join(DATA_DIR, name);
    if (fs.existsSync(src) && !fs.existsSync(dst)) fs.copyFileSync(src, dst);
  }
} catch (err) {
  console.error('seed error:', err);
}

module.exports = require('../server/src/app');
