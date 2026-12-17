import type { NextConfig } from 'next';

const config: NextConfig = {
  // Standalone output runs on the Plesk Node.js extension without the full node_modules.
  output: 'standalone',
  poweredByHeader: false,
};
export default config;
