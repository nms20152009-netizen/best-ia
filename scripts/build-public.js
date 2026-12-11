import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const THREE_BUILD_DIR = path.join(PROJECT_ROOT, 'node_modules', 'three', 'build');
const PUBLIC_VENDOR_DIR = path.join(PROJECT_ROOT, 'public', 'vendor');

const VENDOR_FILES_TO_COPY = [
  'three.module.min.js',
  'three.core.min.js',
];

function buildPublicVendor() {
  if (!fs.existsSync(THREE_BUILD_DIR)) {
    throw new Error(`Missing Three.js build directory at ${THREE_BUILD_DIR}. Run "npm install" first.`);
  }

  fs.mkdirSync(PUBLIC_VENDOR_DIR, { recursive: true });

  const copied = [];
  for (const filename of VENDOR_FILES_TO_COPY) {
    const src = path.join(THREE_BUILD_DIR, filename);
    const dest = path.join(PUBLIC_VENDOR_DIR, filename);
    if (!fs.existsSync(src)) {
      throw new Error(`Expected Three.js vendor file not found: ${src}`);
    }
    fs.copyFileSync(src, dest);
    const stat = fs.statSync(dest);
    copied.push({ filename, bytes: stat.size });
  }

  console.log(
    `[BEST-IA build] Copied ${copied.length} Three.js vendor modules into public/vendor/: ` +
      copied.map((c) => `${c.filename} (${c.bytes} bytes)`).join(', ')
  );
}

buildPublicVendor();
