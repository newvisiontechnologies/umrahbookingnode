import { config } from './config.js';
import { connectDb } from './db.js';
import { createApp } from './app.js';

// No top-level await, so hosting panels that load the file with require() (Plesk, cPanel) can start it.
connectDb()
  .then(() => {
    createApp().listen(config.port, () => console.log(`Umrah booking API on http://localhost:${config.port}`));
  })
  .catch((e) => {
    console.error('Could not connect to MongoDB. Check MONGODB_URI (username, password, IP access in Atlas).', e.message);
    process.exit(1);
  });
