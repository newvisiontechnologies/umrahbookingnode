// Startup file for Plesk or cPanel: loads the built API (an ES module) from CommonJS.
// Build first: npm install && npm run build (in the repository root).
import('./dist/server.js').catch((e) => {
  console.error('The API is not built yet or failed to start. Run npm run build in the repository root.', e);
  process.exit(1);
});
