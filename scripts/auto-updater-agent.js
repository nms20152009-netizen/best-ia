import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const DATA_DIR = path.join(PROJECT_ROOT, 'data');
const HASH_FILE = path.join(DATA_DIR, 'last-deploy-hash.json');
const LOG_FILE = path.join(DATA_DIR, 'auto-updater.log');

const DEFAULT_URL = (process.env.BEST_IA_URL || 'https://best-ia-ten.vercel.app').replace(/\/+$/, '');
const INTERVAL_MS = 20 * 60 * 1000; // 20 minutes
const STALE_CUTOFF_HOURS = 72;

const EXCLUDED_DIRS = new Set([
  'node_modules',
  'data',
  '.vercel',
  '.git',
]);

const EXCLUDED_REL_PREFIXES = [
  'public/vendor',
  'scripts/auto-updater-agent.js',
  'scripts/install-windows-task.ps1',
];

function isExcludedPath(relPosixPath, name, isDir) {
  if (isDir && EXCLUDED_DIRS.has(name)) return true;
  if (name === '.env' || name.startsWith('.env.') || name.endsWith('.log')) return true;
  for (const prefix of EXCLUDED_REL_PREFIXES) {
    if (relPosixPath === prefix || relPosixPath.startsWith(`${prefix}/`)) return true;
  }
  return false;
}

function collectDeployableFiles(dir, relPrefix = '', out = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const relPosix = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    const isDir = entry.isDirectory();
    if (isExcludedPath(relPosix, entry.name, isDir)) continue;

    const fullPath = path.join(dir, entry.name);
    if (isDir) {
      collectDeployableFiles(fullPath, relPosix, out);
    } else if (entry.isFile()) {
      out.push({ relPosix, fullPath });
    }
  }
  return out;
}

export function computeProjectFingerprint() {
  const files = collectDeployableFiles(PROJECT_ROOT);
  const hash = crypto.createHash('sha256');
  for (const file of files) {
    hash.update(`FILE:${file.relPosix}\n`, 'utf8');
    hash.update(fs.readFileSync(file.fullPath));
    hash.update('\n', 'utf8');
  }
  return {
    hash: hash.digest('hex'),
    fileCount: files.length,
  };
}

function readSavedDeployState() {
  try {
    if (!fs.existsSync(HASH_FILE)) return null;
    return JSON.parse(fs.readFileSync(HASH_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function saveDeployState(state) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(HASH_FILE, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

function appendAuditLog(record) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.appendFileSync(LOG_FILE, `${JSON.stringify(record)}\n`, 'utf8');
}

function runVercelProdDeploy() {
  return new Promise((resolve, reject) => {
    const isWin = process.platform === 'win32';
    const child = spawn('npx --yes vercel deploy --prod --yes', {
      cwd: PROJECT_ROOT,
      shell: isWin ? true : '/bin/sh',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });

    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        const err = new Error(`Vercel deploy failed (exit ${code}): ${(stderr || stdout).slice(-500)}`);
        reject(err);
        return;
      }
      const combined = `${stdout}\n${stderr}`;
      const aliasMatch = combined.match(/https:\/\/[a-z0-9-]+\.vercel\.app/gi);
      const deployedUrl = aliasMatch ? aliasMatch[aliasMatch.length - 1] : DEFAULT_URL;
      resolve({ deployedUrl, output: combined });
    });
  });
}

export async function runUpdateCycle({ forceDeploy = false, targetUrl = DEFAULT_URL } = {}) {
  const startedAt = new Date().toISOString();
  const baseUrl = targetUrl.replace(/\/+$/, '');
  const { hash, fileCount } = computeProjectFingerprint();
  const saved = readSavedDeployState();

  let deployed = false;
  let activeUrl = baseUrl;

  try {
    // Step A: Deploy to Vercel production if project files changed or --force-deploy
    const shouldDeploy = forceDeploy || (saved !== null && saved.hash !== hash);
    if (shouldDeploy) {
      console.log(`[BEST-IA Auto-Updater] Project change detected (${hash.slice(0, 12)}). Deploying to Vercel prod...`);
      const deployRes = await runVercelProdDeploy();
      deployed = true;
      activeUrl = deployRes.deployedUrl || baseUrl;
      saveDeployState({
        hash,
        fileCount,
        url: activeUrl,
        deployedAt: new Date().toISOString(),
      });
      console.log(`[BEST-IA Auto-Updater] Deployed successfully -> ${activeUrl}`);
    } else if (!saved) {
      // Baseline current already-deployed project fingerprint without redundant redeploy
      saveDeployState({
        hash,
        fileCount,
        url: baseUrl,
        deployedAt: startedAt,
        note: 'baseline_synced',
      });
    }

    // Step B1: Trigger live 24/7 Acapulco newsroom sweep on Vercel
    let scanOk = false;
    try {
      const scanRes = await fetch(`${activeUrl}/api/agents/scan-now`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'Best-IA-AutoUpdater/1.0',
        },
        body: JSON.stringify({ trigger: 'auto_updater_20m' }),
        signal: AbortSignal.timeout(35_000),
      });
      scanOk = scanRes.ok;
    } catch {
      scanOk = false;
    }

    // Step B2: Fetch & verify fresh news and warm Vercel's 20-min Edge CDN cache
    const newsRes = await fetch(`${activeUrl}/api/news?limit=60`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Best-IA-AutoUpdater/1.0',
      },
      signal: AbortSignal.timeout(25_000),
    });

    if (!newsRes.ok) {
      throw new Error(`GET /api/news returned HTTP ${newsRes.status}`);
    }

    const newsJson = await newsRes.json();
    const articles = Array.isArray(newsJson?.articles) ? newsJson.articles : [];
    if (articles.length === 0) {
      throw new Error('GET /api/news returned 0 articles');
    }

    const refNowMs = newsJson.serverTime ? Date.parse(newsJson.serverTime) || Date.now() : Date.now();
    const agesMin = articles.map((a) => {
      const pubMs = Date.parse(a.publishedAt);
      if (Number.isNaN(pubMs)) return Infinity;
      return Math.max(0, (refNowMs - pubMs) / 60_000);
    });

    const newestAgeMin = Math.round(Math.min(...agesMin) * 10) / 10;
    const staleCount = agesMin.filter((m) => m > STALE_CUTOFF_HOURS * 60).length;
    const allBestIa = articles.every((a) => a.author === 'Best-IA');

    if (!allBestIa) {
      throw new Error('Detected article with author !== "Best-IA"');
    }
    if (staleCount > 0) {
      throw new Error(`Detected ${staleCount} stale articles older than 72h`);
    }

    const record = {
      timestamp: new Date().toISOString(),
      url: activeUrl,
      deployed,
      scanTriggered: scanOk,
      hash: hash.slice(0, 12),
      articlesCount: articles.length,
      allBestIa,
      newestAgeMin,
      staleCount,
      vercelCache: newsRes.headers.get('x-vercel-cache') || 'NONE',
      status: 'OK',
    };

    appendAuditLog(record);
    console.log(
      `[BEST-IA Auto-Updater] OK | url=${record.url} | deployed=${record.deployed} | articles=${record.articlesCount} | newest=${record.newestAgeMin}m | stale=${record.staleCount} | cache=${record.vercelCache}`
    );
    return record;
  } catch (err) {
    const errorRecord = {
      timestamp: new Date().toISOString(),
      url: activeUrl,
      deployed,
      hash: hash.slice(0, 12),
      articlesCount: 0,
      newestAgeMin: null,
      staleCount: null,
      status: 'ERROR',
      error: err?.message || String(err),
    };
    appendAuditLog(errorRecord);
    console.error(`[BEST-IA Auto-Updater] ERROR: ${errorRecord.error}`);
    throw err;
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const forceDeploy = args.has('--force-deploy');
  const isDaemon = args.has('--daemon');
  const isOnce = args.has('--once') || !isDaemon;

  if (isOnce) {
    try {
      await runUpdateCycle({ forceDeploy });
      process.exitCode = 0;
    } catch {
      process.exitCode = 1;
    }
    return;
  }

  console.log(
    `[BEST-IA Auto-Updater] Daemon started (interval: 20 min, target: ${DEFAULT_URL}). Press Ctrl+C to stop.`
  );

  let timer = null;
  let running = false;

  const tick = async (firstForce = false) => {
    if (running) return;
    running = true;
    try {
      await runUpdateCycle({ forceDeploy: firstForce });
    } catch {
      // Logged to data/auto-updater.log; continue 20-min schedule
    } finally {
      running = false;
    }
  };

  await tick(forceDeploy);
  timer = setInterval(() => {
    void tick(false);
  }, INTERVAL_MS);

  const shutdown = () => {
    if (timer) clearInterval(timer);
    console.log('[BEST-IA Auto-Updater] Daemon stopped cleanly.');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  void main();
}
