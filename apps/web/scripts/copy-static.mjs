// After `next build`, the standalone server needs the static files and public folder next to it.
// Without this copy the site loads with no design and no images (for example on Plesk).
import { cpSync, existsSync } from 'node:fs';
const out = '.next/standalone/apps/web';
if (existsSync(out)) {
  cpSync('.next/static', `${out}/.next/static`, { recursive: true });
  cpSync('public', `${out}/public`, { recursive: true });
  console.log(`Copied static files and public folder into ${out}`);
}
