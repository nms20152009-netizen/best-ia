import { createStore } from '../server/db/store.js';
import { applySecurityHeaders, createAegis } from '../server/security/aegis.js';
import { createNewsroomOrchestrator } from '../server/agents/orchestrator.js';

const TWENTY_MINUTES_MS = 20 * 60 * 1000;
const CDN_CACHE_20_MIN = 'public, s-maxage=1200, stale-while-revalidate=300';
const MAX_MEDIA_BYTES = 4 * 1024 * 1024;
const MAX_CACHEABLE_MEDIA_BYTES = 1536 * 1024;
const MEDIA_CACHE_MAX_ENTRIES = 80;
const MEDIA_CACHE_TTL_MS = 30 * 60 * 1000;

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
    this.map.delete(key);
    this.map.set(key, item);
    return item;
  }

  set(key, value) {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) this.map.delete(oldestKey);
    }
    this.map.set(key, { ...value, expiresAt: Date.now() + MEDIA_CACHE_TTL_MS });
  }
}

let runtimeSingleton = null;

function getRuntime() {
  if (runtimeSingleton) return runtimeSingleton;

  const store = createStore();
  const aegis = createAegis();
  const mediaCache = new MediaLruCache(MEDIA_CACHE_MAX_ENTRIES);
  const MAX_SSE_HISTORY = 50;
  const sseEventHistory = [];
  let sseEventSeq = 0;

  function recordSseEvent(eventType, payload) {
    const safeEvent = String(eventType || 'message').replace(/[^a-zA-Z0-9_-]/g, '');
    sseEventSeq += 1;
    const id = sseEventSeq;
    const frame = `id: ${id}\nevent: ${safeEvent}\ndata: ${JSON.stringify(payload)}\n\n`;
    sseEventHistory.push({ id, event: safeEvent, frame });
    if (sseEventHistory.length > MAX_SSE_HISTORY) {
      sseEventHistory.shift();
    }
    return { id, frame };
  }

  const orchestrator = createNewsroomOrchestrator({
    store,
    aegis,
    broadcast: (eventType, payload) => {
      recordSseEvent(eventType, payload);
    },
  });

  runtimeSingleton = {
    store,
    aegis,
    mediaCache,
    orchestrator,
    sseEventHistory,
    recordSseEvent,
    lastFallbackRefreshAt: 0,
    inflightFallbackRefresh: null,
  };
  return runtimeSingleton;
}

async function ensureNewsFresh(runtime, maxAgeMs = TWENTY_MINUTES_MS) {
  const { orchestrator } = runtime;
  if (typeof orchestrator.ensureFresh === 'function') {
    return orchestrator.ensureFresh({ maxAgeMs });
  }

  // Fallback if orchestrator doesn't expose ensureFresh
  const now = Date.now();
  const stats = runtime.store.getStats();
  if (stats.totalArticles > 0 && now - runtime.lastFallbackRefreshAt < maxAgeMs) {
    return { skipped: true, fresh: true };
  }
  if (!runtime.inflightFallbackRefresh) {
    runtime.inflightFallbackRefresh = Promise.resolve()
      .then(() => orchestrator.scanNow())
      .then((res) => {
        runtime.lastFallbackRefreshAt = Date.now();
        return res;
      })
      .finally(() => {
        runtime.inflightFallbackRefresh = null;
      });
  }
  return runtime.inflightFallbackRefresh;
}

function sendJson(res, statusCode, payload, cacheControl = 'no-store') {
  if (res.headersSent || res.writableEnded) return;
  applySecurityHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

function sendImageUnavailable(res) {
  sendJson(res, 404, { ok: false, error: 'Imagen no disponible.' }, 'public, s-maxage=120, max-age=120');
}

function readRequestBody(req, maxBytes = 16_384) {
  if (req.body !== undefined) {
    const serialized = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
      const err = new Error('Payload exceeds 16KB limit');
      err.statusCode = 413;
      return Promise.reject(err);
    }
    return Promise.resolve(serialized);
  }
  if (req.readableEnded) return Promise.resolve('');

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
        req.destroy?.();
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
          await reader.cancel('Stream exceeded 4MB limit').catch(() => {});
          throw new Error('Upstream media exceeds 4MB limit');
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

async function handleMediaProxy(req, res, searchParams, runtime) {
  const { aegis, mediaCache } = runtime;
  const rawTarget = searchParams.get('url');
  if (!rawTarget || !rawTarget.trim()) {
    sendJson(res, 400, { ok: false, error: 'Parámetro ?url= requerido.', code: 'MISSING_URL' });
    return;
  }

  const trimmedTarget = rawTarget.trim();
  const clientIp = req.socket?.remoteAddress || 'vercel-edge';

  if (isPreFetchUrlSyntaxOrHostUnsafe(trimmedTarget)) {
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

  const cached = mediaCache.get(trimmedTarget);
  if (cached) {
    applySecurityHeaders(res);
    res.statusCode = 200;
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Content-Length', String(cached.buffer.byteLength));
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=300');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.end(req.method === 'HEAD' ? undefined : cached.buffer);
    return;
  }

  const initialSsrfCount = aegis.getSecurityTelemetry().ssrfBlocked;
  const safeCheck = await aegis.validateSafeFetchUrl(trimmedTarget, {
    allowHttp: true,
    recordOnBlock: true,
    sourceLabel: clientIp,
  });

  if (!safeCheck || !safeCheck.ok) {
    if (aegis.getSecurityTelemetry().ssrfBlocked > initialSsrfCount) {
      sendJson(res, 403, {
        ok: false,
        error: 'DNS Rebinding / IP interna bloqueada por Aegis-IA.',
        code: 'AEGIS_DNS_REBIND_BLOCKED',
      });
      return;
    }
    sendImageUnavailable(res);
    return;
  }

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
        const beforeHopSsrf = aegis.getSecurityTelemetry().ssrfBlocked;
        const hopSafe = await aegis.validateSafeFetchUrl(nextUrl, {
          allowHttp: true,
          recordOnBlock: true,
          sourceLabel: clientIp,
        });
        if (!hopSafe || !hopSafe.ok) {
          if (aegis.getSecurityTelemetry().ssrfBlocked > beforeHopSsrf) {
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

    const mediaMime = (upstreamRes.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    if (!mediaMime.startsWith('image/')) {
      upstreamRes.body?.cancel?.().catch(() => {});
      sendImageUnavailable(res);
      return;
    }

    if (mediaMime === 'image/svg+xml') {
      const buf = await readStreamWithLimit(upstreamRes.body, 512 * 1024);
      if (/<\s*script\b|javascript\s*:|\bon\w+\s*=/i.test(buf.toString('utf8'))) {
        sendImageUnavailable(res);
        return;
      }
      applySecurityHeaders(res);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Content-Length', String(buf.byteLength));
      res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=300');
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
      mediaCache.set(trimmedTarget, { contentType: mediaMime, buffer: imgBuffer });
    }

    applySecurityHeaders(res);
    res.statusCode = 200;
    res.setHeader('Content-Type', mediaMime);
    res.setHeader('Content-Length', String(imgBuffer.byteLength));
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=300');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.end(req.method === 'HEAD' ? undefined : imgBuffer);
  } catch {
    sendImageUnavailable(res);
  }
}

function getSafeFestivity(runtime, previewId = null) {
  const cleanPreview =
    typeof previewId === 'string' && /^[a-z0-9-]{2,32}$/i.test(previewId.trim())
      ? previewId.trim().toLowerCase()
      : null;
  if (typeof runtime.orchestrator?.getFestivityTheme === 'function') {
    return runtime.orchestrator.getFestivityTheme(cleanPreview);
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

function getCombinedAgentsStatus(runtime) {
  const rawStatus =
    (typeof runtime.orchestrator.getStatus === 'function' ? runtime.orchestrator.getStatus() : {}) || {};
  const events =
    Array.isArray(rawStatus.events) && rawStatus.events.length > 0
      ? rawStatus.events
      : runtime.store.getAgentEvents(40);
  return {
    running: true,
    hostedOn: rawStatus.hostedOn || 'Vercel Cloud + GitHub Actions 24/7',
    mode: 'vercel-serverless-20min',
    refreshIntervalMs: TWENTY_MINUTES_MS,
    ...rawStatus,
    events,
  };
}

export default async function handler(req, res) {
  try {
    const runtime = getRuntime();
    const { store, aegis, orchestrator } = runtime;

    const allowed = await aegis.middleware(req, res);
    if (!allowed) return;

    const method = String(req.method || 'GET').toUpperCase();
    const parsedUrl = new URL(req.url || '/', 'https://best-ia.vercel.app');
    const pathname = decodeURIComponent(parsedUrl.pathname);

    if (pathname === '/api/news' && (method === 'GET' || method === 'HEAD')) {
      await ensureNewsFresh(runtime, TWENTY_MINUTES_MS);
      const scope = parsedUrl.searchParams.get('scope') || undefined;
      const category = parsedUrl.searchParams.get('category') || undefined;
      const zone = parsedUrl.searchParams.get('zone') || undefined;
      const q = parsedUrl.searchParams.get('q') || undefined;
      const videosParam = parsedUrl.searchParams.get('videos');
      const onlyVideos = videosParam === '1' || videosParam === 'true';
      const limit = Number(parsedUrl.searchParams.get('limit') || 60);
      const offset = Number(parsedUrl.searchParams.get('offset') || 0);

      const articles = store.listArticles({ scope, category, zone, q, onlyVideos, limit, offset });
      const festivity = getSafeFestivity(runtime);
      sendJson(
        res,
        200,
        {
          ok: true,
          articles,
          stats: store.getStats(),
          festivity,
          serverTime: new Date().toISOString(),
          refreshIntervalMinutes: 20,
        },
        CDN_CACHE_20_MIN
      );
      return;
    }

    if (pathname === '/api/theme' && (method === 'GET' || method === 'HEAD')) {
      const rawPreview = parsedUrl.searchParams.get('preview');
      const hasPreview = Boolean(rawPreview && rawPreview.trim());
      const festivity = getSafeFestivity(runtime, rawPreview);
      sendJson(
        res,
        200,
        {
          ok: true,
          festivity,
          serverTime: new Date().toISOString(),
        },
        hasPreview ? 'no-store' : CDN_CACHE_20_MIN
      );
      return;
    }

    if (pathname.startsWith('/api/news/') && (method === 'GET' || method === 'HEAD')) {
      await ensureNewsFresh(runtime, TWENTY_MINUTES_MS);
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
      sendJson(
        res,
        200,
        { ok: true, article, signatureValid: aegis.verifyArticle(article) },
        'public, s-maxage=300, stale-while-revalidate=60'
      );
      return;
    }

    if (pathname.startsWith('/api/verify/') && (method === 'GET' || method === 'HEAD')) {
      await ensureNewsFresh(runtime, TWENTY_MINUTES_MS);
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
      sendJson(res, 200, {
        ok: true,
        verified: Boolean(aegis.verifyArticle(article)),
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

    if (pathname === '/api/agents/status' && (method === 'GET' || method === 'HEAD')) {
      await ensureNewsFresh(runtime, TWENTY_MINUTES_MS);
      sendJson(
        res,
        200,
        {
          ok: true,
          ...getCombinedAgentsStatus(runtime),
          stats: store.getStats(),
          refreshIntervalMinutes: 20,
        },
        CDN_CACHE_20_MIN
      );
      return;
    }

    if (pathname === '/api/agents/run' && (method === 'GET' || method === 'POST')) {
      const refreshResult = await ensureNewsFresh(runtime, TWENTY_MINUTES_MS);
      const combined = getCombinedAgentsStatus(runtime);
      sendJson(
        res,
        200,
        {
          ok: true,
          hostedOn: combined.hostedOn || 'Vercel Cloud + GitHub Actions 24/7',
          ...combined,
          festivity: getSafeFestivity(runtime),
          refreshResult,
          stats: store.getStats(),
          serverTime: new Date().toISOString(),
        },
        'no-store'
      );
      return;
    }

    if (pathname === '/api/agents/scan-now' && method === 'POST') {
      try {
        const rawBody = await readRequestBody(req, 16_384);
        if (rawBody && rawBody.trim()) JSON.parse(rawBody);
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
      sendJson(res, 200, {
        ok: true,
        telemetry: aegis.getSecurityTelemetry(),
      });
      return;
    }

    if (pathname === '/api/media-proxy' && (method === 'GET' || method === 'HEAD')) {
      await handleMediaProxy(req, res, parsedUrl.searchParams, runtime);
      return;
    }

    if (pathname === '/api/stream' && (method === 'GET' || method === 'HEAD')) {
      await ensureNewsFresh(runtime, TWENTY_MINUTES_MS);
      applySecurityHeaders(res);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }

      const rawLastId = req.headers?.['last-event-id'] || parsedUrl.searchParams.get('lastEventId');
      const parsedLastId = Number(rawLastId);
      const lastEventId = Number.isInteger(parsedLastId) && parsedLastId > 0 ? parsedLastId : 0;

      const initPayload = {
        serverless: true,
        mode: 'vercel-sync-20min',
        refreshIntervalMs: TWENTY_MINUTES_MS,
        replayedFrom: lastEventId || null,
        stats: store.getStats(),
        security: aegis.getSecurityTelemetry(),
        agents: getCombinedAgentsStatus(runtime),
        serverTime: new Date().toISOString(),
      };
      const initEv = runtime.recordSseEvent('init', initPayload);
      let body = `: best-ia-vercel-sync\nretry: ${TWENTY_MINUTES_MS}\n${initEv.frame}`;

      if (lastEventId > 0 && runtime.sseEventHistory.length > 0) {
        for (const entry of runtime.sseEventHistory) {
          if (entry.id > lastEventId && entry.id < initEv.id) {
            body += entry.frame;
          }
        }
      }

      res.end(body);
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Endpoint API no encontrado.' });
  } catch (err) {
    console.error('[BEST-IA Vercel API Error]:', err);
    sendJson(res, 500, { ok: false, error: 'Error interno protegido.' });
  }
}
