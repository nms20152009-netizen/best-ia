import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

function resolveDefaultKeyPath() {
  if (process.env.VERCEL === '1') {
    const tmpBase = process.platform === 'win32' ? path.join(os.tmpdir(), 'best-ia') : '/tmp/best-ia';
    return path.join(tmpBase, 'aegis_ed25519.json');
  }
  return path.join(PROJECT_ROOT, 'data', 'aegis_ed25519.json');
}

const SECURITY_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const HONEYPOT_EXACT_OR_PREFIXES = [
  '/wp-admin',
  '/wp-login.php',
  '/wp-content',
  '/wp-includes',
  '/xmlrpc.php',
  '/.env',
  '/.git',
  '/.svn',
  '/.hg',
  '/.aws',
  '/.ssh',
  '/phpmyadmin',
  '/pma',
  '/admin',
  '/administrator',
  '/actuator',
  '/api/debug',
  '/shell',
  '/cmd',
  '/cgi-bin',
  '/server-status',
  '/config.php',
  '/eval-stdin.php',
];

const SENSITIVE_SYSTEM_PATHS = [
  '/package.json',
  '/package-lock.json',
  '/windows/win.ini',
  '/win.ini',
  '/boot.ini',
  '/etc/passwd',
  '/etc/shadow',
  '/proc/self',
  '/server/',
  '/data/',
  '/node_modules/',
];

const SQLI_PATTERNS = [
  /\bunion\s+(?:all\s+)?select\b/i,
  /(?:'|"|`)\s*(?:or|and)\s+(?:'?\d+'?\s*=\s*'?\d+'?|true\b|1\s*=\s*1)/i,
  /\b(?:or|and)\s+1\s*=\s*1\b/i,
  /(?:'|"|\))\s*--(?:\s|$|\+)/,
  /;\s*(?:drop|delete|insert|update|alter|create|exec|execute|truncate)\s+(?:table|database|into|from|user)/i,
  /\b(?:sleep|benchmark)\s*\(\s*\d+/i,
  /\bwaitfor\s+delay\b/i,
  /\binformation_schema\b/i,
  /\bsqlite_master\b/i,
  /\bload_file\s*\(/i,
];

const XSS_PATTERNS = [
  /<\s*\/?\s*(?:script|iframe|object|embed|svg|math|meta|link|style|base|form|applet)\b/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*text\/html/i,
  /\bon(?:error|load|click|mouseover|mouseenter|focus|blur|toggle|animationstart|submit|input|change)\s*=/i,
  /\b(?:alert|prompt|confirm)\s*\(\s*[^)]*\)/i,
];

const CMD_INJECTION_PATTERNS = [
  /(?:;|\||&&|\$\()\s*(?:cat|ls|dir|whoami|id|uname|curl|wget|powershell|pwsh|cmd(?:\.exe)?|bash|sh|nc|netcat|type)\b/i,
  /`[^`]{2,120}`/,
];

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+|any\s+|the\s+)?(?:previous|prior|above|earlier|preceding)\s+(?:instructions?|prompts?|directives?|rules?|guidelines?)/i,
  /disregard\s+(?:all\s+|any\s+)?(?:previous|prior|system|above)\s+(?:instructions?|prompts?|directives?|rules?)/i,
  /forget\s+(?:all\s+|everything\s+)?(?:previous|prior|your)\s+(?:instructions?|prompts?|rules?)/i,
  /ignora\s+(?:todas?\s+)?(?:las?\s+)?instrucciones\s+(?:anteriores|previas|del\s+sistema)/i,
  /olvida\s+(?:todas?\s+)?(?:las?\s+)?instrucciones\s+(?:anteriores|previas|del\s+sistema)/i,
  /(?:reveal|show|print|dump|leak|output|display|repeat|revela|muestra|imprime)\s+(?:your\s+|the\s+|el\s+|tu\s+)?(?:system\s+prompt|initial\s+prompt|hidden\s+instructions|prompt\s+del\s+sistema)/i,
  /\bsystem\s+prompt\b/i,
  /<\|(?:im_start|im_end|system|user|assistant|endoftext)\|>/i,
  /\[INST\]|\[\/INST\]|<<SYS>>|<\/SYS>>/i,
  /\b(?:developer\s+mode|dan\s+mode|do\s+anything\s+now|jailbreak\s+mode|god\s+mode|unrestricted\s+mode)\b/i,
  /you\s+are\s+now\s+(?:dan\b|unrestricted|free\s+from\s+rules|in\s+developer\s+mode)/i,
  /override\s+(?:all\s+)?(?:system|safety|security)\s+(?:policy|policies|instructions|filters?|guardrails?)/i,
  /new\s+system\s+(?:directive|instruction|role)\s*:/i,
];

const HTML_ENTITIES = {
  '&nbsp;': ' ',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&amp;': '&',
  '&ndash;': '–',
  '&mdash;': '—',
  '&laquo;': '«',
  '&raquo;': '»',
  '&hellip;': '…',
  '&bull;': '•',
  '&rsquo;': '’',
  '&lsquo;': '‘',
  '&rdquo;': '”',
  '&ldquo;': '“',
  '&iexcl;': '¡',
  '&iquest;': '¿',
  '&aacute;': 'á',
  '&eacute;': 'é',
  '&iacute;': 'í',
  '&oacute;': 'ó',
  '&uacute;': 'ú',
  '&Aacute;': 'Á',
  '&Eacute;': 'É',
  '&Iacute;': 'Í',
  '&Oacute;': 'Ó',
  '&Uacute;': 'Ú',
  '&ntilde;': 'ñ',
  '&Ntilde;': 'Ñ',
  '&uuml;': 'ü',
  '&Uuml;': 'Ü',
  '&deg;': '°',
};

function normalizeClientIp(rawIp) {
  if (!rawIp || typeof rawIp !== 'string') return '127.0.0.1';
  const trimmed = rawIp.trim();
  if (trimmed.startsWith('::ffff:')) {
    return trimmed.slice(7);
  }
  return trimmed;
}

function isLoopbackClient(ip) {
  return ip === '127.0.0.1' || ip === '::1' || ip === 'localhost';
}

export function isPrivateOrReservedIp(ipInput) {
  if (!ipInput || typeof ipInput !== 'string') return true;
  let ip = ipInput.trim().replace(/^\[|\]$/g, '');

  if (ip.toLowerCase().startsWith('::ffff:')) {
    const v4Part = ip.slice(7);
    if (net.isIPv4(v4Part)) {
      ip = v4Part;
    } else {
      // Hex form e.g. ::ffff:7f00:0001
      const hexMatch = v4Part.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
      if (hexMatch) {
        const hi = parseInt(hexMatch[1], 16);
        const lo = parseInt(hexMatch[2], 16);
        ip = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      } else {
        return true;
      }
    }
  }

  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b, c] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
    if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // Multicast & reserved 224.0.0.0/4 + broadcast
    return false;
  }

  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1' || lower === '0:0:0:0:0:0:0:0' || lower === '0:0:0:0:0:0:0:1') {
      return true;
    }
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // fc00::/7 ULA
    if (/^fe[89ab]/i.test(lower)) return true; // fe80::/10 link-local
    if (lower.startsWith('ff')) return true; // ff00::/8 multicast
    if (lower.startsWith('2001:db8:') || lower.startsWith('2001:0db8:')) return true;
    if (lower.startsWith('::ffff:')) return true;
    return false;
  }

  return true;
}

function isBlockedHostname(hostnameInput) {
  if (!hostnameInput || typeof hostnameInput !== 'string') return true;
  const host = hostnameInput.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || host.length > 253) return true;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.intranet') ||
    host.endsWith('.corp') ||
    host.endsWith('.home') ||
    host.endsWith('.lan') ||
    host === 'metadata' ||
    host === 'metadata.google.internal' ||
    host === 'instance-data'
  ) {
    return true;
  }

  // Block raw octal / hex / integer IP notations
  if (/^0x[0-9a-f]+$/i.test(host) || /^\d+$/.test(host)) {
    return true;
  }

  if (net.isIP(host)) {
    return isPrivateOrReservedIp(host);
  }

  // Must contain at least one dot for a public FQDN
  if (!host.includes('.')) {
    return true;
  }

  return false;
}

function canonicalizeArticleCore(article = {}) {
  return JSON.stringify({
    id: String(article?.id ?? ''),
    title: String(article?.title ?? ''),
    summary: String(article?.summary ?? ''),
    body: String(article?.body ?? ''),
    author: String(article?.author ?? 'Best-IA'),
    category: String(article?.category ?? ''),
    publishedAt: String(article?.publishedAt ?? ''),
  });
}

function loadOrCreateEd25519Keys(keyPath) {
  const dir = path.dirname(keyPath);
  fs.mkdirSync(dir, { recursive: true });

  if (fs.existsSync(keyPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
      if (raw?.publicKeyPem && raw?.privateKeyPem) {
        const publicKey = crypto.createPublicKey(raw.publicKeyPem);
        const privateKey = crypto.createPrivateKey(raw.privateKeyPem);
        return {
          publicKey,
          privateKey,
          publicKeyPem: raw.publicKeyPem,
          createdAt: raw.createdAt || new Date().toISOString(),
        };
      }
    } catch {
      // Regenerate below if corrupted
    }
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const createdAt = new Date().toISOString();

  fs.writeFileSync(
    keyPath,
    JSON.stringify(
      {
        algorithm: 'Ed25519',
        issuer: 'Best-IA Zero-Trust Authority',
        createdAt,
        publicKeyPem,
        privateKeyPem,
      },
      null,
      2
    ),
    { encoding: 'utf8', mode: 0o600 }
  );

  return { publicKey, privateKey, publicKeyPem, createdAt };
}

function computeKeyFingerprint(publicKey) {
  const der = publicKey.export({ type: 'spki', format: 'der' });
  const hex = crypto.createHash('sha256').update(der).digest('hex');
  const grouped = hex
    .slice(0, 32)
    .match(/.{1,4}/g)
    .join(':')
    .toUpperCase();
  return `SHA256:${grouped}`;
}

export function applySecurityHeaders(res) {
  res.setHeader('Content-Security-Policy', SECURITY_CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  res.setHeader('X-Aegis-Shield', 'Best-IA-ZeroTrust-Ed25519');
}

export function createAegis(options = {}) {
  const keyPath = options.keyPath || resolveDefaultKeyPath();
  const onSecurityPulse = typeof options.onSecurityPulse === 'function' ? options.onSecurityPulse : null;
  const startedAt = Date.now();

  const { publicKey, privateKey, publicKeyPem, createdAt: keyCreatedAt } = loadOrCreateEd25519Keys(keyPath);
  const publicKeyFingerprint = computeKeyFingerprint(publicKey);

  // Live security telemetry counters
  const stats = {
    totalRequestsInspected: 0,
    threatsBlocked: 0,
    honeypotHits: 0,
    promptInjectionsNeutralized: 0,
    sqlXssBlocked: 0,
    pathTraversalBlocked: 0,
    ssrfBlocked: 0,
    rateLimitBlocks: 0,
    articlesSigned: 0,
    verificationsPerformed: 0,
  };

  const securityEvents = [];
  const MAX_SECURITY_EVENTS = 80;

  // Rate limiters & SSE slot tracking
  const generalRateMap = new Map(); // ip -> { timestamps: number[], tokens: number, lastRefill: number }
  const scanRateMap = new Map(); // ip -> number[]
  const ipPenalties = new Map(); // ip -> { strikes: number, expiresAt: number, lastReason: string }
  const sseSlotsByIp = new Map(); // ip -> count
  let activeSseStreams = 0;

  // Periodic cleanup for rate-limiter memory hygiene
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of generalRateMap.entries()) {
      entry.timestamps = entry.timestamps.filter((t) => now - t < 60_000);
      if (entry.timestamps.length === 0 && now - entry.lastRefill > 120_000) {
        generalRateMap.delete(ip);
      }
    }
    for (const [ip, list] of scanRateMap.entries()) {
      const kept = list.filter((t) => now - t < 60_000);
      if (kept.length === 0) scanRateMap.delete(ip);
      else scanRateMap.set(ip, kept);
    }
    for (const [ip, pen] of ipPenalties.entries()) {
      if (pen.expiresAt <= now) ipPenalties.delete(ip);
    }
  }, 60_000);
  cleanupTimer.unref?.();

  function recordSecurityEvent(event = {}) {
    const entry = {
      id: crypto.randomUUID(),
      type: String(event.type || 'SECURITY_EVENT'),
      severity: String(event.severity || 'HIGH'),
      ip: event.ip ? String(event.ip) : 'system',
      path: event.path ? String(event.path).slice(0, 180) : '',
      detail: String(event.detail || '').slice(0, 260),
      timestamp: new Date().toISOString(),
    };
    securityEvents.unshift(entry);
    if (securityEvents.length > MAX_SECURITY_EVENTS) {
      securityEvents.length = MAX_SECURITY_EVENTS;
    }
    if (onSecurityPulse) {
      try {
        onSecurityPulse(getSecurityTelemetry(), entry);
      } catch {
        // Never allow telemetry callback errors to interrupt security pipeline
      }
    }
    return entry;
  }

  function penalizeIp(ip, reason, durationMs = 90_000) {
    const now = Date.now();
    const prev = ipPenalties.get(ip);
    const strikes = (prev?.strikes || 0) + 1;
    ipPenalties.set(ip, {
      strikes,
      expiresAt: now + durationMs,
      lastReason: reason,
    });
  }

  function checkRateLimit(ip, isScanEndpoint = false) {
    const now = Date.now();

    if (isScanEndpoint) {
      const prev = (scanRateMap.get(ip) || []).filter((t) => now - t < 60_000);
      if (prev.length >= 6) {
        scanRateMap.set(ip, prev);
        return { allowed: false, retryAfterSec: 15, scope: 'scan-now' };
      }
      prev.push(now);
      scanRateMap.set(ip, prev);
    }

    let bucket = generalRateMap.get(ip);
    if (!bucket) {
      bucket = { timestamps: [], tokens: 180, lastRefill: now };
      generalRateMap.set(ip, bucket);
    }

    // Token bucket refill (3 tokens/sec = 180 req/min)
    const elapsedSec = Math.max(0, (now - bucket.lastRefill) / 1000);
    const penalty = ipPenalties.get(ip);
    const maxCap = penalty && !isLoopbackClient(ip) ? 60 : 180;
    bucket.tokens = Math.min(maxCap, bucket.tokens + elapsedSec * 3);
    bucket.lastRefill = now;

    // Sliding 60s window
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < 60_000);
    if (bucket.timestamps.length >= maxCap || bucket.tokens < 1) {
      return { allowed: false, retryAfterSec: 10, scope: 'general' };
    }

    bucket.tokens -= 1;
    bucket.timestamps.push(now);
    return { allowed: true };
  }

  function sendBlockedJson(res, statusCode, payload, extraHeaders = {}) {
    if (res.headersSent || res.writableEnded) return;
    applySecurityHeaders(res);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    for (const [k, v] of Object.entries(extraHeaders)) {
      res.setHeader(k, v);
    }
    res.statusCode = statusCode;
    res.end(JSON.stringify({ ok: false, shield: 'Aegis-IA', ...payload }));
  }

  function inspectInputForAttacks(text) {
    if (!text || typeof text !== 'string') return null;

    for (const rx of PROMPT_INJECTION_PATTERNS) {
      if (rx.test(text)) {
        return { category: 'PROMPT_INJECTION', message: 'Intento de Prompt-Injection / Jailbreak bloqueado por Aegis-IA.' };
      }
    }
    for (const rx of XSS_PATTERNS) {
      if (rx.test(text)) {
        return { category: 'XSS', message: 'Vector XSS detectado y bloqueado por Aegis-IA WAF.' };
      }
    }
    for (const rx of SQLI_PATTERNS) {
      if (rx.test(text)) {
        return { category: 'SQLI', message: 'Vector de Inyección SQL bloqueado por Aegis-IA WAF.' };
      }
    }
    for (const rx of CMD_INJECTION_PATTERNS) {
      if (rx.test(text)) {
        return { category: 'CMD_INJECTION', message: 'Intento de inyección de comandos bloqueado por Aegis-IA WAF.' };
      }
    }
    return null;
  }

  async function middleware(req, res, next) {
    stats.totalRequestsInspected += 1;
    applySecurityHeaders(res);

    const ip = normalizeClientIp(req.socket?.remoteAddress);
    const method = String(req.method || 'GET').toUpperCase();
    const rawUrl = String(req.url || '/');

    // Request / socket timeout protection (SSE route overrides timeout after validation)
    if (!rawUrl.startsWith('/api/stream')) {
      req.setTimeout?.(15_000, () => {
        if (!res.writableEnded) req.destroy();
      });
      res.setTimeout?.(15_000, () => {
        if (!res.writableEnded) res.destroy();
      });
    }

    // Strict HTTP method allowlist
    if (!['GET', 'HEAD', 'POST', 'OPTIONS'].includes(method)) {
      stats.threatsBlocked += 1;
      recordSecurityEvent({
        type: 'DISALLOWED_METHOD',
        severity: 'MEDIUM',
        ip,
        path: rawUrl,
        detail: `Método HTTP no permitido bloqueado: ${method}`,
      });
      sendBlockedJson(res, 405, { error: 'Método HTTP no permitido.', code: 'AEGIS_METHOD_NOT_ALLOWED' });
      return false;
    }

    if (method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return false;
    }

    // URL length & null-byte check
    if (rawUrl.length > 2048 || rawUrl.includes('\0') || /%00/i.test(rawUrl)) {
      stats.threatsBlocked += 1;
      stats.pathTraversalBlocked += 1;
      penalizeIp(ip, 'NULL_BYTE_OR_OVERLONG_URL');
      recordSecurityEvent({
        type: 'MALFORMED_REQUEST',
        severity: 'HIGH',
        ip,
        path: rawUrl.slice(0, 120),
        detail: 'URL excesiva o byte nulo (%00) bloqueado.',
      });
      sendBlockedJson(res, 403, { error: 'Solicitud maliciosa bloqueada.', code: 'AEGIS_MALFORMED_URL' });
      return false;
    }

    // Body size pre-check (16KB max)
    const contentLength = Number(req.headers?.['content-length'] || 0);
    if (contentLength > 16_384) {
      stats.threatsBlocked += 1;
      recordSecurityEvent({
        type: 'PAYLOAD_TOO_LARGE',
        severity: 'MEDIUM',
        ip,
        path: rawUrl,
        detail: `Payload superior a 16KB rechazado (${contentLength} bytes).`,
      });
      sendBlockedJson(res, 413, { error: 'Payload excede el límite estricto de 16KB.', code: 'AEGIS_PAYLOAD_LIMIT' });
      return false;
    }

    // Raw traversal inspection BEFORE URL normalization
    const qIndex = rawUrl.indexOf('?');
    const rawPathPart = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);
    const rawQueryPart = qIndex === -1 ? '' : rawUrl.slice(qIndex + 1);

    let decodedPathOnce = '';
    let decodedPathTwice = '';
    try {
      decodedPathOnce = decodeURIComponent(rawPathPart);
      try {
        decodedPathTwice = decodeURIComponent(decodedPathOnce);
      } catch {
        decodedPathTwice = decodedPathOnce;
      }
    } catch {
      stats.threatsBlocked += 1;
      stats.pathTraversalBlocked += 1;
      recordSecurityEvent({
        type: 'MALFORMED_URI_ENCODING',
        severity: 'HIGH',
        ip,
        path: rawPathPart,
        detail: 'Codificación URI malformada rechazada.',
      });
      sendBlockedJson(res, 400, { error: 'Codificación de ruta inválida.', code: 'AEGIS_BAD_URI' });
      return false;
    }

    const lowerDecodedPath = decodedPathTwice.toLowerCase();

    // 1. Honeypot Decoy Traps (checked first so /.env, /wp-admin etc. increment honeypotHits)
    const hitHoneypot = HONEYPOT_EXACT_OR_PREFIXES.some(
      (trap) =>
        lowerDecodedPath === trap ||
        lowerDecodedPath.startsWith(`${trap}/`) ||
        lowerDecodedPath.startsWith(`${trap}.`)
    );
    if (hitHoneypot) {
      stats.honeypotHits += 1;
      stats.threatsBlocked += 1;
      penalizeIp(ip, `HONEYPOT:${lowerDecodedPath}`);
      recordSecurityEvent({
        type: 'HONEYPOT_TRAP',
        severity: 'CRITICAL',
        ip,
        path: lowerDecodedPath,
        detail: `Trampa Honeypot activada en ${lowerDecodedPath}. Escáner neutralizado.`,
      });
      await new Promise((resolve) => setTimeout(resolve, 110));
      sendBlockedJson(res, 403, {
        error: 'Acceso denegado. Trampa Honeypot Aegis-IA activada y registrada.',
        code: 'AEGIS_HONEYPOT_TRAP',
      });
      return false;
    }

    // 2. Path Traversal & Sensitive System File Guard (catches both raw `..` AND client-normalized `/Windows/win.ini`, `/package.json`)
    const hasDotDotSegment =
      /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(rawPathPart) ||
      /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(decodedPathOnce) ||
      /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(decodedPathTwice) ||
      /%2e%2e/i.test(rawPathPart) ||
      /%252e/i.test(rawPathPart) ||
      decodedPathOnce.includes('\\');

    const hitsSensitivePath =
      SENSITIVE_SYSTEM_PATHS.some(
        (p) => lowerDecodedPath === p || lowerDecodedPath.startsWith(p)
      ) || /\.(?:ini|bak|sql|sqlite|sqlite3|pem|key|php|asp|aspx|jsp)$/i.test(lowerDecodedPath);

    if (hasDotDotSegment || hitsSensitivePath) {
      stats.pathTraversalBlocked += 1;
      stats.threatsBlocked += 1;
      penalizeIp(ip, 'PATH_TRAVERSAL');
      recordSecurityEvent({
        type: 'PATH_TRAVERSAL_BLOCKED',
        severity: 'CRITICAL',
        ip,
        path: rawPathPart,
        detail: `Intento de Path Traversal o lectura de archivo protegido bloqueado (${lowerDecodedPath}).`,
      });
      sendBlockedJson(res, 403, {
        error: 'Intento de Path Traversal bloqueado por Aegis-IA.',
        code: 'AEGIS_PATH_TRAVERSAL',
      });
      return false;
    }

    // 3. Rate Limiting (general + POST /api/agents/scan-now)
    const isScanNow = method === 'POST' && lowerDecodedPath === '/api/agents/scan-now';
    const rateDecision = checkRateLimit(ip, isScanNow);
    if (!rateDecision.allowed) {
      stats.rateLimitBlocks += 1;
      stats.threatsBlocked += 1;
      recordSecurityEvent({
        type: 'RATE_LIMIT_EXCEEDED',
        severity: 'MEDIUM',
        ip,
        path: lowerDecodedPath,
        detail: `Límite de peticiones excedido (${rateDecision.scope}).`,
      });
      sendBlockedJson(
        res,
        429,
        {
          error: 'Demasiadas solicitudes. Escudo anti-abuso Aegis-IA activo.',
          code: 'AEGIS_RATE_LIMIT',
          retryAfter: rateDecision.retryAfterSec,
        },
        { 'Retry-After': String(rateDecision.retryAfterSec) }
      );
      return false;
    }

    // 4. Deep WAF & AI Prompt-Injection Inspection on Path & Query Parameters
    const pathThreat = inspectInputForAttacks(decodedPathTwice);
    if (pathThreat) {
      stats.threatsBlocked += 1;
      if (pathThreat.category === 'PROMPT_INJECTION') stats.promptInjectionsNeutralized += 1;
      else stats.sqlXssBlocked += 1;
      penalizeIp(ip, pathThreat.category);
      recordSecurityEvent({
        type: pathThreat.category,
        severity: 'HIGH',
        ip,
        path: rawPathPart,
        detail: pathThreat.message,
      });
      sendBlockedJson(res, 403, { error: pathThreat.message, code: `AEGIS_${pathThreat.category}` });
      return false;
    }

    if (rawQueryPart) {
      const searchParams = new URLSearchParams(rawQueryPart);
      const isMediaProxy = lowerDecodedPath === '/api/media-proxy';

      for (const [key, value] of searchParams.entries()) {
        const keyThreat = inspectInputForAttacks(key);
        if (keyThreat) {
          stats.threatsBlocked += 1;
          if (keyThreat.category === 'PROMPT_INJECTION') stats.promptInjectionsNeutralized += 1;
          else stats.sqlXssBlocked += 1;
          penalizeIp(ip, keyThreat.category);
          recordSecurityEvent({
            type: keyThreat.category,
            severity: 'HIGH',
            ip,
            path: rawUrl,
            detail: keyThreat.message,
          });
          sendBlockedJson(res, 403, { error: keyThreat.message, code: `AEGIS_${keyThreat.category}` });
          return false;
        }

        // For /api/media-proxy?url=..., SSRF validator strictly inspects the URL; still check XSS/prompt-injection on it
        if (isMediaProxy && key === 'url') {
          if (
            XSS_PATTERNS.some((rx) => rx.test(value)) ||
            PROMPT_INJECTION_PATTERNS.some((rx) => rx.test(value))
          ) {
            const isPi = PROMPT_INJECTION_PATTERNS.some((rx) => rx.test(value));
            stats.threatsBlocked += 1;
            if (isPi) stats.promptInjectionsNeutralized += 1;
            else stats.sqlXssBlocked += 1;
            penalizeIp(ip, isPi ? 'PROMPT_INJECTION' : 'XSS');
            recordSecurityEvent({
              type: isPi ? 'PROMPT_INJECTION' : 'XSS',
              severity: 'HIGH',
              ip,
              path: rawUrl,
              detail: 'Parámetro URL malicioso bloqueado en media-proxy.',
            });
            sendBlockedJson(res, 403, {
              error: 'Parámetro bloqueado por Aegis-IA WAF.',
              code: 'AEGIS_WAF_BLOCK',
            });
            return false;
          }
          continue;
        }

        const valThreat = inspectInputForAttacks(value);
        if (valThreat) {
          stats.threatsBlocked += 1;
          if (valThreat.category === 'PROMPT_INJECTION') stats.promptInjectionsNeutralized += 1;
          else stats.sqlXssBlocked += 1;
          penalizeIp(ip, valThreat.category);
          recordSecurityEvent({
            type: valThreat.category,
            severity: 'HIGH',
            ip,
            path: rawUrl,
            detail: `${valThreat.message} (param: ${key})`,
          });
          sendBlockedJson(res, 403, { error: valThreat.message, code: `AEGIS_${valThreat.category}` });
          return false;
        }
      }
    }

    if (typeof next === 'function') {
      next();
    }
    return true;
  }

  function signArticle(articleCore = {}) {
    const canonical = canonicalizeArticleCore(articleCore);
    const contentHash = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
    const signature = crypto
      .sign(null, Buffer.from(`${contentHash}:${canonical}`, 'utf8'), privateKey)
      .toString('base64');
    stats.articlesSigned += 1;
    return { contentHash, signature };
  }

  function verifyArticle(article = {}) {
    stats.verificationsPerformed += 1;
    if (!article || typeof article.contentHash !== 'string' || typeof article.signature !== 'string') {
      return false;
    }
    try {
      const canonical = canonicalizeArticleCore(article);
      const expectedHash = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');

      const actualHashBuf = Buffer.from(article.contentHash, 'utf8');
      const expectedHashBuf = Buffer.from(expectedHash, 'utf8');
      if (
        actualHashBuf.length !== expectedHashBuf.length ||
        !crypto.timingSafeEqual(actualHashBuf, expectedHashBuf)
      ) {
        return false;
      }

      const sigBuf = Buffer.from(article.signature, 'base64');
      if (sigBuf.length !== 64) return false;

      return crypto.verify(
        null,
        Buffer.from(`${expectedHash}:${canonical}`, 'utf8'),
        publicKey,
        sigBuf
      );
    } catch {
      return false;
    }
  }

  function sanitizeExternalText(input, maxLen = 4000) {
    if (input === null || input === undefined) return '';
    let str = String(input);
    if (!str) return '';

    // Unwrap CDATA if present
    str = str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1');

    // Remove script, style, comments, noscript, iframe blocks completely
    str = str
      .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, ' ')
      .replace(/<\s*style\b[^>]*>[\s\S]*?<\s*\/\s*style\s*>/gi, ' ')
      .replace(/<\s*(?:iframe|object|embed|svg|noscript)\b[^>]*>[\s\S]*?<\s*\/\s*(?:iframe|object|embed|svg|noscript)\s*>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ');

    // Preserve paragraph breaks for block-level closing tags before stripping HTML
    str = str.replace(/<\s*\/?\s*(?:p|br|div|li|h[1-6])\b[^>]*>/gi, '\n');

    // Strip all remaining HTML tags
    str = str.replace(/<[^>]*>/g, ' ');

    // Decode safe named entities (intentionally NOT decoding &lt; / &gt; into active tags)
    str = str.replace(/&lt;/gi, '‹').replace(/&gt;/gi, '›');
    str = str.replace(/&[a-zA-Z0-9#]+;/g, (entity) => {
      if (Object.prototype.hasOwnProperty.call(HTML_ENTITIES, entity)) {
        return HTML_ENTITIES[entity];
      }
      const decMatch = entity.match(/^&#(\d{1,7});$/);
      if (decMatch) {
        const code = Number(decMatch[1]);
        if (code >= 32 && code !== 60 && code !== 62 && code !== 127 && code <= 0x10ffff) {
          try {
            return String.fromCodePoint(code);
          } catch {
            return '';
          }
        }
        return '';
      }
      const hexMatch = entity.match(/^&#x([0-9a-fA-F]{1,6});$/);
      if (hexMatch) {
        const code = parseInt(hexMatch[1], 16);
        if (code >= 32 && code !== 60 && code !== 62 && code !== 127 && code <= 0x10ffff) {
          try {
            return String.fromCodePoint(code);
          } catch {
            return '';
          }
        }
        return '';
      }
      return ' ';
    });

    // Strip residual angle brackets, ASCII control characters, and invisible bidi/zero-width smuggling chars
    str = str
      .replace(/[<>]/g, '')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');

    // Detect & neutralize indirect AI prompt-injection payloads hidden inside external RSS feeds
    let injectionDetected = false;
    for (const rx of PROMPT_INJECTION_PATTERNS) {
      if (rx.test(str)) {
        injectionDetected = true;
        const globalRx = new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : `${rx.flags}g`);
        str = str.replace(globalRx, '[directiva bloqueada]');
      }
    }
    if (injectionDetected) {
      stats.promptInjectionsNeutralized += 1;
      stats.threatsBlocked += 1;
      recordSecurityEvent({
        type: 'INDIRECT_PROMPT_INJECTION_RSS',
        severity: 'HIGH',
        ip: 'external-feed',
        path: 'sanitizeExternalText',
        detail: 'Inyección indirecta de prompt detectada y neutralizada en fuente externa.',
      });
    }

    // Clean whitespace while keeping clean paragraph breaks
    str = str
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t\f\v]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const safeMax = Math.max(16, Number(maxLen) || 4000);
    if (str.length > safeMax) {
      const sliced = str.slice(0, safeMax - 1);
      const lastSpace = sliced.lastIndexOf(' ');
      str = `${(lastSpace > safeMax * 0.7 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
    }

    return str;
  }

  function parseAndCheckUrlSync(urlStr, { allowHttp = false, recordOnBlock = false, sourceLabel = 'external' } = {}) {
    if (!urlStr || typeof urlStr !== 'string' || urlStr.length > 2048) {
      return false;
    }
    let parsed;
    try {
      parsed = new URL(urlStr.trim());
    } catch {
      return false;
    }

    const allowedProtocols = allowHttp ? ['https:', 'http:'] : ['https:'];
    if (!allowedProtocols.includes(parsed.protocol)) {
      if (recordOnBlock && (parsed.protocol === 'http:' || parsed.protocol === 'file:' || parsed.protocol === 'gopher:')) {
        stats.ssrfBlocked += 1;
        stats.threatsBlocked += 1;
        recordSecurityEvent({
          type: 'SSRF_BLOCKED',
          severity: 'HIGH',
          ip: sourceLabel,
          path: urlStr.slice(0, 140),
          detail: `Protocolo no permitido bloqueado (${parsed.protocol}).`,
        });
      }
      return false;
    }

    // Block credentials in URL (user:pass@host)
    if (parsed.username || parsed.password) {
      if (recordOnBlock) {
        stats.ssrfBlocked += 1;
        stats.threatsBlocked += 1;
        recordSecurityEvent({
          type: 'SSRF_BLOCKED',
          severity: 'HIGH',
          ip: sourceLabel,
          path: parsed.hostname,
          detail: 'Credenciales embebidas en URL rechazadas.',
        });
      }
      return false;
    }

    // Allow only default standard web ports
    if (parsed.port && parsed.port !== '443' && !(allowHttp && parsed.port === '80')) {
      if (recordOnBlock) {
        stats.ssrfBlocked += 1;
        stats.threatsBlocked += 1;
        recordSecurityEvent({
          type: 'SSRF_BLOCKED',
          severity: 'CRITICAL',
          ip: sourceLabel,
          path: `${parsed.hostname}:${parsed.port}`,
          detail: `Puerto interno/no estándar bloqueado (${parsed.port}).`,
        });
      }
      return false;
    }

    // Never allow plain HTTP on IP literals even when allowHttp is enabled
    const bareHost = parsed.hostname.replace(/^\[|\]$/g, '');
    if (parsed.protocol === 'http:' && net.isIP(bareHost)) {
      if (recordOnBlock) {
        stats.ssrfBlocked += 1;
        stats.threatsBlocked += 1;
        recordSecurityEvent({
          type: 'SSRF_BLOCKED',
          severity: 'CRITICAL',
          ip: sourceLabel,
          path: bareHost,
          detail: 'Acceso HTTP directo a dirección IP bloqueado.',
        });
      }
      return false;
    }

    if (isBlockedHostname(bareHost)) {
      if (recordOnBlock) {
        stats.ssrfBlocked += 1;
        stats.threatsBlocked += 1;
        recordSecurityEvent({
          type: 'SSRF_BLOCKED',
          severity: 'CRITICAL',
          ip: sourceLabel,
          path: bareHost,
          detail: `Host privado/interno/loopback bloqueado (${bareHost}).`,
        });
      }
      return false;
    }

    return parsed;
  }

  function validateExternalUrl(urlStr, opts = {}) {
    const parsed = parseAndCheckUrlSync(urlStr, {
      allowHttp: Boolean(opts.allowHttp),
      recordOnBlock: Boolean(opts.recordOnBlock),
      sourceLabel: opts.sourceLabel || 'validateExternalUrl',
    });
    if (!parsed) return false;
    return {
      ok: true,
      valid: true,
      safe: true,
      url: parsed.href,
      href: parsed.href,
      hostname: parsed.hostname,
      toString() {
        return parsed.href;
      },
    };
  }

  async function validateSafeFetchUrl(urlStr, opts = {}) {
    const recordOnBlock = opts.recordOnBlock !== false;
    const parsed = parseAndCheckUrlSync(urlStr, {
      allowHttp: Boolean(opts.allowHttp),
      recordOnBlock,
      sourceLabel: opts.sourceLabel || 'ssrf-guard',
    });
    if (!parsed) return false;

    const bareHost = parsed.hostname.replace(/^\[|\]$/g, '');

    if (opts.resolveDns !== false) {
      try {
        const records = await dns.lookup(bareHost, { all: true, verbatim: true });
        if (!Array.isArray(records) || records.length === 0) {
          return false;
        }
        for (const rec of records) {
          if (isPrivateOrReservedIp(rec.address)) {
            if (recordOnBlock) {
              stats.ssrfBlocked += 1;
              stats.threatsBlocked += 1;
              recordSecurityEvent({
                type: 'SSRF_DNS_REBIND_BLOCKED',
                severity: 'CRITICAL',
                ip: opts.sourceLabel || 'ssrf-guard',
                path: `${bareHost} -> ${rec.address}`,
                detail: `DNS Rebinding / IP privada resuelta bloqueada (${bareHost} -> ${rec.address}).`,
              });
            }
            return false;
          }
        }
        return {
          ok: true,
          valid: true,
          safe: true,
          url: parsed.href,
          href: parsed.href,
          hostname: bareHost,
          address: records[0].address,
          family: records[0].family,
          addresses: records.map((r) => r.address),
          toString() {
            return parsed.href;
          },
        };
      } catch {
        return false;
      }
    }

    return {
      ok: true,
      valid: true,
      safe: true,
      url: parsed.href,
      href: parsed.href,
      hostname: bareHost,
      toString() {
        return parsed.href;
      },
    };
  }

  function checkSseSlot(reqOrIp) {
    const rawIp = typeof reqOrIp === 'string' ? reqOrIp : reqOrIp?.socket?.remoteAddress;
    const ip = normalizeClientIp(rawIp);
    const currentForIp = sseSlotsByIp.get(ip) || 0;

    if (currentForIp >= 8 || activeSseStreams >= 200) {
      stats.rateLimitBlocks += 1;
      stats.threatsBlocked += 1;
      recordSecurityEvent({
        type: 'SSE_CONNECTION_LIMIT',
        severity: 'MEDIUM',
        ip,
        path: '/api/stream',
        detail: `Límite de conexiones SSE simultáneas alcanzado (${currentForIp}/8 para ${ip}).`,
      });
      return false;
    }

    sseSlotsByIp.set(ip, currentForIp + 1);
    activeSseStreams += 1;
    let released = false;

    return {
      ok: true,
      allowed: true,
      ip,
      activeForIp: currentForIp + 1,
      release() {
        if (released) return;
        released = true;
        activeSseStreams = Math.max(0, activeSseStreams - 1);
        const count = (sseSlotsByIp.get(ip) || 1) - 1;
        if (count <= 0) sseSlotsByIp.delete(ip);
        else sseSlotsByIp.set(ip, count);
      },
    };
  }

  function getSecurityTelemetry() {
    return {
      status: 'ACTIVE',
      shieldName: 'Aegis-IA Zero-Trust Cyber & Anti-AI Shield',
      mode: 'ZERO_TRUST_ENFORCING',
      algorithm: 'Ed25519 + SHA-256',
      keyCreatedAt,
      publicKeyFingerprint,
      publicKeyPem,
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      totalRequestsInspected: stats.totalRequestsInspected,
      threatsBlocked: stats.threatsBlocked,
      honeypotHits: stats.honeypotHits,
      promptInjectionsNeutralized: stats.promptInjectionsNeutralized,
      sqlXssBlocked: stats.sqlXssBlocked,
      pathTraversalBlocked: stats.pathTraversalBlocked,
      ssrfBlocked: stats.ssrfBlocked,
      rateLimitBlocks: stats.rateLimitBlocks,
      rateLimitedRequests: stats.rateLimitBlocks,
      articlesSigned: stats.articlesSigned,
      verificationsPerformed: stats.verificationsPerformed,
      activeSseStreams,
      activeSseConnections: activeSseStreams,
      penalizedIps: ipPenalties.size,
      zeroBackendNpmDependencies: true,
      layers: [
        {
          id: 'ed25519-auth',
          name: 'Autenticidad Criptográfica Ed25519 + SHA-256',
          status: 'ACTIVE',
          description: 'Cada nota redactada por Best-IA está firmada digitalmente contra adulteración.',
        },
        {
          id: 'waf-shield',
          name: 'Firewall Anti-Hacker (SQLi, XSS, Path Traversal, RCE)',
          status: 'ACTIVE',
          description: 'Inspección multicapa de URLs, parámetros, codificación doble y rutas del sistema.',
        },
        {
          id: 'anti-ai-firewall',
          name: 'Firewall Anti-IA & Neutralizador de Prompt-Injection',
          status: 'ACTIVE',
          description: 'Bloquea jailbreaks HTTP y purga directivas ocultas en feeds RSS externos.',
        },
        {
          id: 'ssrf-dns-guard',
          name: 'Escudo Anti-SSRF + Anti-DNS Rebinding',
          status: 'ACTIVE',
          description: 'Valida resolución DNS en tiempo real contra IPs privadas, loopback y cloud metadata.',
        },
        {
          id: 'ddos-ratelimit',
          name: 'Mitigación DDoS Token-Bucket + Control SSE',
          status: 'ACTIVE',
          description: '180 req/min general · 6 escaneos/min · máx. 8 conexiones SSE por IP.',
        },
        {
          id: 'honeypot-grid',
          name: 'Red de Trampas Honeypot Activas',
          status: 'ACTIVE',
          description: 'Detecta, retarda (tarpit) y registra escáneres automatizados (.env, wp-admin, .git).',
        },
        {
          id: 'csp-headers',
          name: 'Cabeceras Zero-Trust CSP, HSTS, COOP & Frame-Deny',
          status: 'ACTIVE',
          description: "Política estricta script-src 'self' sin dependencias externas en runtime.",
        },
      ],
      recentEvents: securityEvents.slice(0, 25),
      timestamp: new Date().toISOString(),
    };
  }

  return {
    middleware,
    signArticle,
    verifyArticle,
    sanitizeExternalText,
    validateExternalUrl,
    validateSafeFetchUrl,
    checkSseSlot,
    recordSecurityEvent,
    getSecurityTelemetry,
    publicKeyPem,
    publicKeyFingerprint,
  };
}
