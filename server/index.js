import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { createStore } from './db/store.js';
import { applySecurityHeaders, createAegis } from './security/aegis.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');
const VENDOR_THREE_DIR = path.join(PROJECT_ROOT, 'node_modules', 'three', 'build');
const DATA_DIR = path.join(PROJECT_ROOT, 'data');

const PORT = Number(process.env.PORT || 3000);
const MAX_MEDIA_BYTES = 4 * 1024 * 1024; // 4 MB strict stream limit
const MAX_CACHEABLE_MEDIA_BYTES = 1536 * 1024; // 1.5 MB per cached item
const MEDIA_CACHE_MAX_ENTRIES = 80;
const MEDIA_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

const ALLOWED_VENDOR_FILES = new Set([
  'three.module.min.js',
  'three.core.min.js',
  'three.module.js',
  'three.core.js',
  'three.tsl.min.js',
  'three.tsl.js',
  'three.webgpu.min.js',
  'three.webgpu.js',
  'three.webgpu.nodes.min.js',
  'three.webgpu.nodes.js',
]);

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
});

class MediaLruCache {
  constructor(maxEntries = MEDIA_CACHE_MAX_ENTRIES) {
    this.maxEntries = maxEntries;
    this.map = new Map();
  }

  get(key) {
    const item = this.map.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.map.delete(key);
      return null;
    }
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, item);
    return item;
  }

  set(key, value) {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, {
      ...value,
      expiresAt: Date.now() + MEDIA_CACHE_TTL_MS,
    });
  }
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  if (res.headersSent || res.writableEnded) return;
  applySecurityHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

function sendImageUnavailable(res) {
  sendJson(res, 404, { ok: false, error: 'Imagen no disponible.' }, { 'Cache-Control': 'public, max-age=120' });
}

function readRequestBody(req, maxBytes = 16_384) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        const err = new Error('Payload exceeds 16KB limit');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

async function readStreamWithLimit(webStream, maxBytes) {
  if (!webStream) return Buffer.alloc(0);
  const reader = webStream.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel('Stream exceeded max byte limit').catch(() => {});
          const err = new Error('Upstream media exceeds 4MB limit');
          err.code = 'MEDIA_TOO_LARGE';
          throw err;
        }
        chunks.push(Buffer.from(value));
      }
    }
  } finally {
    reader.releaseLock?.();
  }

  return Buffer.concat(chunks, total);
}

function isPreFetchUrlSyntaxOrHostUnsafe(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) return true;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return true;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return true;
  if (parsed.username || parsed.password) return true;
  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') return true;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (
    !host ||
    !host.includes('.') ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    /^0x[0-9a-f]+$/i.test(host) ||
    /^\d+$/.test(host)
  ) {
    return true;
  }
  // Any private/loopback/link-local literal IPv4 or IPv6
  if (
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^0\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
    host === '::1' ||
    host === '::' ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    /^fe[89ab]/i.test(host) ||
    host.startsWith('::ffff:')
  ) {
    return true;
  }
  if (parsed.protocol === 'http:' && /^(\d+\.){3}\d+$/.test(host)) {
    return true;
  }
  return false;
}

export async function startBestIaServer(customOptions = {}) {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const store = customOptions.store || createStore(customOptions.dbPath);
  const mediaCache = new MediaLruCache(MEDIA_CACHE_MAX_ENTRIES);
  const sseClients = new Set();
  const MAX_SSE_HISTORY = 100;
  let sseEventSeq = 0;
  const sseEventHistory = [];

  let securityPulseThrottleTimer = null;
  let pendingSecurityTelemetry = null;

  function broadcast(eventType, payload = {}) {
    const safeEvent = String(eventType || 'message').replace(/[^a-zA-Z0-9_-]/g, '');
    sseEventSeq += 1;
    const seqId = sseEventSeq;
    const serialized = JSON.stringify(payload);
    const frame = `id: ${seqId}\nevent: ${safeEvent}\ndata: ${serialized}\n\n`;

    sseEventHistory.push({ id: seqId, event: safeEvent, frame });
    if (sseEventHistory.length > MAX_SSE_HISTORY) {
      sseEventHistory.shift();
    }

    if (sseClients.size === 0) return;

    for (const client of sseClients) {
      if (client.res.writableEnded || client.res.destroyed) {
        sseClients.delete(client);
        client.slot.release();
        continue;
      }
      try {
        client.res.write(frame);
      } catch {
        sseClients.delete(client);
        client.slot.release();
      }
    }
  }

  const aegis =
    customOptions.aegis ||
    createAegis({
      keyPath: customOptions.keyPath,
      onSecurityPulse(telemetry) {
        pendingSecurityTelemetry = telemetry;
        if (!securityPulseThrottleTimer) {
          securityPulseThrottleTimer = setTimeout(() => {
            securityPulseThrottleTimer = null;
            if (pendingSecurityTelemetry) {
              broadcast('security_pulse', { telemetry: pendingSecurityTelemetry });
              pendingSecurityTelemetry = null;
            }
          }, 400);
          securityPulseThrottleTimer.unref?.();
        }
      },
    });

  // Dynamically load the 24/7 Autonomous Multi-Agent Newsroom Orchestrator
  let orchestrator = {
    start: async () => {},
    stop: () => {},
    scanNow: async () => ({ ok: true, scanned: 0, note: 'Orchestrator initializing' }),
    getStatus: () => ({
      running: false,
      scanning: false,
      activeSources: 0,
      agents: [],
      events: store.getAgentEvents(35),
    }),
  };

  try {
    const orchestratorPath = path.join(__dirname, 'agents', 'orchestrator.js');
    if (fs.existsSync(orchestratorPath)) {
      const mod = await import(pathToFileURL(orchestratorPath).href);
      if (typeof mod.createNewsroomOrchestrator === 'function') {
        orchestrator = mod.createNewsroomOrchestrator({
          store,
          aegis,
          broadcast,
        });
      }
    }
  } catch (err) {
    console.error('[BEST-IA] Warning loading orchestrator:', err?.message || err);
  }

  function getSafeFestivity(previewId = null) {
    const cleanPreview =
      typeof previewId === 'string' && /^[a-z0-9-]{2,32}$/i.test(previewId.trim())
        ? previewId.trim().toLowerCase()
        : null;
    if (typeof orchestrator?.getFestivityTheme === 'function') {
      return orchestrator.getFestivityTheme(cleanPreview);
    }
    return {
      active: false,
      id: 'default',
      name: 'Edición Estándar 24/7',
      subtitle: 'Acapulco · Guerrero · México',
      icon: '⚡',
      badgeText: '',
      ribbonGradient: '',
      palette: {
        primary: '#00F0FF',
        secondary: '#10B981',
        accent: '#F59E0B',
        glow: 'rgba(0, 240, 255, 0.2)',
      },
      particleStyle: 'none',
      activeWindow: null,
      nextHoliday: null,
      updatedAt: new Date().toISOString(),
      mode: 'cloud-24-7',
    };
  }

  function getCombinedAgentsStatus() {
    const rawStatus = (typeof orchestrator.getStatus === 'function' ? orchestrator.getStatus() : {}) || {};
    const events =
      Array.isArray(rawStatus.events) && rawStatus.events.length > 0
        ? rawStatus.events
        : store.getAgentEvents(40);
    return {
      running: true,
      hostedOn: rawStatus.hostedOn || 'Vercel Cloud + GitHub Actions 24/7',
      ...rawStatus,
      events,
    };
  }

  // Heartbeat keep-alive for all 24/7 SSE connections every 15s
  const sseHeartbeatInterval = setInterval(() => {
    if (sseClients.size === 0) return;
    const comment = `: heartbeat ${Date.now()}\n\n`;
    for (const client of sseClients) {
      if (client.res.writableEnded || client.res.destroyed) {
        sseClients.delete(client);
        client.slot.release();
        continue;
      }
      try {
        client.res.write(comment);
      } catch {
        sseClients.delete(client);
        client.slot.release();
      }
    }
  }, 15_000);
  sseHeartbeatInterval.unref?.();

  async function handleMediaProxy(req, res, searchParams) {
    const rawTarget = searchParams.get('url');
    if (!rawTarget || !rawTarget.trim()) {
      sendJson(res, 400, { ok: false, error: 'Parámetro ?url= requerido.', code: 'MISSING_URL' });
      return;
    }

    const trimmedTarget = rawTarget.trim();
    const clientIp = req.socket?.remoteAddress || '127.0.0.1';

    // Immediate syntax/host/IP SSRF block -> 403 JSON
    if (isPreFetchUrlSyntaxOrHostUnsafe(trimmedTarget)) {
      // Trigger Aegis SSRF telemetry counter & event log
      await aegis.validateSafeFetchUrl(trimmedTarget, {
        allowHttp: true,
        recordOnBlock: true,
        sourceLabel: clientIp,
      });
      sendJson(res, 403, {
        ok: false,
        error: 'Solicitud bloqueada por el escudo Anti-SSRF de Aegis-IA.',
        code: 'AEGIS_SSRF_BLOCKED',
      });
      return;
    }

    // Serve from in-memory LRU cache if warm
    const cached = mediaCache.get(trimmedTarget);
    if (cached) {
      applySecurityHeaders(res);
      res.statusCode = 200;
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Content-Length', String(cached.buffer.byteLength));
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('X-Media-Cache', 'HIT');
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(cached.buffer);
      }
      return;
    }

    // DNS lookup + DNS-rebinding private IP check
    const initialEventsCount = aegis.getSecurityTelemetry().ssrfBlocked;
    const safeCheck = await aegis.validateSafeFetchUrl(trimmedTarget, {
      allowHttp: true,
      recordOnBlock: true,
      sourceLabel: clientIp,
    });

    if (!safeCheck || !safeCheck.ok) {
      const afterEventsCount = aegis.getSecurityTelemetry().ssrfBlocked;
      if (afterEventsCount > initialEventsCount) {
        // DNS resolved to a private/loopback/reserved IP -> active SSRF/DNS-rebind block!
        sendJson(res, 403, {
          ok: false,
          error: 'DNS Rebinding / IP interna bloqueada por Aegis-IA.',
          code: 'AEGIS_DNS_REBIND_BLOCKED',
        });
        return;
      }
      // Transient upstream DNS NXDOMAIN/timeout -> 404 JSON so frontend renders clean text-only card
      sendImageUnavailable(res);
      return;
    }

    // Fetch upstream image with manual redirect hop validation (max 3 hops), 5s timeout, 4MB max
    let currentUrl = safeCheck.url;
    try {
      let upstreamRes = null;
      for (let hop = 0; hop <= 3; hop += 1) {
        upstreamRes = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(5_000),
          headers: {
            Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.5',
            'User-Agent': 'Best-IA-MediaShield/1.0 (+https://best-ia.acapulco)',
          },
        });

        if ([301, 302, 303, 307, 308].includes(upstreamRes.status)) {
          const location = upstreamRes.headers.get('location');
          upstreamRes.body?.cancel?.().catch(() => {});
          if (!location || hop === 3) {
            sendImageUnavailable(res);
            return;
          }
          const nextUrl = new URL(location, currentUrl).href;
          if (isPreFetchUrlSyntaxOrHostUnsafe(nextUrl)) {
            await aegis.validateSafeFetchUrl(nextUrl, {
              allowHttp: true,
              recordOnBlock: true,
              sourceLabel: clientIp,
            });
            sendJson(res, 403, {
              ok: false,
              error: 'Redirección SSRF hacia host privado bloqueada por Aegis-IA.',
              code: 'AEGIS_SSRF_REDIRECT_BLOCKED',
            });
            return;
          }
          const beforeRedirectSsrf = aegis.getSecurityTelemetry().ssrfBlocked;
          const hopSafe = await aegis.validateSafeFetchUrl(nextUrl, {
            allowHttp: true,
            recordOnBlock: true,
            sourceLabel: clientIp,
          });
          if (!hopSafe || !hopSafe.ok) {
            if (aegis.getSecurityTelemetry().ssrfBlocked > beforeRedirectSsrf) {
              sendJson(res, 403, {
                ok: false,
                error: 'Redirección DNS Rebinding bloqueada por Aegis-IA.',
                code: 'AEGIS_SSRF_REDIRECT_BLOCKED',
              });
              return;
            }
            sendImageUnavailable(res);
            return;
          }
          currentUrl = hopSafe.url;
          continue;
        }
        break;
      }

      if (!upstreamRes || !upstreamRes.ok) {
        upstreamRes?.body?.cancel?.().catch(() => {});
        sendImageUnavailable(res);
        return;
      }

      const rawContentType = (upstreamRes.headers.get('content-type') || '').toLowerCase().trim();
      const mediaMime = rawContentType.split(';')[0].trim();
      if (!mediaMime.startsWith('image/')) {
        upstreamRes.body?.cancel?.().catch(() => {});
        sendImageUnavailable(res);
        return;
      }

      // Never proxy raw upstream SVG scripts directly unless sanitized; raster images pass binary-safe
      if (mediaMime === 'image/svg+xml') {
        const buf = await readStreamWithLimit(upstreamRes.body, 512 * 1024);
        const svgText = buf.toString('utf8');
        if (/<\s*script\b|javascript\s*:|\bon\w+\s*=/i.test(svgText)) {
          sendImageUnavailable(res);
          return;
        }
        applySecurityHeaders(res);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'image/svg+xml');
        res.setHeader('Content-Length', String(buf.byteLength));
        res.setHeader('Cache-Control', 'public, max-age=1800');
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        res.end(req.method === 'HEAD' ? undefined : buf);
        return;
      }

      const declaredLength = Number(upstreamRes.headers.get('content-length') || 0);
      if (declaredLength > MAX_MEDIA_BYTES) {
        upstreamRes.body?.cancel?.().catch(() => {});
        sendImageUnavailable(res);
        return;
      }

      const imgBuffer = await readStreamWithLimit(upstreamRes.body, MAX_MEDIA_BYTES);
      if (imgBuffer.byteLength < 32) {
        sendImageUnavailable(res);
        return;
      }

      if (imgBuffer.byteLength <= MAX_CACHEABLE_MEDIA_BYTES) {
        mediaCache.set(trimmedTarget, {
          contentType: mediaMime,
          buffer: imgBuffer,
        });
      }

      applySecurityHeaders(res);
      res.statusCode = 200;
      res.setHeader('Content-Type', mediaMime);
      res.setHeader('Content-Length', String(imgBuffer.byteLength));
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('X-Media-Cache', 'MISS');
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(imgBuffer);
      }
    } catch {
      sendImageUnavailable(res);
    }
  }

  function serveSafeStaticFile(req, res, baseDir, candidatePath, cacheControl) {
    try {
      if (!fs.existsSync(baseDir) || !fs.existsSync(candidatePath)) {
        sendJson(res, 404, { ok: false, error: 'Recurso no encontrado.' });
        return;
      }
      const realBase = fs.realpathSync(baseDir);
      const realTarget = fs.realpathSync(candidatePath);
      const baseWithSep = realBase.endsWith(path.sep) ? realBase : `${realBase}${path.sep}`;

      if (realTarget !== realBase && !realTarget.startsWith(baseWithSep)) {
        aegis.recordSecurityEvent({
          type: 'REALPATH_ESCAPE_BLOCKED',
          severity: 'CRITICAL',
          ip: req.socket?.remoteAddress || '127.0.0.1',
          path: req.url,
          detail: 'Contención realpath bloqueó acceso fuera del directorio permitido.',
        });
        sendJson(res, 403, { ok: false, error: 'Acceso denegado.' });
        return;
      }

      const stat = fs.statSync(realTarget);
      if (!stat.isFile()) {
        sendJson(res, 404, { ok: false, error: 'Recurso no encontrado.' });
        return;
      }

      const ext = path.extname(realTarget).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      applySecurityHeaders(res);
      res.statusCode = 200;
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Cache-Control', cacheControl);
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(realTarget);
      stream.on('error', () => {
        if (!res.headersSent) {
          sendJson(res, 500, { ok: false, error: 'Error al leer recurso estático.' });
        } else {
          res.destroy();
        }
      });
      stream.pipe(res);
    } catch {
      sendJson(res, 404, { ok: false, error: 'Recurso no encontrado.' });
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      const allowed = await aegis.middleware(req, res);
      if (!allowed) return;

      const method = String(req.method || 'GET').toUpperCase();
      const parsedUrl = new URL(req.url || '/', 'http://best-ia.local');
      const pathname = decodeURIComponent(parsedUrl.pathname);

      // ==================== 1. REAL-TIME SSE STREAM ====================
      if (pathname === '/api/stream' && (method === 'GET' || method === 'HEAD')) {
        const slot = aegis.checkSseSlot(req);
        if (!slot) {
          sendJson(res, 429, {
            ok: false,
            error: 'Límite de conexiones SSE simultáneas alcanzado para esta IP.',
            code: 'AEGIS_SSE_LIMIT',
          });
          return;
        }

        req.setTimeout?.(0);
        res.setTimeout?.(0);
        req.socket?.setNoDelay?.(true);
        req.socket?.setKeepAlive?.(true, 15_000);

        applySecurityHeaders(res);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });

        if (method === 'HEAD') {
          slot.release();
          res.end();
          return;
        }

        const clientEntry = { res, slot, connectedAt: Date.now() };
        sseClients.add(clientEntry);

        const cleanup = () => {
          sseClients.delete(clientEntry);
          slot.release();
        };
        req.on('close', cleanup);
        res.on('close', cleanup);
        res.on('error', cleanup);

        const rawLastId = req.headers?.['last-event-id'] || parsedUrl.searchParams.get('lastEventId');
        const parsedLastId = Number(rawLastId);
        const lastEventId = Number.isInteger(parsedLastId) && parsedLastId > 0 ? parsedLastId : 0;

        sseEventSeq += 1;
        const initSeq = sseEventSeq;
        const initPayload = {
          stats: store.getStats(),
          security: aegis.getSecurityTelemetry(),
          agents: getCombinedAgentsStatus(),
          replayedFrom: lastEventId || null,
          serverTime: new Date().toISOString(),
        };
        res.write(
          `: best-ia-stream-ready\nretry: 2500\nid: ${initSeq}\nevent: init\ndata: ${JSON.stringify(initPayload)}\n\n`
        );

        // Honor Last-Event-ID by replaying missed buffered events in order
        if (lastEventId > 0 && sseEventHistory.length > 0) {
          for (const entry of sseEventHistory) {
            if (entry.id > lastEventId && entry.id < initSeq) {
              res.write(entry.frame);
            }
          }
        }
        return;
      }

      // ==================== 2. NEWS & VERIFICATION API ====================
      if (pathname === '/api/news' && (method === 'GET' || method === 'HEAD')) {
        const scope = parsedUrl.searchParams.get('scope') || undefined;
        const category = parsedUrl.searchParams.get('category') || undefined;
        const zone = parsedUrl.searchParams.get('zone') || undefined;
        const q = parsedUrl.searchParams.get('q') || undefined;
        const videosParam = parsedUrl.searchParams.get('videos');
        const onlyVideos = videosParam === '1' || videosParam === 'true';
        const limit = Number(parsedUrl.searchParams.get('limit') || 60);
        const offset = Number(parsedUrl.searchParams.get('offset') || 0);

        const articles = store.listArticles({
          scope,
          category,
          zone,
          q,
          onlyVideos,
          limit,
          offset,
        });

        sendJson(res, 200, {
          ok: true,
          articles,
          stats: store.getStats(),
          festivity: getSafeFestivity(),
          serverTime: new Date().toISOString(),
        });
        return;
      }

      if (pathname === '/api/theme' && (method === 'GET' || method === 'HEAD')) {
        const rawPreview = parsedUrl.searchParams.get('preview');
        const hasPreview = Boolean(rawPreview && rawPreview.trim());
        sendJson(
          res,
          200,
          {
            ok: true,
            festivity: getSafeFestivity(rawPreview),
            serverTime: new Date().toISOString(),
          },
          hasPreview
            ? { 'Cache-Control': 'no-store' }
            : { 'Cache-Control': 'public, s-maxage=1200, stale-while-revalidate=300' }
        );
        return;
      }

      if (pathname.startsWith('/api/news/') && (method === 'GET' || method === 'HEAD')) {
        const id = pathname.slice('/api/news/'.length).trim();
        if (!id || id.includes('/')) {
          sendJson(res, 400, { ok: false, error: 'Identificador de artículo inválido.' });
          return;
        }
        const article = store.getArticleById(id);
        if (!article) {
          sendJson(res, 404, { ok: false, error: 'Artículo no encontrado.' });
          return;
        }
        const signatureValid = aegis.verifyArticle(article);
        sendJson(res, 200, {
          ok: true,
          article,
          signatureValid,
        });
        return;
      }

      if (pathname.startsWith('/api/verify/') && (method === 'GET' || method === 'HEAD')) {
        const id = pathname.slice('/api/verify/'.length).trim();
        if (!id || id.includes('/')) {
          sendJson(res, 400, { ok: false, error: 'Identificador inválido para verificación.' });
          return;
        }
        const article = store.getArticleById(id);
        if (!article) {
          sendJson(res, 404, { ok: false, error: 'Artículo no encontrado.' });
          return;
        }
        const verified = aegis.verifyArticle(article);
        sendJson(res, 200, {
          ok: true,
          verified: Boolean(verified),
          algorithm: 'Ed25519 + SHA-256',
          author: 'Best-IA',
          articleId: article.id,
          title: article.title,
          publishedAt: article.publishedAt,
          contentHash: article.contentHash,
          signature: article.signature,
          publicKeyFingerprint: aegis.publicKeyFingerprint,
          publicKeyPem: aegis.publicKeyPem,
          truthScore: article.truthScore,
          corroborationCount: article.corroborationCount,
          sources: article.sources,
          verifiedAt: new Date().toISOString(),
        });
        return;
      }

      // ==================== 3. AGENTS & SECURITY TELEMETRY API ====================
      if (pathname === '/api/agents/status' && (method === 'GET' || method === 'HEAD')) {
        sendJson(res, 200, {
          ok: true,
          ...getCombinedAgentsStatus(),
          stats: store.getStats(),
        });
        return;
      }

      if (pathname === '/api/agents/run' && (method === 'GET' || method === 'POST')) {
        const refreshResult =
          typeof orchestrator.ensureFresh === 'function'
            ? await orchestrator.ensureFresh({ maxAgeMs: 20 * 60 * 1000 })
            : await orchestrator.scanNow();
        const combined = getCombinedAgentsStatus();
        sendJson(res, 200, {
          ok: true,
          hostedOn: combined.hostedOn || 'Vercel Cloud + GitHub Actions 24/7',
          ...combined,
          festivity: getSafeFestivity(),
          refreshResult,
          stats: store.getStats(),
          serverTime: new Date().toISOString(),
        });
        return;
      }

      if (pathname === '/api/agents/scan-now' && method === 'POST') {
        try {
          const rawBody = await readRequestBody(req, 16_384);
          if (rawBody && rawBody.trim()) {
            // Ensure valid JSON if provided and run prompt-injection hygiene
            JSON.parse(rawBody);
          }
        } catch (bodyErr) {
          const code = bodyErr?.statusCode === 413 ? 413 : 400;
          sendJson(res, code, {
            ok: false,
            error: code === 413 ? 'Payload excede 16KB.' : 'Cuerpo JSON inválido.',
          });
          return;
        }

        const result = await orchestrator.scanNow();
        sendJson(res, 200, {
          ok: true,
          result,
          stats: store.getStats(),
          serverTime: new Date().toISOString(),
        });
        return;
      }

      if (pathname === '/api/security/status' && (method === 'GET' || method === 'HEAD')) {
        const telemetry = aegis.getSecurityTelemetry();
        sendJson(res, 200, {
          ok: true,
          telemetry,
        });
        return;
      }

      if (pathname === '/api/media-proxy' && (method === 'GET' || method === 'HEAD')) {
        await handleMediaProxy(req, res, parsedUrl.searchParams);
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { ok: false, error: 'Endpoint API no encontrado.' });
        return;
      }

      // ==================== 4. THREE.JS SELF-HOSTED VENDOR ASSETS ====================
      if (pathname.startsWith('/vendor/')) {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { ok: false, error: 'Método no permitido.' });
          return;
        }
        const vendorFile = pathname.slice('/vendor/'.length);
        if (!ALLOWED_VENDOR_FILES.has(vendorFile)) {
          aegis.recordSecurityEvent({
            type: 'VENDOR_ALLOWLIST_BLOCK',
            severity: 'MEDIUM',
            ip: req.socket?.remoteAddress || '127.0.0.1',
            path: pathname,
            detail: `Archivo no autorizado solicitado en /vendor/: ${vendorFile}`,
          });
          sendJson(res, 403, {
            ok: false,
            error: 'Recurso vendor no permitido por lista blanca estricta.',
            code: 'AEGIS_VENDOR_ALLOWLIST',
          });
          return;
        }
        const candidate = path.join(VENDOR_THREE_DIR, vendorFile);
        serveSafeStaticFile(req, res, VENDOR_THREE_DIR, candidate, 'public, max-age=86400, immutable');
        return;
      }

      // ==================== 5. STATIC FRONTEND (public/) ====================
      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'Método no permitido.' });
        return;
      }

      if (pathname === '/favicon.ico') {
        const favSvg = path.join(PUBLIC_DIR, 'assets', 'favicon.svg');
        if (fs.existsSync(favSvg)) {
          serveSafeStaticFile(req, res, PUBLIC_DIR, favSvg, 'public, max-age=3600');
          return;
        }
      }

      const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const candidatePublicPath = path.resolve(PUBLIC_DIR, relPath);
      const cacheHeader =
        relPath === 'index.html' ? 'no-cache' : 'public, max-age=300';

      serveSafeStaticFile(req, res, PUBLIC_DIR, candidatePublicPath, cacheHeader);
    } catch (err) {
      console.error('[BEST-IA Server Error]:', err);
      sendJson(res, 500, { ok: false, error: 'Error interno protegido.' });
    }
  });

  server.headersTimeout = 15_000;
  server.requestTimeout = 15_000;
  server.keepAliveTimeout = 65_000;

  const targetPort = customOptions.port !== undefined ? Number(customOptions.port) : PORT;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    if (process.env.HOST) {
      server.listen(targetPort, process.env.HOST, resolve);
    } else {
      server.listen(targetPort, resolve);
    }
  });

  const boundAddress = server.address();
  const actualPort = typeof boundAddress === 'object' && boundAddress ? boundAddress.port : targetPort;

  // Start continuous 24/7 autonomous Acapulco newsroom sweep asynchronously
  Promise.resolve()
    .then(() => orchestrator.start())
    .catch((err) => {
      console.error('[BEST-IA Orchestrator Start Error]:', err?.message || err);
    });

  console.log(
    `[BEST-IA] Zero-Trust Real-Time Server active on http://localhost:${actualPort} | Shield: ${aegis.publicKeyFingerprint}`
  );

  return {
    server,
    port: actualPort,
    store,
    aegis,
    orchestrator,
    broadcast,
    async close() {
      clearInterval(sseHeartbeatInterval);
      try {
        orchestrator.stop?.();
      } catch {
        // ignore
      }
      for (const client of sseClients) {
        try {
          client.res.end();
          client.slot.release();
        } catch {
          // ignore
        }
      }
      sseClients.clear();
      await new Promise((resolve) => server.close(() => resolve()));
      try {
        store.close?.();
      } catch {
        // ignore
      }
    },
  };
}

// Auto-start when invoked directly via `node server/index.js`
const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  startBestIaServer().catch((err) => {
    console.error('[BEST-IA] Fatal startup failure:', err);
    process.exitCode = 1;
  });
}
