// Startup file for hosting panels (Plesk, cPanel) that look for app.js in the application root.
// It starts the website. Build it first: npm install && npm run build && npm run build:web
const path = require('node:path');
const fs = require('node:fs');

const server = path.join(__dirname, 'apps/web/.next/standalone/apps/web/server.js');
if (!fs.existsSync(server)) {
  console.error('The website is not built yet. Run: npm install, then npm run build, then npm run build:web');
  process.exit(1);
}
require(server);
