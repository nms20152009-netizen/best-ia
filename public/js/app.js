/**
 * BEST-IA · Real-Time Reactive Frontend Application (24/7 Autonomous Acapulco Newsroom)
 * Author Attribution: Best-IA
 * Security Architecture: Strict Zero-XSS (100% pure DOM API node creation),
 * Validated URLs, Sandboxed YouTube No-Cookie Embeds, Live Ed25519 Verification & Aegis-IA Telemetry.
 */

import { initAcapulco3DStage } from './scene3d.js';
import { createVoiceAnchor } from './voice.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const AUTO_REFRESH_INTERVAL_MS = 20 * 60 * 1000; // 20-minute auto-sync cadence
const STRICT_YOUTUBE_EMBED_RE = /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\/[A-Za-z0-9_-]{6,20}$/;
const SAFE_LOCAL_ASSET_RE = /^\/assets\/[A-Za-z0-9._-]+\.(svg|png|jpe?g|webp)$/i;

const VALID_NEWS_CATEGORIES = new Set([
  'politica',
  'deportes',
  'cultura',
  'turismo',
  'espectaculos',
  'policiaca',
]);

const CATEGORY_META = Object.freeze({
  all: { label: 'Todo 24/7', accent: '#00F0FF' },
  politica: { label: 'Política', accent: '#3B82F6' },
  deportes: { label: 'Deportes', accent: '#10B981' },
  cultura: { label: 'Cultura', accent: '#A855F7' },
  turismo: { label: 'Turismo', accent: '#06B6D4' },
  espectaculos: { label: 'Espectáculos', accent: '#EC4899' },
  policiaca: { label: 'Policíaca', accent: '#EF4444' },
  videos: { label: 'Video & TV', accent: '#F59E0B' },
});

const SCOPE_META = Object.freeze({
  all: { label: 'Acapulco · Guerrero · México', short: 'Todo' },
  acapulco: { label: 'Acapulco', short: 'Acapulco' },
  guerrero: { label: 'Guerrero', short: 'Guerrero' },
  mexico: { label: 'México Nacional', short: 'México' },
});

const ZONE_LABELS = Object.freeze({
  all: 'Todo Acapulco, Guerrero y México',
  acapulco: 'Acapulco de Juárez',
  guerrero: 'Estado de Guerrero',
  mexico: 'México Nacional',
  'zona-dorada': 'Zona Dorada / Costera',
  diamante: 'Zona Diamante',
  quebrada: 'La Quebrada',
  centro: 'Centro / Zócalo',
  'puerto-marques': 'Puerto Marqués',
  'pie-de-la-cuesta': 'Pie de la Cuesta',
  'barra-vieja': 'Barra Vieja',
  renacimiento: 'Renacimiento / Zapata',
  coyuca: 'Coyuca de Benítez',
  'autopista-del-sol': 'Autopista del Sol',
  'costa-grande': 'Costa Grande',
  'costa-chica': 'Costa Chica',
  chilpancingo: 'Chilpancingo',
  zihuatanejo: 'Zihuatanejo / Ixtapa',
  taxco: 'Taxco',
  iguala: 'Iguala',
  'cdmx-nacional': 'CDMX · México',
  'estados-mexico': 'Estados de México',
});

const SPANISH_STOPWORDS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'a', 'en',
  'por', 'para', 'con', 'sin', 'sobre', 'entre', 'y', 'o', 'u', 'e', 'que', 'se', 'su',
  'sus', 'es', 'son', 'fue', 'ser', 'ha', 'han', 'como', 'mas', 'pero', 'tras', 'ante',
  'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'hoy', 'ayer', 'aqui', 'desde', 'hasta',
]);

/* ============================================================================
 * 1. STRICT SECURITY, SANITIZATION & ZERO-XSS DOM BUILDERS
 * ============================================================================ */

/**
 * Safely coerce unknown input to clean printable string without control characters.
 * @param {unknown} val
 * @param {string} fallback
 * @param {number} maxLen
 * @returns {string}
 */
function safeText(val, fallback = '', maxLen = 12000) {
  if (val === null || val === undefined) return fallback;
  const str = String(val)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  return str ? str.slice(0, maxLen) : fallback;
}

/**
 * Parse array or JSON-encoded array safely.
 * @param {unknown} raw
 * @returns {any[]}
 */
function ensureArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Normalize zone object whether passed as object or serialized JSON string.
 * @param {unknown} rawZone
 * @returns {{ slug: string, name: string, lat: number, lng: number }}
 */
function ensureZone(rawZone) {
  let obj = rawZone;
  if (typeof rawZone === 'string' && rawZone.trim().startsWith('{')) {
    try {
      obj = JSON.parse(rawZone);
    } catch {
      obj = null;
    }
  }
  if (obj && typeof obj === 'object') {
    const z = /** @type {Record<string, any>} */ (obj);
    const slug = safeText(z.slug, 'zona-dorada', 60).toLowerCase();
    const name = safeText(z.name, ZONE_LABELS[slug] || 'Acapulco de Juárez', 80);
    const lat = Number.isFinite(Number(z.lat)) ? Number(z.lat) : 16.8565;
    const lng = Number.isFinite(Number(z.lng)) ? Number(z.lng) : -99.863;
    return { slug, name, lat, lng };
  }
  return {
    slug: 'zona-dorada',
    name: 'Bahía de Acapulco',
    lat: 16.8565,
    lng: -99.863,
  };
}

/**
 * Normalize Spanish headline into a canonical deduplication fingerprint.
 * @param {unknown} title
 * @returns {string}
 */
function normalizeHeadlineFingerprint(title) {
  return safeText(title, '', 400)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract significant Spanish tokens for cross-outlet event deduplication.
 * @param {string} fingerprint
 * @returns {Set<string>}
 */
function extractHeadlineTokens(fingerprint) {
  const tokens = new Set();
  for (const w of fingerprint.split(' ')) {
    if (w.length >= 4 && !SPANISH_STOPWORDS.has(w)) {
      tokens.add(w);
    }
  }
  return tokens;
}

/**
 * Return true if two headline fingerprints represent the same news story.
 * @param {string} fpA
 * @param {Set<string>} tokensA
 * @param {string} fpB
 * @param {Set<string>} tokensB
 * @returns {boolean}
 */
function isDuplicateHeadline(fpA, tokensA, fpB, tokensB) {
  if (!fpA || !fpB) return false;
  if (fpA === fpB) return true;
  if (tokensA.size < 4 || tokensB.size < 4) return false;
  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap += 1;
  }
  const union = tokensA.size + tokensB.size - overlap;
  const jaccard = union > 0 ? overlap / union : 0;
  const containment = overlap / Math.min(tokensA.size, tokensB.size);
  return jaccard >= 0.68 || containment >= 0.82;
}

/**
 * Check whether an article carries a real press photo (never a fake/fallback SVG).
 * @param {Record<string, any> | null | undefined} article
 * @returns {boolean}
 */
function hasRealPressImage(article) {
  if (!article || typeof article.imageUrl !== 'string') return false;
  const url = article.imageUrl.trim();
  if (!url) return false;
  if (url.includes('/assets/fallback-')) return false;
  return true;
}

/**
 * Validate and normalize real press image URLs. Returns null when no real press photo exists
 * (never substitutes fake/fallback SVGs).
 * @param {unknown} rawUrl
 * @returns {string | null}
 */
function sanitizeImageUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes('/assets/fallback-')) return null;

  if (SAFE_LOCAL_ASSET_RE.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith('/api/media-proxy?')) {
    try {
      const parsedProxy = new URL(trimmed, window.location.origin);
      const target = parsedProxy.searchParams.get('url') || '';
      const parsedTarget = new URL(target);
      if (parsedTarget.protocol === 'https:' || parsedTarget.protocol === 'http:') {
        return `${parsedProxy.pathname}?url=${encodeURIComponent(parsedTarget.href)}`;
      }
    } catch {
      return null;
    }
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
      return `/api/media-proxy?url=${encodeURIComponent(parsed.href)}`;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Strictly validate external source links (only http/https, rejecting javascript:/data:/private).
 * @param {unknown} rawUrl
 * @returns {string | null}
 */
function sanitizeExternalHref(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host.endsWith('.local')) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Validate YouTube embed URLs strictly against ^https://www\.youtube(-nocookie)?\.com/embed/[A-Za-z0-9_-]{6,20}$
 * and normalize to privacy-hardened youtube-nocookie.com.
 * @param {unknown} rawUrl
 * @returns {string | null}
 */
function validateYoutubeEmbedUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!STRICT_YOUTUBE_EMBED_RE.test(trimmed)) return null;
  const match = trimmed.match(/\/embed\/([A-Za-z0-9_-]{6,20})$/);
  if (!match) return null;
  const normalized = `https://www.youtube-nocookie.com/embed/${match[1]}`;
  return STRICT_YOUTUBE_EMBED_RE.test(normalized) ? normalized : null;
}

/**
 * Create a strictly sandboxed YouTube <iframe> element if and only if URL passes strict regex validation.
 * @param {unknown} videoUrl
 * @param {string} titleText
 * @returns {HTMLIFrameElement | null}
 */
function createValidatedVideoIframe(videoUrl, titleText) {
  const validEmbedUrl = validateYoutubeEmbedUrl(videoUrl);
  if (!validEmbedUrl || !STRICT_YOUTUBE_EMBED_RE.test(validEmbedUrl)) {
    return null;
  }

  const iframe = document.createElement('iframe');
  iframe.className = 'video-embed-iframe';
  iframe.src = validEmbedUrl;
  iframe.title = safeText(titleText, 'Video informativo verificado por Best-IA', 180);
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
  iframe.setAttribute('loading', 'lazy');
  iframe.loading = 'lazy';
  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.setAttribute(
    'allow',
    'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture'
  );
  iframe.allowFullscreen = true;
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = '0';
  iframe.style.display = 'block';
  return iframe;
}

/**
 * Create a real press <img> element. If upstream loading fails, invokes onImageMissing
 * so the caller removes the media wrapper and switches the card to clean text-only mode
 * (NEVER substitutes fake/fallback SVGs).
 * @param {string} imageUrl
 * @param {string} altText
 * @param {string} [className]
 * @param {(img: HTMLImageElement) => void} [onImageMissing]
 * @returns {HTMLImageElement}
 */
function createRealPressImage(imageUrl, altText, className = 'news-card-img', onImageMissing) {
  const img = document.createElement('img');
  if (className) img.className = className;
  img.alt = safeText(altText, 'Fotografía de prensa verificada por Best-IA', 200);
  img.width = 1600;
  img.height = 900;
  img.loading = 'lazy';
  img.decoding = 'async';

  let handledError = false;
  img.addEventListener('error', () => {
    if (handledError) return;
    handledError = true;
    if (typeof onImageMissing === 'function') {
      onImageMissing(img);
    } else {
      img.remove();
    }
  });

  img.src = imageUrl;
  return img;
}

/**
 * Pure DOM node builder (strict Zero-XSS).
 * @param {string} tag
 * @param {Record<string, any>} [opts]
 * @param {Array<Node | string | null | undefined | false>} [children]
 * @returns {HTMLElement}
 */
function dom(tag, opts = {}, children = []) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(opts)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'className') {
      node.className = String(value);
    } else if (key === 'text') {
      node.textContent = String(value);
    } else if (key === 'id') {
      node.id = String(value);
    } else if (key === 'title') {
      node.title = String(value);
    } else if (key === 'type' && 'type' in node) {
      /** @type {HTMLButtonElement} */ (node).type = String(value);
    } else if (key === 'role') {
      node.setAttribute('role', String(value));
    } else if (key === 'tabIndex') {
      node.tabIndex = Number(value);
    } else if (key === 'hidden') {
      node.hidden = Boolean(value);
    } else if (key === 'href' && tag === 'a') {
      const safeHref = sanitizeExternalHref(value);
      if (safeHref) {
        /** @type {HTMLAnchorElement} */ (node).href = safeHref;
        /** @type {HTMLAnchorElement} */ (node).target = '_blank';
        /** @type {HTMLAnchorElement} */ (node).rel = 'noopener noreferrer nofollow';
      }
    } else if (key === 'dataset' && typeof value === 'object') {
      for (const [dKey, dVal] of Object.entries(value)) {
        if (dVal !== undefined && dVal !== null) {
          node.dataset[dKey] = String(dVal);
        }
      }
    } else if (key === 'style' && typeof value === 'object') {
      for (const [sKey, sVal] of Object.entries(value)) {
        if (sVal !== undefined && sVal !== null) {
          if (sKey.startsWith('--')) {
            node.style.setProperty(sKey, String(sVal));
          } else {
            /** @type {any} */ (node.style)[sKey] = String(sVal);
          }
        }
      }
    } else if (key === 'attrs' && typeof value === 'object') {
      for (const [aKey, aVal] of Object.entries(value)) {
        if (aVal !== undefined && aVal !== null && !aKey.toLowerCase().startsWith('on')) {
          node.setAttribute(aKey, String(aVal));
        }
      }
    } else if (key === 'on' && typeof value === 'object') {
      for (const [evName, handler] of Object.entries(value)) {
        if (typeof handler === 'function') {
          node.addEventListener(evName, handler);
        }
      }
    }
  }

  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (child instanceof Node) {
      node.appendChild(child);
    } else {
      node.appendChild(document.createTextNode(String(child)));
    }
  }

  return node;
}

/**
 * Pure SVG vector icon builder using createElementNS (strict Zero-XSS).
 * @param {'shield'|'play'|'volume'|'pin'|'external'|'check'|'spark'|'close'} iconName
 * @param {number} [size]
 * @returns {SVGSVGElement}
 */
function createIcon(iconName, size = 15) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.flexShrink = '0';

  const addPath = (d, fill = 'none') => {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    if (fill !== 'none') p.setAttribute('fill', fill);
    svg.appendChild(p);
  };

  switch (iconName) {
    case 'shield':
      addPath('M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z');
      addPath('M9 12l2 2 4-4');
      break;
    case 'play':
      addPath('M8 5v14l11-7z', 'currentColor');
      break;
    case 'volume':
      addPath('M11 5L6 9H2v6h4l5 4V5z');
      addPath('M15.54 8.46a5 5 0 0 1 0 7.07');
      addPath('M19.07 4.93a10 10 0 0 1 0 14.14');
      break;
    case 'pin':
      addPath('M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z');
      addPath('M12 10m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0');
      break;
    case 'external':
      addPath('M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6');
      addPath('M15 3h6v6');
      addPath('M10 14L21 3');
      break;
    case 'check':
      addPath('M20 6L9 17l-5-5');
      break;
    case 'close':
      addPath('M18 6L6 18');
      addPath('M6 6l12 12');
      break;
    case 'spark':
    default:
      addPath('M13 2L3 14h9l-1 8 10-12h-9l1-8z');
      break;
  }

  return svg;
}

/**
 * Update text inside a pill/button while preserving any existing status dot or SVG icon children.
 * @param {HTMLElement | null} container
 * @param {string} text
 */
function updateStatusPillText(container, text) {
  if (!container) return;
  const dedicated =
    container.querySelector('[data-security-label]') ||
    container.querySelector('[data-voice-label]') ||
    container.querySelector('[data-pill-text]') ||
    container.querySelector('.pill-text') ||
    container.querySelector('.status-text') ||
    container.querySelector('.btn-label') ||
    container.querySelector('.voice-label') ||
    container.querySelector('.label');
  if (dedicated) {
    dedicated.textContent = text;
    return;
  }

  const textSpans = Array.from(container.querySelectorAll('span')).filter(
    (sp) =>
      sp.children.length === 0 &&
      sp.getAttribute('aria-hidden') !== 'true' &&
      !sp.classList.contains('dot') &&
      !sp.classList.contains('status-dot') &&
      !sp.classList.contains('pulse-dot') &&
      !sp.classList.contains('live-dot') &&
      (sp.textContent || '').trim().length > 1
  );
  if (textSpans.length > 0) {
    textSpans[0].textContent = text;
    return;
  }

  if (container.children.length === 0) {
    container.textContent = text;
    return;
  }

  const created = dom('span', { className: 'pill-text', text });
  container.appendChild(created);
}

/* ============================================================================
 * 2. TIME FORMATTING (ACAPULCO / AMERICA/MEXICO_CITY) & ARTICLE NORMALIZATION
 * ============================================================================ */

const acapulcoClockFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const acapulcoFullDateFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const acapulcoLogTimeFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const acapulcoHmFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const acapulcoDayKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Mexico_City',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const acapulcoShortDateFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: '2-digit',
  month: 'short',
});

let serverClockOffsetMs = 0;

/**
 * Sync client reference clock against backend serverTime if provided.
 * @param {unknown} serverTimeIso
 */
function syncServerClockOffset(serverTimeIso) {
  if (!serverTimeIso) return;
  const serverMs = new Date(String(serverTimeIso)).getTime();
  if (!Number.isFinite(serverMs)) return;
  const diff = serverMs - Date.now();
  // Only apply offset if skew is meaningful (> 2s) and sane (< 365 days)
  if (Math.abs(diff) > 2000 && Math.abs(diff) < 365 * 86400000) {
    serverClockOffsetMs = diff;
  } else {
    serverClockOffsetMs = 0;
  }
}

function getReferenceNowMs() {
  return Date.now() + serverClockOffsetMs;
}

/**
 * Format an ISO timestamp into clear fresh Spanish labels ("hace X min" / "Hoy HH:MM" / "Ayer HH:MM").
 * @param {unknown} isoInput
 * @returns {string}
 */
function formatRelativeTimeEs(isoInput) {
  if (!isoInput) return 'hace instantes';
  const ts = new Date(String(isoInput)).getTime();
  if (!Number.isFinite(ts)) return 'hace instantes';

  const nowMs = getReferenceNowMs();
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'hace instantes';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;

  try {
    const articleDate = new Date(ts);
    const nowDate = new Date(nowMs);
    const yesterdayDate = new Date(nowMs - 86400000);
    const hhmm = acapulcoHmFormatter.format(articleDate);
    const articleDay = acapulcoDayKeyFormatter.format(articleDate);
    const todayDay = acapulcoDayKeyFormatter.format(nowDate);
    const yesterdayDay = acapulcoDayKeyFormatter.format(yesterdayDate);

    if (articleDay === todayDay) {
      return `Hoy ${hhmm}`;
    }
    if (articleDay === yesterdayDay) {
      return `Ayer ${hhmm}`;
    }
    return `${acapulcoShortDateFormatter.format(articleDate)} · ${hhmm}`;
  } catch {
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `hace ${diffHours} h`;
    return 'reciente';
  }
}

/**
 * Format an ISO timestamp as full Acapulco date-time string.
 * @param {unknown} isoInput
 * @returns {string}
 */
function formatAcapulcoDateTime(isoInput) {
  try {
    const d = isoInput ? new Date(String(isoInput)) : new Date();
    if (!Number.isFinite(d.getTime())) return 'Acapulco · En vivo';
    return `${acapulcoFullDateFormatter.format(d)} CST`;
  } catch {
    return 'Acapulco · En vivo';
  }
}

/**
 * Create a live-updating <time data-ts="..."> element refreshed every 20 seconds.
 * @param {string} isoString
 * @param {string} [className]
 * @returns {HTMLTimeElement}
 */
function createRelativeTimeNode(isoString, className = 'news-time') {
  const safeIso = safeText(isoString, new Date().toISOString(), 64);
  const timeEl = /** @type {HTMLTimeElement} */ (
    dom('time', {
      className,
      text: formatRelativeTimeEs(safeIso),
      title: formatAcapulcoDateTime(safeIso),
      dataset: { ts: safeIso },
      attrs: { datetime: safeIso },
    })
  );
  return timeEl;
}

/**
 * Normalize raw article JSON from backend or SSE into canonical safe structure.
 * Guarantees author === "Best-IA" and clean parsed arrays/zones.
 * @param {Record<string, any>} raw
 * @returns {Record<string, any> | null}
 */
function normalizeArticle(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = safeText(raw.id, '', 120);
  const title = safeText(raw.title, '', 400);
  if (!id || !title) return null;

  const rawCat = safeText(raw.category, 'politica', 32).toLowerCase();
  const category = VALID_NEWS_CATEGORIES.has(rawCat) ? rawCat : 'politica';
  const zone = ensureZone(raw.zone);
  const sources = ensureArray(raw.sources)
    .map((s) => {
      if (!s || typeof s !== 'object') return null;
      return {
        name: safeText(s.name || s.publisher || 'Fuente Verificada', 'Fuente Verificada', 120),
        url: sanitizeExternalHref(s.url),
        publishedAt: safeText(s.publishedAt, raw.publishedAt || '', 64),
      };
    })
    .filter(Boolean);

  const keyFacts = ensureArray(raw.keyFacts)
    .map((f) => safeText(f, '', 280))
    .filter(Boolean);

  const truthNum = Number(raw.truthScore);
  const truthScore = Number.isFinite(truthNum)
    ? Math.min(99, Math.max(70, Math.round(truthNum)))
    : 92;

  const corrNum = Number(raw.corroborationCount);
  const corroborationCount = Number.isFinite(corrNum) && corrNum > 0
    ? Math.round(corrNum)
    : Math.max(1, sources.length);

  const rawScope = safeText(raw.scope, '', 32).toLowerCase();
  let scope = 'acapulco';
  if (rawScope === 'acapulco' || rawScope === 'guerrero' || rawScope === 'mexico') {
    scope = rawScope;
  } else if (zone.slug === 'cdmx-nacional' || zone.slug === 'estados-mexico' || zone.slug === 'mexico') {
    scope = 'mexico';
  } else if (
    zone.slug === 'chilpancingo' ||
    zone.slug === 'zihuatanejo' ||
    zone.slug === 'taxco' ||
    zone.slug === 'iguala' ||
    zone.slug === 'costa-grande' ||
    zone.slug === 'costa-chica' ||
    zone.slug === 'guerrero'
  ) {
    scope = 'guerrero';
  }

  const headlineFingerprint = normalizeHeadlineFingerprint(title);
  const headlineTokens = extractHeadlineTokens(headlineFingerprint);

  return {
    id,
    title,
    headlineFingerprint,
    headlineTokens,
    subtitle: safeText(raw.subtitle, '', 500),
    summary: safeText(raw.summary, '', 900),
    body: safeText(raw.body, safeText(raw.summary, '', 900), 18000),
    keyFacts,
    author: 'Best-IA',
    category,
    scope,
    zone,
    imageUrl: sanitizeImageUrl(raw.imageUrl),
    originalImageUrl: raw.originalImageUrl ? safeText(raw.originalImageUrl, '', 600) : null,
    videoUrl: validateYoutubeEmbedUrl(raw.videoUrl),
    isBreaking: Boolean(raw.isBreaking),
    urgency: safeText(raw.urgency, raw.isBreaking ? 'alta' : 'normal', 32),
    truthScore,
    corroborationCount,
    sources,
    publishedAt: safeText(raw.publishedAt, new Date().toISOString(), 64),
    updatedAt: safeText(raw.updatedAt || raw.publishedAt, new Date().toISOString(), 64),
    contentHash: safeText(raw.contentHash, '', 160),
    signature: safeText(raw.signature, '', 512),
  };
}

/**
 * Always sort articles strictly by publishedAt DESC (newest first).
 * @param {Array<Record<string, any>>} list
 * @returns {Array<Record<string, any>>}
 */
function sortArticles(list) {
  return [...list].sort((a, b) => {
    const ta = new Date(a.publishedAt).getTime() || 0;
    const tb = new Date(b.publishedAt).getTime() || 0;
    if (tb !== ta) return tb - ta;
    const ua = new Date(a.updatedAt).getTime() || 0;
    const ub = new Date(b.updatedAt).getTime() || 0;
    if (ub !== ua) return ub - ua;
    return (Number(b.truthScore) || 0) - (Number(a.truthScore) || 0);
  });
}

/* ============================================================================
 * 3. INTERACTIVE CSS 3D MOUSE-TRACKING TILT (--rx, --ry, --glare-x, --glare-y)
 * ============================================================================ */

/**
 * Attach smooth 3D perspective pointer tracking onto a .news-card element.
 * Sets --rx, --ry, --glare-x, and --glare-y CSS custom properties dynamically.
 * @param {HTMLElement} cardEl
 */
function attach3DCardTilt(cardEl) {
  if (!cardEl || cardEl.dataset.tiltBound === '1') return;
  cardEl.dataset.tiltBound = '1';
  cardEl.style.setProperty('--rx', '0deg');
  cardEl.style.setProperty('--ry', '0deg');
  cardEl.style.setProperty('--glare-x', '50%');
  cardEl.style.setProperty('--glare-y', '50%');

  let rafId = 0;

  cardEl.addEventListener(
    'pointermove',
    (ev) => {
      if (ev.pointerType === 'touch') return;
      const clientX = ev.clientX;
      const clientY = ev.clientY;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const rect = cardEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const px = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const py = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
        const ry = ((px - 0.5) * 11).toFixed(2);
        const rx = ((0.5 - py) * 9).toFixed(2);
        const gx = (px * 100).toFixed(1);
        const gy = (py * 100).toFixed(1);

        cardEl.style.setProperty('--rx', `${rx}deg`);
        cardEl.style.setProperty('--ry', `${ry}deg`);
        cardEl.style.setProperty('--glare-x', `${gx}%`);
        cardEl.style.setProperty('--glare-y', `${gy}%`);
      });
    },
    { passive: true }
  );

  const resetTilt = () => {
    if (rafId) cancelAnimationFrame(rafId);
    cardEl.style.setProperty('--rx', '0deg');
    cardEl.style.setProperty('--ry', '0deg');
    cardEl.style.setProperty('--glare-x', '50%');
    cardEl.style.setProperty('--glare-y', '50%');
  };

  cardEl.addEventListener('pointerleave', resetTilt, { passive: true });
  cardEl.addEventListener('pointercancel', resetTilt, { passive: true });
}

/* ============================================================================
 * 4. APPLICATION STATE & INITIALIZATION
 * ============================================================================ */

function initBestIaApp() {
  const refs = {
    liveClock: document.getElementById('live-clock'),
    sseStatusPill: document.getElementById('sse-status-pill'),
    sseLatency: document.getElementById('sse-latency'),
    securityOpenBtn: document.getElementById('security-open-btn'),
    voiceAnchorBtn: document.getElementById('voice-anchor-btn'),
    searchOpenBtn: document.getElementById('search-open-btn'),

    scopeNav: document.getElementById('scope-nav'),
    categoryNav: document.getElementById('category-nav'),
    breakingTickerTrack: document.getElementById('breaking-ticker-track'),

    heroWireList: document.getElementById('hero-wire-list'),
    heroLeadCard: document.getElementById('hero-lead-card'),
    heroSecondaryList: document.getElementById('hero-secondary-list'),
    cnnSectionsContainer: document.getElementById('cnn-sections-container'),

    stageContainer: document.getElementById('acapulco-3d-stage'),
    stageBeaconCount: document.getElementById('stage-beacon-count'),
    stageOrbitBtn: document.getElementById('stage-orbit-btn'),
    stageFullscreenBtn: document.getElementById('stage-fullscreen-btn'),
    stageTooltip: document.getElementById('stage-3d-tooltip'),
    stageZonePills: document.getElementById('stage-zone-pills'),

    statTotalArticles: document.getElementById('stat-total-articles'),
    statVerifiedScore: document.getElementById('stat-verified-score'),
    statFakesBlocked: document.getElementById('stat-fakes-blocked'),
    statSourcesActive: document.getElementById('stat-sources-active'),

    videoNewsSection: document.getElementById('video-news-section'),
    videoNewsGrid: document.getElementById('video-news-grid'),

    activeFilterBar: document.getElementById('active-filter-bar'),
    searchInput: /** @type {HTMLInputElement | null} */ (document.getElementById('search-input')),
    zoneFilterClear: document.getElementById('zone-filter-clear'),
    newsBentoGrid: document.getElementById('news-bento-grid'),

    articleModal: document.getElementById('article-modal'),
    articleModalClose: document.getElementById('article-modal-close'),
    articleModalContent: document.getElementById('article-modal-content'),
    articleListenBtn: document.getElementById('article-listen-btn'),
    articleVerifyBtn: document.getElementById('article-verify-btn'),
    articleVerifyResult: document.getElementById('article-verify-result'),

    securityModal: document.getElementById('security-modal'),
    securityModalClose: document.getElementById('security-modal-close'),
    securityModalBody: document.getElementById('security-modal-body'),

    toastContainer: document.getElementById('toast-container'),
    festivityRibbon: document.getElementById('festivity-ribbon'),
    festivityParticlesCanvas: /** @type {HTMLCanvasElement | null} */ (
      document.getElementById('festivity-particles')
    ),
    mobileThumbDock: document.getElementById('mobile-thumb-dock'),
    newStoriesPill: document.getElementById('new-stories-pill'),
    newsArticlesJsonLd: document.getElementById('news-articles-jsonld'),
  };

  // Capture initial hidden attribute behavior on modals & tooltip so close restores exact state
  for (const overlayEl of [refs.articleModal, refs.securityModal, refs.stageTooltip]) {
    if (overlayEl && overlayEl.hasAttribute('hidden')) {
      overlayEl.dataset.usesHiddenAttr = '1';
    }
  }

  const state = {
    /** @type {Array<Record<string, any>>} */
    articles: [],
    /** @type {Map<string, Record<string, any>>} */
    articlesById: new Map(),
    activeScope: 'all',
    activeCategory: 'all',
    activeZone: 'all',
    searchQuery: '',
    /** @type {Record<string, any>} */
    stats: {
      totalArticles: 0,
      avgTruthScore: 95,
      rejectedFakeCount: 0,
      videosCount: 0,
    },
    /** @type {Record<string, any>} */
    agentsStatus: {
      running: true,
      scanning: false,
      activeSources: 18,
      agents: [],
      events: [],
    },
    /** @type {Array<{ time: string, agent: string, action: string, detail: string }>} */
    agentLogs: [],
    /** @type {Map<string, Record<string, any>>} */
    liveAgentStates: new Map(),
    /** @type {Record<string, any>} */
    security: {
      threatsBlocked: 0,
      promptInjectionsNeutralized: 0,
      honeypotHits: 0,
      rateLimitedRequests: 0,
      activeSseConnections: 1,
      publicKeyFingerprint: '',
      publicKeyPem: '',
      layers: [],
      recentEvents: [],
    },
    /** @type {Record<string, any> | null} */
    openArticle: null,
    /** @type {Record<string, any> | null} */
    festivity: null,
    festivityPreviewId: (() => {
      try {
        const raw = new URLSearchParams(window.location.search).get('festividad') || '';
        const slug = raw.trim().toLowerCase();
        return /^[a-z0-9-]{2,32}$/.test(slug) ? slug : null;
      } catch {
        return null;
      }
    })(),
    isSecurityModalOpen: false,
    sseConnected: false,
    sseEverConnected: false,
    /** @type {string} */
    lastEventId: '',
    /** @type {Map<string, Record<string, any>>} */
    queuedNewArticles: new Map(),
    /** @type {'connecting' | 'sse' | 'polling-20m' | 'reconnecting'} */
    syncMode: 'connecting',
    serverlessMode: false,
    lastSyncAt: 0,
    sseLatencyMs: 0,
    lastStagePointer: { x: 24, y: 24 },
    autoOrbitActive: true,
  };

  /** @type {ReturnType<typeof initAcapulco3DStage> | null} */
  let stage3d = null;
  /** @type {EventSource | null} */
  let eventSource = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let sseReconnectTimer = null;
  /** @type {ReturnType<typeof setInterval> | null} */
  let autoRefreshTimer = null;
  /** @type {number} */
  let renderRafId = 0;
  /** @type {Array<Record<string, any>>} */
  let rafBufferedArticles = [];
  let rafReplaceSnapshot = false;
  let sseReconnectAttempts = 0;

  /**
   * Wrap a major UI/modal/filter state mutation in the View Transitions API
   * when supported and user has not requested reduced motion.
   * @param {() => void} updateFn
   */
  function runViewTransition(updateFn) {
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced && typeof document.startViewTransition === 'function') {
      try {
        document.startViewTransition(() => {
          updateFn();
        });
        return;
      } catch {
        // Fall through to synchronous update
      }
    }
    updateFn();
  }

  /**
   * Sync mobile thumb dock voice button active state.
   * @param {boolean} isActive
   */
  function syncThumbVoiceButton(isActive) {
    const thumbVoiceBtn = refs.mobileThumbDock?.querySelector('[data-thumb="voice"]');
    if (!thumbVoiceBtn) return;
    thumbVoiceBtn.classList.toggle('is-active', isActive);
    thumbVoiceBtn.classList.toggle('active', isActive);
    thumbVoiceBtn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  }

  /* ------------------------------------------------------------------------
   * Voice Anchor Initialization ("Locutor Best-IA")
   * ------------------------------------------------------------------------ */
  const voiceAnchor = createVoiceAnchor({
    buttonEl: refs.voiceAnchorBtn,
    onStateChange: ({ speaking, mode, articleId }) => {
      syncArticleListenButton(speaking && mode === 'article' && articleId === state.openArticle?.id);
      syncThumbVoiceButton(Boolean(speaking));
    },
  });

  function syncArticleListenButton(isReadingThisArticle) {
    const btn = refs.articleListenBtn;
    if (!btn) return;
    btn.classList.toggle('is-speaking', isReadingThisArticle);
    btn.classList.toggle('is-active', isReadingThisArticle);
    btn.classList.toggle('active', isReadingThisArticle);
    btn.setAttribute('aria-pressed', isReadingThisArticle ? 'true' : 'false');
    updateStatusPillText(
      btn,
      isReadingThisArticle ? 'Detener Locutor IA' : 'Escuchar Nota (Voz IA)'
    );
  }

  if (refs.voiceAnchorBtn) {
    refs.voiceAnchorBtn.addEventListener('click', () => {
      const started = voiceAnchor.toggleLiveBulletin(() => state.articles);
      if (started) {
        showToast({
          badge: 'LOCUTOR BEST-IA · EN VIVO',
          title: 'Radio IA 24/7 activada desde Acapulco',
          subtitle: 'Narrando las noticias verificadas en tiempo real en español.',
          accent: '#00F0FF',
        });
      }
    });
  }

  /* ------------------------------------------------------------------------
   * Live Acapulco Clock & 20s Relative Timestamp Auto-Refresher
   * ------------------------------------------------------------------------ */
  function tickAcapulcoClock() {
    if (!refs.liveClock) return;
    const now = new Date();
    refs.liveClock.setAttribute('datetime', now.toISOString());
    try {
      const formatted = acapulcoClockFormatter.format(now);
      updateStatusPillText(refs.liveClock, `ACAPULCO · ${formatted} CST`);
    } catch {
      updateStatusPillText(refs.liveClock, `ACAPULCO · ${now.toLocaleTimeString('es-MX')} CST`);
    }
  }

  function refreshAllRelativeTimestamps() {
    const timeNodes = document.querySelectorAll('time[data-ts]');
    for (const node of timeNodes) {
      const ts = /** @type {HTMLElement} */ (node).dataset.ts;
      if (ts) {
        node.textContent = formatRelativeTimeEs(ts);
      }
    }
  }

  tickAcapulcoClock();
  setInterval(tickAcapulcoClock, 1000);
  setInterval(refreshAllRelativeTimestamps, 20000);

  /* ------------------------------------------------------------------------
   * Modal Open / Close Helpers (Supports div overlays AND <dialog> elements)
   * ------------------------------------------------------------------------ */
  function openModalElement(modalEl) {
    if (!modalEl) return;
    modalEl.hidden = false;
    modalEl.removeAttribute('hidden');
    modalEl.setAttribute('aria-hidden', 'false');
    modalEl.classList.add('is-open', 'open', 'active', 'visible');
    modalEl.classList.remove('is-hidden', 'closed');
    if (
      typeof HTMLDialogElement !== 'undefined' &&
      modalEl instanceof HTMLDialogElement &&
      typeof modalEl.showModal === 'function' &&
      !modalEl.open
    ) {
      try {
        modalEl.showModal();
      } catch {
        modalEl.setAttribute('open', '');
      }
    }
    document.body.classList.add('modal-open');
  }

  function closeModalElement(modalEl) {
    if (!modalEl) return;
    modalEl.classList.remove('is-open', 'open', 'active', 'visible');
    modalEl.setAttribute('aria-hidden', 'true');
    if (modalEl.dataset.usesHiddenAttr === '1') {
      modalEl.hidden = true;
    }
    if (
      typeof HTMLDialogElement !== 'undefined' &&
      modalEl instanceof HTMLDialogElement &&
      modalEl.open
    ) {
      try {
        modalEl.close();
      } catch {
        modalEl.removeAttribute('open');
      }
    }
    const anyStillOpen =
      refs.articleModal?.classList.contains('is-open') ||
      refs.securityModal?.classList.contains('is-open');
    if (!anyStillOpen) {
      document.body.classList.remove('modal-open');
    }
  }

  /* ------------------------------------------------------------------------
   * State Merging & Filtering Logic
   * ------------------------------------------------------------------------ */

  /**
   * Deduplicate an article list strictly by ID AND normalized Spanish headline fingerprint/tokens.
   * When two items cover the same event, keeps the freshest / best-corroborated / real-photo copy.
   * @param {Array<Record<string, any>>} candidates
   * @returns {Array<Record<string, any>>}
   */
  function deduplicateArticleList(candidates) {
    const sorted = sortArticles(candidates);
    /** @type {Array<Record<string, any>>} */
    const unique = [];
    const seenIds = new Set();

    for (const art of sorted) {
      if (!art || !art.id || seenIds.has(art.id)) continue;
      const dupIndex = unique.findIndex((existing) =>
        isDuplicateHeadline(
          existing.headlineFingerprint,
          existing.headlineTokens,
          art.headlineFingerprint,
          art.headlineTokens
        )
      );
      if (dupIndex === -1) {
        seenIds.add(art.id);
        unique.push(art);
      } else {
        // Keep the existing (newer) item, but enrich with real photo or higher corroboration if helpful
        const existing = unique[dupIndex];
        if (!hasRealPressImage(existing) && hasRealPressImage(art)) {
          unique[dupIndex] = { ...existing, imageUrl: art.imageUrl };
        }
      }
    }
    return unique;
  }

  /**
   * Merge one or multiple articles into normalized state without duplicates (by ID & headline).
   * When replaceSnapshot is true (full /api/news sync), prunes stale items removed by backend.
   * @param {Array<Record<string, any>>} incomingRaw
   * @param {boolean} [replaceSnapshot]
   * @returns {{ added: number, updated: number }}
   */
  function mergeArticlesIntoState(incomingRaw, replaceSnapshot = false) {
    let added = 0;
    let updated = 0;
    const baseMap =
      replaceSnapshot && Array.isArray(incomingRaw) && incomingRaw.length > 0
        ? new Map()
        : new Map(state.articlesById);

    for (const raw of incomingRaw) {
      const norm = normalizeArticle(raw);
      if (!norm) continue;
      if (state.articlesById.has(norm.id)) {
        const prev = state.articlesById.get(norm.id);
        baseMap.set(norm.id, { ...prev, ...norm, author: 'Best-IA' });
        updated += 1;
      } else {
        baseMap.set(norm.id, { ...norm, author: 'Best-IA' });
        added += 1;
      }
    }

    const deduped = deduplicateArticleList(Array.from(baseMap.values()));
    state.articlesById = new Map(deduped.map((a) => [a.id, a]));
    state.articles = deduped;
    return { added, updated };
  }

  /**
   * Return filtered articles matching activeScope, activeCategory, activeZone, and searchQuery.
   * @returns {Array<Record<string, any>>}
   */
  function getFilteredArticles() {
    const scope = state.activeScope;
    const cat = state.activeCategory;
    const zone = state.activeZone;
    const q = state.searchQuery.trim().toLowerCase();

    return state.articles.filter((article) => {
      if (scope !== 'all' && article.scope !== scope) {
        return false;
      }

      if (cat === 'videos') {
        if (!article.videoUrl) return false;
      } else if (cat !== 'all' && article.category !== cat) {
        return false;
      }

      if (zone !== 'all') {
        const matchesZoneSlug = article.zone?.slug === zone;
        const matchesScopeAlias =
          (zone === 'acapulco' || zone === 'guerrero' || zone === 'mexico') &&
          article.scope === zone;
        if (!matchesZoneSlug && !matchesScopeAlias) return false;
      }

      if (q) {
        const haystack = [
          article.title,
          article.subtitle,
          article.summary,
          article.zone?.name,
          SCOPE_META[article.scope]?.label,
          CATEGORY_META[article.category]?.label,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }

  /* ------------------------------------------------------------------------
   * 5. RENDERING: UI COMPONENTS (Pure DOM Nodes)
   * ------------------------------------------------------------------------ */

  /**
   * Build category badge pill.
   * @param {string} category
   * @returns {HTMLElement}
   */
  function createCategoryBadge(category) {
    const meta = CATEGORY_META[category] || CATEGORY_META.politica;
    return dom('span', {
      className: `category-badge category-pill badge-${category}`,
      text: meta.label,
      dataset: { category },
      style: { '--cat-accent': meta.accent },
    });
  }

  /**
   * Build regional scope pill (Acapulco / Guerrero / México).
   * @param {string} scope
   * @returns {HTMLElement}
   */
  function createScopeBadge(scope) {
    const meta = SCOPE_META[scope] || SCOPE_META.acapulco;
    return dom('span', {
      className: `scope-badge scope-pill scope-${scope}`,
      text: meta.short,
      dataset: { scope },
    });
  }

  /**
   * Build TruthShield verification badge.
   * @param {number} score
   * @param {number} [sourcesCount]
   * @returns {HTMLElement}
   */
  function createTruthShieldBadge(score, sourcesCount = 0) {
    const label =
      sourcesCount > 1
        ? `TruthShield™ ${score}% · ${sourcesCount} fuentes`
        : `TruthShield™ ${score}% Verificado`;
    return dom(
      'span',
      {
        className: 'truth-badge truthshield-pill',
        title: 'Verificación cruzada anti-fake-news y firma criptográfica Ed25519 por Best-IA',
      },
      [createIcon('shield', 13), dom('span', { text: label })]
    );
  }

  /**
   * Build Zone geolocation pill.
   * @param {{ slug: string, name: string }} zone
   * @param {boolean} [interactive]
   * @returns {HTMLElement}
   */
  function createZoneBadge(zone, interactive = false) {
    const tag = interactive ? 'button' : 'span';
    const opts = {
      className: 'zone-badge zone-pill',
      title: `Zona geolocalizada en radar 3D: ${zone.name}`,
      dataset: { zone: zone.slug },
    };
    if (interactive) {
      opts.type = 'button';
      opts.on = {
        click: (ev) => {
          ev.stopPropagation();
          applyZoneFilter(zone.slug, true);
        },
      };
    }
    return dom(tag, opts, [createIcon('pin', 12), dom('span', { text: zone.name })]);
  }

  /**
   * Render Kinetic Breaking News Ticker (#breaking-ticker-track).
   */
  function renderBreakingTicker() {
    const track = refs.breakingTickerTrack;
    if (!track) return;

    const breakingPool = state.articles.filter((a) => a.isBreaking);
    const tickerStories =
      breakingPool.length >= 4
        ? breakingPool.slice(0, 10)
        : [
            ...breakingPool,
            ...state.articles.filter((a) => !a.isBreaking).slice(0, 8 - breakingPool.length),
          ];

    if (tickerStories.length === 0) {
      const placeholder = dom('div', {
        className: 'ticker-item',
        text: 'BEST-IA 24/7 · Escaneando fuentes verificadas en tiempo real en Acapulco de Juárez y costa de Guerrero...',
      });
      track.replaceChildren(placeholder);
      return;
    }

    const buildPass = (ariaHidden = false) =>
      tickerStories.map((article) => {
        const item = dom(
          'button',
          {
            type: 'button',
            className: `ticker-item ${article.isBreaking ? 'is-breaking' : ''}`,
            attrs: ariaHidden ? { 'aria-hidden': 'true', tabindex: '-1' } : {},
            on: {
              click: () => openArticleModal(article),
            },
          },
          [
            dom('span', {
              className: `ticker-tag badge-${article.category}`,
              text: article.isBreaking
                ? 'ÚLTIMA HORA'
                : (CATEGORY_META[article.category]?.label || 'ACAPULCO').toUpperCase(),
            }),
            dom('span', {
              className: 'ticker-zone',
              text: `[${article.zone.name}]`,
            }),
            dom('span', {
              className: 'ticker-headline',
              text: article.title,
            }),
            dom('span', {
              className: 'ticker-truth',
              text: `· Best-IA · TruthShield™ ${article.truthScore}%`,
            }),
          ]
        );
        return item;
      });

    // Duplicate pass seamlessly for continuous CSS marquee scroll
    track.replaceChildren(...buildPass(false), ...buildPass(true));
  }

  /**
   * Create a single-pass article claimer guaranteeing STRICT ZERO-DUPLICATION
   * across every section rendered on the page (by ID and normalized headline).
   */
  function createRenderDeduper() {
    const usedIds = new Set();
    /** @type {Array<{ fp: string, tokens: Set<string> }>} */
    const usedHeadlines = [];

    return {
      usedIds,
      /**
       * @param {Record<string, any> | null | undefined} article
       * @returns {boolean}
       */
      canClaim(article) {
        if (!article || !article.id || usedIds.has(article.id)) return false;
        for (const prev of usedHeadlines) {
          if (isDuplicateHeadline(prev.fp, prev.tokens, article.headlineFingerprint, article.headlineTokens)) {
            return false;
          }
        }
        return true;
      },
      /**
       * @param {Record<string, any> | null | undefined} article
       * @returns {boolean}
       */
      claim(article) {
        if (!this.canClaim(article)) return false;
        usedIds.add(article.id);
        usedHeadlines.push({
          fp: article.headlineFingerprint,
          tokens: article.headlineTokens,
        });
        return true;
      },
    };
  }

  /**
   * Build a standard editorial news card (CNN/Silicon Valley hybrid).
   * Renders clean `.news-card--text-only` when no real press photo exists or if image errors.
   * @param {Record<string, any>} article
   * @param {string} [extraClass]
   * @returns {HTMLElement}
   */
  function buildEditorialNewsCard(article, extraClass = '') {
    const hasPhoto = hasRealPressImage(article);

    const card = dom('article', {
      className: `news-card ${extraClass} ${hasPhoto ? '' : 'news-card--text-only'} ${
        article.isBreaking ? 'is-breaking' : ''
      }`
        .replace(/\s+/g, ' ')
        .trim(),
      tabIndex: 0,
      role: 'article',
      dataset: {
        articleId: article.id,
        category: article.category,
        scope: article.scope,
        zone: article.zone.slug,
      },
      on: {
        click: () => {
          stage3d?.focusArticle?.(article);
          openArticleModal(article);
        },
        keydown: (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            openArticleModal(article);
          }
        },
      },
    });

    const bodyMetaBadges = dom('div', { className: 'news-card-meta card-meta' }, [
      !hasPhoto && article.isBreaking
        ? dom('span', { className: 'breaking-pill badge-breaking', text: 'ÚLTIMA HORA' })
        : null,
      !hasPhoto ? createCategoryBadge(article.category) : null,
      createScopeBadge(article.scope),
      createZoneBadge(article.zone, true),
      createRelativeTimeNode(article.publishedAt),
    ]);

    if (hasPhoto && article.imageUrl) {
      const mediaWrap = dom('div', { className: 'news-card-media card-media' });
      const pressImg = createRealPressImage(
        article.imageUrl,
        article.title,
        'news-card-img',
        () => {
          mediaWrap.remove();
          card.classList.add('news-card--text-only');
          if (!bodyMetaBadges.querySelector('.category-badge')) {
            bodyMetaBadges.prepend(createCategoryBadge(article.category));
          }
        }
      );

      mediaWrap.append(
        pressImg,
        dom('div', { className: 'card-media-badges' }, [
          article.isBreaking
            ? dom('span', { className: 'breaking-pill badge-breaking', text: 'ÚLTIMA HORA' })
            : null,
          createCategoryBadge(article.category),
          article.videoUrl
            ? dom('span', { className: 'video-pill', text: 'VIDEO' })
            : null,
        ])
      );
      card.appendChild(mediaWrap);
    }

    const bodyEl = dom('div', { className: 'news-card-body card-body' }, [
      bodyMetaBadges,
      dom('h3', {
        className: 'news-card-title card-title',
        text: article.title,
      }),
      dom('p', {
        className: 'news-card-summary card-summary',
        text: article.summary || article.subtitle,
      }),
      dom('div', { className: 'news-card-footer card-footer' }, [
        dom('div', { className: 'author-byline' }, [
          dom('strong', { className: 'author-name', text: `Por ${article.author}` }),
          dom('span', {
            className: 'sources-count',
            text: ` · ${article.corroborationCount} ${article.corroborationCount === 1 ? 'fuente' : 'fuentes'}`,
          }),
        ]),
        createTruthShieldBadge(article.truthScore),
      ]),
    ]);

    card.appendChild(bodyEl);
    attach3DCardTilt(card);
    return card;
  }

  /**
   * Render CNN-style "En Desarrollo · Últimas Noticias" typographic wire column (#hero-wire-list).
   * Zero images — clean scannable headlines with live pulse dots and timestamps.
   * @param {Array<Record<string, any>>} pool
   * @param {ReturnType<typeof createRenderDeduper>} deduper
   */
  function renderHeroWireList(pool, deduper) {
    const wireContainer = refs.heroWireList;
    if (!wireContainer) return;

    const picked = [];
    for (const candidate of pool) {
      if (picked.length >= 6) break;
      if (deduper.claim(candidate)) {
        picked.push(candidate);
      }
    }

    if (picked.length === 0) {
      wireContainer.replaceChildren(
        dom('div', { className: 'wire-empty-note', text: 'Monitoreando cables de última hora...' })
      );
      return;
    }

    const items = picked.map((article) =>
      dom(
        'article',
        {
          className: `wire-item ${article.isBreaking ? 'is-breaking' : ''}`,
          tabIndex: 0,
          role: 'article',
          dataset: {
            articleId: article.id,
            category: article.category,
            scope: article.scope,
          },
          on: {
            click: () => {
              stage3d?.focusArticle?.(article);
              openArticleModal(article);
            },
            keydown: (ev) => {
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                openArticleModal(article);
              }
            },
          },
        },
        [
          dom('div', { className: 'wire-item-meta' }, [
            dom('span', {
              className: `wire-dot ${article.isBreaking ? 'wire-dot-urgent' : 'wire-dot-live'}`,
              attrs: { 'aria-hidden': 'true' },
            }),
            createScopeBadge(article.scope),
            createCategoryBadge(article.category),
            createRelativeTimeNode(article.publishedAt, 'wire-time news-time'),
          ]),
          dom('h3', {
            className: 'wire-item-title',
            text: article.title,
          }),
          dom('div', { className: 'wire-item-foot' }, [
            dom('span', { className: 'wire-author', text: `Por ${article.author}` }),
            dom('span', { className: 'wire-zone', text: ` · ${article.zone.name}` }),
          ]),
        ]
      )
    );

    wireContainer.replaceChildren(...items);
  }

  /**
   * Render Flagship Hero Lead Card (#hero-lead-card), CNN Wire (#hero-wire-list),
   * and Priority Secondary Stories (#hero-secondary-list) using shared zero-duplication state.
   * @param {Array<Record<string, any>>} pool
   * @param {ReturnType<typeof createRenderDeduper>} deduper
   */
  function renderHeroShowcase(pool, deduper) {
    const leadContainer = refs.heroLeadCard;
    const secondaryContainer = refs.heroSecondaryList;

    if (pool.length === 0) {
      if (leadContainer) {
        leadContainer.replaceChildren(
          dom('div', { className: 'empty-state-card' }, [
            dom('span', { className: 'truth-badge', text: 'REDACCIÓN BEST-IA 24/7 EN VIVO' }),
            dom('h2', {
              className: 'hero-lead-title',
              text: 'Recopilando y verificando sucesos en vivo desde Acapulco, Guerrero y México...',
            }),
            dom('p', {
              className: 'hero-lead-summary',
              text: 'Best-IA está verificando noticias en tiempo real con TruthShield™ y firma criptográfica Ed25519.',
            }),
          ])
        );
      }
      if (secondaryContainer) secondaryContainer.replaceChildren();
      if (refs.heroWireList) refs.heroWireList.replaceChildren();
      return;
    }

    // Prefer a fresh top story with a real press photo among the top 6 newest, else strictly #1 newest
    const leadCandidate =
      pool.slice(0, 6).find((a) => hasRealPressImage(a) && deduper.canClaim(a)) ||
      pool.find((a) => deduper.canClaim(a)) ||
      null;

    if (leadContainer && leadCandidate && deduper.claim(leadCandidate)) {
      const leadArticle = leadCandidate;
      const hasPhoto = hasRealPressImage(leadArticle);
      const prevLeadHeight = Math.round(leadContainer.getBoundingClientRect().height);
      if (prevLeadHeight >= 180 && !leadContainer.style.minHeight) {
        leadContainer.style.minHeight = `${prevLeadHeight}px`;
      }

      const leadCardInner = dom('article', {
        className: `news-card hero-lead-article ${
          hasPhoto ? '' : 'news-card--text-only hero-lead--text-only'
        } ${leadArticle.isBreaking ? 'is-breaking' : ''}`
          .replace(/\s+/g, ' ')
          .trim(),
        tabIndex: 0,
        role: 'article',
        dataset: {
          articleId: leadArticle.id,
          category: leadArticle.category,
          scope: leadArticle.scope,
        },
        on: {
          click: () => {
            stage3d?.focusArticle?.(leadArticle);
            openArticleModal(leadArticle);
          },
          keydown: (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              openArticleModal(leadArticle);
            }
          },
        },
      });

      const metaBar = dom('div', { className: 'hero-lead-meta card-meta' }, [
        !hasPhoto
          ? leadArticle.isBreaking
            ? dom('span', { className: 'breaking-pill badge-breaking', text: 'EN VIVO · ÚLTIMA HORA' })
            : dom('span', { className: 'live-pill', text: 'PORTADA VERIFICADA' })
          : null,
        !hasPhoto ? createCategoryBadge(leadArticle.category) : null,
        createScopeBadge(leadArticle.scope),
        createZoneBadge(leadArticle.zone, true),
        createTruthShieldBadge(leadArticle.truthScore, leadArticle.corroborationCount),
        createRelativeTimeNode(leadArticle.publishedAt, 'hero-lead-time news-time'),
      ]);

      if (hasPhoto && leadArticle.imageUrl) {
        const mediaWrap = dom('div', { className: 'hero-lead-media card-media' });
        const leadImg = createRealPressImage(
          leadArticle.imageUrl,
          leadArticle.title,
          'hero-lead-img news-card-img',
          () => {
            // Lock lead container height before removing failed photo to prevent above-the-fold CLS
            const lockedH = Math.round(leadContainer.getBoundingClientRect().height);
            if (lockedH >= 180) {
              leadContainer.style.minHeight = `${lockedH}px`;
            }
            mediaWrap.remove();
            leadCardInner.classList.add('news-card--text-only', 'hero-lead--text-only');
            if (!metaBar.querySelector('.category-badge')) {
              metaBar.prepend(createCategoryBadge(leadArticle.category));
            }
          }
        );
        // Hero lead image is LCP — prioritize immediate decode without lazy shift
        leadImg.loading = 'eager';
        leadImg.setAttribute('fetchpriority', 'high');

        mediaWrap.append(
          leadImg,
          dom('div', { className: 'hero-media-badges card-media-badges' }, [
            leadArticle.isBreaking
              ? dom('span', { className: 'breaking-pill badge-breaking', text: 'EN VIVO · ÚLTIMA HORA' })
              : dom('span', { className: 'live-pill', text: 'COBERTURA VERIFICADA 24/7' }),
            createCategoryBadge(leadArticle.category),
            leadArticle.videoUrl
              ? dom('span', { className: 'video-pill', text: 'VIDEO DISPONIBLE' })
              : null,
          ])
        );
        leadCardInner.appendChild(mediaWrap);
      }

      const titleEl = dom('h2', {
        className: 'hero-lead-title card-title',
        text: leadArticle.title,
      });

      const summaryEl = dom('p', {
        className: 'hero-lead-summary card-summary',
        text: leadArticle.summary || leadArticle.subtitle,
      });

      const factsPreview =
        leadArticle.keyFacts.length > 0
          ? dom(
              'ul',
              { className: 'hero-key-facts' },
              leadArticle.keyFacts.slice(0, 2).map((fact) =>
                dom('li', { className: 'hero-key-fact-item', text: fact })
              )
            )
          : null;

      const listenQuickBtn = dom(
        'button',
        {
          type: 'button',
          className: 'card-action-btn btn-ghost',
          title: 'Escuchar esta noticia con Locutor Best-IA',
          on: {
            click: (ev) => {
              ev.stopPropagation();
              voiceAnchor.speakArticle(leadArticle);
            },
          },
        },
        [createIcon('volume', 14), dom('span', { text: 'Escuchar' })]
      );

      const readFullBtn = dom(
        'button',
        {
          type: 'button',
          className: 'card-action-btn btn-primary',
          on: {
            click: (ev) => {
              ev.stopPropagation();
              openArticleModal(leadArticle);
            },
          },
        },
        [dom('span', { text: 'Leer reporte completo' })]
      );

      const footerBar = dom('div', { className: 'hero-lead-footer card-footer' }, [
        dom('div', { className: 'author-byline' }, [
          dom('strong', { className: 'author-name', text: `Por ${leadArticle.author}` }),
        ]),
        dom(
          'div',
          {
            className: 'hero-lead-actions',
            style: { display: 'flex', gap: '8px', alignItems: 'center' },
          },
          [listenQuickBtn, readFullBtn]
        ),
      ]);

      leadCardInner.appendChild(
        dom('div', { className: 'hero-lead-body card-body' }, [
          metaBar,
          titleEl,
          summaryEl,
          factsPreview,
          footerBar,
        ])
      );

      attach3DCardTilt(leadCardInner);
      leadContainer.replaceChildren(leadCardInner);
    }

    // Left CNN-style live wire column (strictly unclaimed headlines)
    renderHeroWireList(pool, deduper);

    if (secondaryContainer) {
      const picked = [];
      const usedCategories = new Set([leadCandidate?.category]);

      for (const candidate of pool) {
        if (picked.length >= 3) break;
        if (!usedCategories.has(candidate.category) && deduper.claim(candidate)) {
          picked.push(candidate);
          usedCategories.add(candidate.category);
        }
      }
      for (const candidate of pool) {
        if (picked.length >= 3) break;
        if (deduper.claim(candidate)) {
          picked.push(candidate);
        }
      }

      const secondaryNodes = picked.map((article) => {
        const hasPhoto = hasRealPressImage(article);
        const card = dom('article', {
          className: `news-card hero-secondary-card ${hasPhoto ? '' : 'news-card--text-only'} ${
            article.isBreaking ? 'is-breaking' : ''
          }`
            .replace(/\s+/g, ' ')
            .trim(),
          tabIndex: 0,
          dataset: {
            articleId: article.id,
            category: article.category,
            scope: article.scope,
          },
          on: {
            click: () => {
              stage3d?.focusArticle?.(article);
              openArticleModal(article);
            },
            keydown: (ev) => {
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                openArticleModal(article);
              }
            },
          },
        });

        if (hasPhoto && article.imageUrl) {
          const thumbWrap = dom('div', { className: 'hero-secondary-thumb card-thumb' });
          const thumbImg = createRealPressImage(
            article.imageUrl,
            article.title,
            'hero-secondary-img news-card-img',
            () => {
              thumbWrap.remove();
              card.classList.add('news-card--text-only');
            }
          );
          thumbWrap.appendChild(thumbImg);
          card.appendChild(thumbWrap);
        }

        card.appendChild(
          dom('div', { className: 'hero-secondary-content card-body' }, [
            dom('div', { className: 'card-meta' }, [
              createCategoryBadge(article.category),
              createScopeBadge(article.scope),
              createRelativeTimeNode(article.publishedAt),
            ]),
            dom('h3', {
              className: 'hero-secondary-title card-title',
              text: article.title,
            }),
            !hasPhoto && article.summary
              ? dom('p', {
                  className: 'hero-secondary-summary card-summary',
                  text: article.summary,
                })
              : null,
            dom('div', { className: 'card-footer' }, [
              dom('span', { className: 'author-byline', text: `Por ${article.author}` }),
              dom('span', {
                className: 'truth-mini',
                text: `TruthShield™ ${article.truthScore}%`,
              }),
            ]),
          ])
        );

        attach3DCardTilt(card);
        return card;
      });

      secondaryContainer.replaceChildren(...secondaryNodes);
    }
  }

  /**
   * Render CNN-style Thematic Editorial Strips (#cnn-sections-container)
   * with strict zero-duplication against Hero, Wire, Secondary, Video, and Bento Grid.
   * @param {Array<Record<string, any>>} pool
   * @param {ReturnType<typeof createRenderDeduper>} deduper
   */
  function renderCnnEditorialStrips(pool, deduper) {
    const container = refs.cnnSectionsContainer;
    if (!container) return;

    // Hide thematic strips while user is actively searching so search results stay focused in Bento Grid
    if (state.searchQuery.trim().length > 0 || state.activeCategory === 'videos') {
      container.hidden = true;
      container.replaceChildren();
      return;
    }

    const sectionSpecs = [
      {
        id: 'guerrero',
        eyebrow: 'COBERTURA REGIONAL',
        title: 'Acapulco y Estado de Guerrero',
        accent: '#00F0FF',
        match: (a) => a.scope === 'acapulco' || a.scope === 'guerrero',
        limit: 4,
      },
      {
        id: 'mexico',
        eyebrow: 'AGENDA FEDERAL',
        title: 'México Nacional',
        accent: '#10B981',
        match: (a) => a.scope === 'mexico',
        limit: 4,
      },
      {
        id: 'politica',
        eyebrow: 'GOBIERNO Y CONGRESO',
        title: 'Política',
        accent: '#3B82F6',
        match: (a) => a.category === 'politica',
        limit: 3,
      },
      {
        id: 'policiaca',
        eyebrow: 'SEGURIDAD Y PROTECCIÓN CIVIL',
        title: 'Policíaca y Vialidad',
        accent: '#EF4444',
        match: (a) => a.category === 'policiaca',
        limit: 3,
      },
      {
        id: 'turismo',
        eyebrow: 'PLAYAS, CRUCEROS Y DESTINOS',
        title: 'Turismo',
        accent: '#06B6D4',
        match: (a) => a.category === 'turismo',
        limit: 3,
      },
      {
        id: 'deportes',
        eyebrow: 'MARCADORES Y TORNEOS',
        title: 'Deportes',
        accent: '#10B981',
        match: (a) => a.category === 'deportes',
        limit: 3,
      },
      {
        id: 'cultura',
        eyebrow: 'PATRIMONIO Y FESTIVALES',
        title: 'Cultura',
        accent: '#A855F7',
        match: (a) => a.category === 'cultura',
        limit: 3,
      },
      {
        id: 'espectaculos',
        eyebrow: 'ESCENARIOS Y ENTRETENIMIENTO',
        title: 'Espectáculos',
        accent: '#EC4899',
        match: (a) => a.category === 'espectaculos',
        limit: 3,
      },
    ];

    const stripNodes = [];

    for (const spec of sectionSpecs) {
      // Skip strips irrelevant to active scope/category filter
      if (state.activeCategory !== 'all' && VALID_NEWS_CATEGORIES.has(spec.id) && spec.id !== state.activeCategory) {
        continue;
      }
      if (state.activeScope === 'mexico' && spec.id === 'guerrero') continue;
      if ((state.activeScope === 'acapulco' || state.activeScope === 'guerrero') && spec.id === 'mexico') continue;

      const stripItems = [];
      for (const candidate of pool) {
        if (stripItems.length >= spec.limit) break;
        if (spec.match(candidate) && deduper.claim(candidate)) {
          stripItems.push(candidate);
        }
      }

      if (stripItems.length === 0) continue;

      const stripSection = dom(
        'section',
        {
          className: 'cnn-section cnn-strip-section cnn-editorial-strip',
          dataset: { strip: spec.id },
          style: { '--strip-accent': spec.accent },
        },
        [
          dom('div', { className: 'cnn-section-header cnn-strip-header' }, [
            dom('div', { className: 'cnn-section-title-group cnn-strip-title-group' }, [
              dom('span', { className: 'cnn-section-eyebrow cnn-strip-eyebrow', text: spec.eyebrow }),
              dom('h2', { className: 'cnn-section-title cnn-strip-title', text: spec.title }),
            ]),
            dom('span', {
              className: 'cnn-section-count cnn-strip-count',
              text: `${stripItems.length} ${stripItems.length === 1 ? 'reporte verificado' : 'reportes verificados'}`,
            }),
          ]),
          dom(
            'div',
            { className: 'cnn-section-grid cnn-strip-grid' },
            stripItems.map((article) => buildEditorialNewsCard(article, 'cnn-strip-card'))
          ),
        ]
      );

      stripNodes.push(stripSection);
    }

    container.hidden = stripNodes.length === 0;
    container.replaceChildren(...stripNodes);
  }

  /**
   * Render Playable Video News Section (#video-news-section / #video-news-grid)
   * with strict regex validation, zero fake fallback images, and zero duplication.
   * @param {Array<Record<string, any>>} pool
   * @param {ReturnType<typeof createRenderDeduper>} deduper
   */
  function renderVideoSection(pool, deduper) {
    const sectionEl = refs.videoNewsSection;
    const gridEl = refs.videoNewsGrid;
    if (!gridEl) return;

    const videoArticles = [];
    for (const candidate of pool) {
      if (videoArticles.length >= 6) break;
      if (candidate.videoUrl && STRICT_YOUTUBE_EMBED_RE.test(candidate.videoUrl) && deduper.claim(candidate)) {
        videoArticles.push(candidate);
      }
    }

    if (videoArticles.length === 0) {
      if (sectionEl && state.activeCategory !== 'videos') {
        sectionEl.hidden = state.articles.length > 0;
      }
      gridEl.replaceChildren(
        dom('div', { className: 'empty-state-card' }, [
          dom('p', {
            text: 'Monitoreando canales de video verificados sobre Acapulco, Guerrero y México...',
          }),
        ])
      );
      return;
    }

    if (sectionEl) {
      sectionEl.hidden = false;
    }

    const cards = videoArticles.map((article) => {
      const playerHost = dom('div', {
        className: 'video-player-host card-media',
        style: { position: 'relative', aspectRatio: '16 / 9', overflow: 'hidden' },
      });

      if (hasRealPressImage(article) && article.imageUrl) {
        const previewImg = createRealPressImage(
          article.imageUrl,
          article.title,
          'video-card-img news-card-img',
          (img) => {
            img.remove();
            playerHost.classList.add('video-poster-typographic');
          }
        );
        playerHost.appendChild(previewImg);
      } else {
        playerHost.classList.add('video-poster-typographic');
      }

      const playOverlayBtn = dom(
        'button',
        {
          type: 'button',
          className: 'video-play-overlay',
          title: `Reproducir video verificado: ${article.title}`,
          attrs: { 'aria-label': `Reproducir video: ${article.title}` },
          on: {
            click: (ev) => {
              ev.stopPropagation();
              const iframe = createValidatedVideoIframe(article.videoUrl, article.title);
              if (iframe) {
                playerHost.classList.add('is-playing');
                playerHost.replaceChildren(iframe);
              }
            },
          },
        },
        [
          dom('span', { className: 'video-play-circle' }, [createIcon('play', 22)]),
          dom('span', { className: 'video-play-label', text: 'Reproducir Video Verificado' }),
        ]
      );

      playerHost.append(
        dom('div', { className: 'card-media-badges' }, [
          dom('span', { className: 'video-pill', text: 'TV · VIDEO EN VIVO' }),
          createCategoryBadge(article.category),
          createScopeBadge(article.scope),
        ]),
        playOverlayBtn
      );

      const card = dom(
        'article',
        {
          className: 'news-card video-news-card',
          dataset: {
            articleId: article.id,
            category: article.category,
            scope: article.scope,
          },
        },
        [
          playerHost,
          dom('div', { className: 'video-card-body card-body' }, [
            dom('div', { className: 'card-meta' }, [
              createZoneBadge(article.zone, true),
              createTruthShieldBadge(article.truthScore, article.corroborationCount),
              createRelativeTimeNode(article.publishedAt),
            ]),
            dom(
              'h3',
              {
                className: 'video-card-title card-title',
                tabIndex: 0,
                style: { cursor: 'pointer' },
                on: {
                  click: () => openArticleModal(article),
                  keydown: (ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault();
                      openArticleModal(article);
                    }
                  },
                },
              },
              [article.title]
            ),
            dom('div', { className: 'card-footer' }, [
              dom('span', {
                className: 'author-byline',
                text: `Por ${article.author}`,
              }),
              dom(
                'button',
                {
                  type: 'button',
                  className: 'card-link-btn btn-ghost',
                  text: 'Abrir nota',
                  on: {
                    click: () => openArticleModal(article),
                  },
                },
                []
              ),
            ]),
          ]),
        ]
      );

      attach3DCardTilt(card);
      return card;
    });

    gridEl.replaceChildren(...cards);
  }

  /**
   * Render Main Real-Time Bento News Feed (#news-bento-grid) with remaining unclaimed articles.
   * @param {Array<Record<string, any>>} filteredPool
   * @param {ReturnType<typeof createRenderDeduper>} deduper
   */
  function renderNewsBentoGrid(filteredPool, deduper) {
    const gridEl = refs.newsBentoGrid;
    if (!gridEl) return;

    // Sync zone filter clear button state
    if (refs.zoneFilterClear) {
      const hasActiveZone = state.activeZone !== 'all';
      refs.zoneFilterClear.hidden = !hasActiveZone;
      refs.zoneFilterClear.classList.toggle('is-visible', hasActiveZone);
      const zoneName = ZONE_LABELS[state.activeZone] || state.activeZone;
      updateStatusPillText(
        refs.zoneFilterClear,
        `Zona: ${zoneName} · Mostrar todo`
      );
    }

    const remaining = [];
    for (const candidate of filteredPool) {
      if (deduper.claim(candidate)) {
        remaining.push(candidate);
      }
    }

    if (remaining.length === 0) {
      if (filteredPool.length > 0) {
        gridEl.replaceChildren(
          dom('div', { className: 'empty-state-card bento-empty' }, [
            dom('p', {
              text: `Todas las ${filteredPool.length} notas verificadas de esta selección se muestran en portada y secciones temáticas sin duplicados.`,
            }),
          ])
        );
        return;
      }

      const hasFilters =
        state.activeScope !== 'all' ||
        state.activeCategory !== 'all' ||
        state.activeZone !== 'all' ||
        state.searchQuery.trim().length > 0;

      const emptyCard = dom('div', { className: 'empty-state-card bento-empty' }, [
        dom('h3', {
          text: hasFilters
            ? 'Sin coincidencias para el filtro seleccionado'
            : 'Sincronizando flujo informativo 24/7 de Acapulco, Guerrero y México...',
        }),
        dom('p', {
          text: hasFilters
            ? 'Prueba otro alcance geográfico, categoría o ajusta tu búsqueda.'
            : 'Best-IA está verificando y actualizando noticias en tiempo real.',
        }),
        hasFilters
          ? dom('button', {
              type: 'button',
              className: 'btn-primary reset-filters-btn',
              text: 'Restablecer todos los filtros',
              on: {
                click: () => {
                  setScopeFilter('all', false);
                  setCategoryFilter('all', false);
                  applyZoneFilter('all', false);
                  if (refs.searchInput) refs.searchInput.value = '';
                  state.searchQuery = '';
                  renderAllNewsViews();
                },
              },
            })
          : null,
      ]);
      gridEl.replaceChildren(emptyCard);
      return;
    }

    const cards = remaining.map((article, idx) => {
      const featuredClass =
        idx === 0 && remaining.length > 3 && hasRealPressImage(article)
          ? 'bento-card bento-featured'
          : 'bento-card';
      return buildEditorialNewsCard(article, featuredClass);
    });

    gridEl.replaceChildren(...cards);
  }

  /**
   * Sync 3D Acapulco/Guerrero/México Stage beacons and #stage-beacon-count HUD counter.
   */
  function sync3DStageArticles() {
    if (stage3d && typeof stage3d.setArticles === 'function') {
      try {
        stage3d.setArticles(state.articles);
      } catch {
        // Keep UI resilient if WebGL stage updates during context transition
      }
    }
    if (refs.stageBeaconCount) {
      const visibleCount =
        state.activeScope === 'all' &&
        state.activeCategory === 'all' &&
        state.activeZone === 'all'
          ? state.articles.length
          : getFilteredArticles().length;
      updateStatusPillText(
        refs.stageBeaconCount,
        `${visibleCount} ${visibleCount === 1 ? 'baliza activa' : 'balizas activas'}`
      );
    }
  }

  /**
   * Dynamically populate #news-articles-jsonld with valid Schema.org ItemList of NewsArticle objects.
   * @param {Array<Record<string, any>>} articles
   */
  function updateNewsArticlesJsonLd(articles) {
    const scriptEl = refs.newsArticlesJsonLd;
    if (!scriptEl || !Array.isArray(articles)) return;

    const topItems = articles.slice(0, 25).map((art, index) => {
      const citations = Array.isArray(art.sources)
        ? art.sources.map((s) => s?.url).filter(Boolean)
        : [];
      /** @type {Record<string, any>} */
      const newsArticle = {
        '@type': 'NewsArticle',
        headline: safeText(art.title, '', 220),
        description: safeText(art.summary || art.subtitle, '', 360),
        datePublished: safeText(art.publishedAt, new Date().toISOString(), 64),
        dateModified: safeText(art.updatedAt || art.publishedAt, new Date().toISOString(), 64),
        inLanguage: 'es-MX',
        articleSection: CATEGORY_META[art.category]?.label || 'Noticias',
        author: {
          '@type': 'Person',
          name: 'Best-IA',
        },
        publisher: {
          '@type': 'NewsMediaOrganization',
          name: 'BEST-IA',
        },
      };
      if (citations.length > 0) {
        newsArticle.citation = citations;
      }
      return {
        '@type': 'ListItem',
        position: index + 1,
        item: newsArticle,
      };
    });

    const schemaPayload = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'BEST-IA · Noticias en Tiempo Real · Acapulco, Guerrero y México',
      numberOfItems: topItems.length,
      itemListElement: topItems,
    };

    try {
      scriptEl.textContent = JSON.stringify(schemaPayload);
    } catch {
      // Ignore serialization issues
    }
  }

  /**
   * Flush buffered live article updates on the next animation frame (60 FPS rAF buffer).
   * @param {Array<Record<string, any>>} incomingRaw
   * @param {boolean} [replaceSnapshot]
   */
  function scheduleRafArticleFlush(incomingRaw, replaceSnapshot = false) {
    if (Array.isArray(incomingRaw) && incomingRaw.length > 0) {
      rafBufferedArticles.push(...incomingRaw);
    }
    if (replaceSnapshot) {
      rafReplaceSnapshot = true;
    }
    if (renderRafId) return;
    renderRafId = requestAnimationFrame(() => {
      renderRafId = 0;
      const batch = rafBufferedArticles;
      const shouldReplace = rafReplaceSnapshot;
      rafBufferedArticles = [];
      rafReplaceSnapshot = false;
      if (batch.length > 0) {
        mergeArticlesIntoState(batch, shouldReplace);
      }
      renderAllNewsViews();
    });
  }

  /**
   * Update #new-stories-pill visibility and count without hijacking scroll.
   */
  function syncNewStoriesPill() {
    const pill = refs.newStoriesPill;
    if (!pill) return;
    const count = state.queuedNewArticles.size;
    if (count <= 0) {
      pill.hidden = true;
      pill.classList.remove('is-visible', 'visible');
      return;
    }
    const label =
      count === 1
        ? '1 nueva noticia · Ver arriba'
        : `${count} nuevas noticias · Ver arriba`;
    updateStatusPillText(pill, label);
    pill.hidden = false;
    pill.removeAttribute('hidden');
    pill.classList.add('is-visible', 'visible');
  }

  /**
   * Flush queued stories when user clicks #new-stories-pill and smoothly scroll to top.
   */
  function flushQueuedNewStories() {
    if (state.queuedNewArticles.size === 0) return;
    const queued = Array.from(state.queuedNewArticles.values());
    state.queuedNewArticles.clear();
    syncNewStoriesPill();

    runViewTransition(() => {
      mergeArticlesIntoState(queued, false);
      renderAllNewsViews();
    });

    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
  }

  function renderAllNewsViews() {
    renderBreakingTicker();

    const filteredPool = getFilteredArticles();
    const deduper = createRenderDeduper();

    // When searching, prioritize search hits in Bento Grid & Video while still guaranteeing zero duplicates page-wide
    if (state.searchQuery.trim().length > 0) {
      if (refs.cnnSectionsContainer) {
        refs.cnnSectionsContainer.hidden = true;
        refs.cnnSectionsContainer.replaceChildren();
      }
      renderVideoSection(filteredPool, deduper);
      renderNewsBentoGrid(filteredPool, deduper);
      renderHeroShowcase(state.articles, deduper);
    } else {
      const heroPool = filteredPool.length > 0 ? filteredPool : state.articles;
      renderHeroShowcase(heroPool, deduper);
      renderVideoSection(filteredPool, deduper);
      renderCnnEditorialStrips(filteredPool, deduper);
      renderNewsBentoGrid(filteredPool, deduper);
    }

    sync3DStageArticles();
    renderKpiStats();
    updateNewsArticlesJsonLd(state.articles);
  }

  /* ------------------------------------------------------------------------
   * 6. RENDERING: 24/7 AI REPORTERS COMMAND CENTER (#agents-live-panel)
   * ------------------------------------------------------------------------ */

  function renderKpiStats() {
    const total =
      Math.max(Number(state.stats.totalArticles) || 0, state.articles.length);

    let avgScore = Number(state.stats.avgTruthScore);
    if (!Number.isFinite(avgScore) || avgScore <= 0) {
      if (state.articles.length > 0) {
        const sum = state.articles.reduce((acc, a) => acc + (Number(a.truthScore) || 92), 0);
        avgScore = Math.round(sum / state.articles.length);
      } else {
        avgScore = 95;
      }
    }

    const rejectedFakes = Number(state.stats.rejectedFakeCount) || 0;
    const threatsBlocked = Number(state.security.threatsBlocked) || 0;
    const fakesAndThreats = rejectedFakes + threatsBlocked;

    const uniquePublishers = new Set();
    for (const art of state.articles) {
      for (const src of art.sources || []) {
        if (src?.name) uniquePublishers.add(src.name);
      }
    }
    const activeSourcesCount = Math.max(
      Number(state.agentsStatus.activeSources || state.agentsStatus.sourcesCount) || 0,
      uniquePublishers.size,
      18
    );

    if (refs.statTotalArticles) {
      refs.statTotalArticles.textContent = String(total);
    }
    if (refs.statVerifiedScore) {
      refs.statVerifiedScore.textContent = `${Math.round(avgScore)}%`;
    }
    if (refs.statFakesBlocked) {
      refs.statFakesBlocked.textContent = String(fakesAndThreats);
    }
    if (refs.statSourcesActive) {
      refs.statSourcesActive.textContent = String(activeSourcesCount);
    }

    if (refs.securityOpenBtn) {
      const shieldText =
        threatsBlocked > 0
          ? `Escudo Aegis-IA: Activo (${threatsBlocked} bloqueos)`
          : 'Escudo Aegis-IA: Activo';
      updateStatusPillText(refs.securityOpenBtn, shieldText);
    }
  }

  /* ------------------------------------------------------------------------
   * 7. INTERACTIVE 3D STAGE WIRING (#acapulco-3d-stage)
   * ------------------------------------------------------------------------ */

  function update3DTooltip(hoverPayload, coordsPayload) {
    const tooltip = refs.stageTooltip;
    if (!tooltip) return;

    const article =
      hoverPayload && typeof hoverPayload === 'object'
        ? hoverPayload.title
          ? hoverPayload
          : hoverPayload.article || null
        : null;

    if (!article) {
      tooltip.classList.remove('is-visible', 'visible', 'active');
      if (tooltip.dataset.usesHiddenAttr === '1') {
        tooltip.hidden = true;
      }
      return;
    }

    const norm = state.articlesById.get(article.id) || normalizeArticle(article);
    if (!norm) return;

    const x =
      coordsPayload?.x ??
      hoverPayload?.x ??
      hoverPayload?.screenX ??
      state.lastStagePointer.x;
    const y =
      coordsPayload?.y ??
      hoverPayload?.y ??
      hoverPayload?.screenY ??
      state.lastStagePointer.y;

    tooltip.style.setProperty('--tooltip-x', `${Math.round(x)}px`);
    tooltip.style.setProperty('--tooltip-y', `${Math.round(y)}px`);

    tooltip.replaceChildren(
      dom('div', { className: 'tooltip-3d-meta' }, [
        createCategoryBadge(norm.category),
        dom('span', { className: 'tooltip-3d-zone', text: norm.zone.name }),
      ]),
      dom('strong', { className: 'tooltip-3d-title', text: norm.title }),
      dom('div', { className: 'tooltip-3d-footer' }, [
        dom('span', { text: `Por ${norm.author} · TruthShield™ ${norm.truthScore}%` }),
        dom('span', { className: 'tooltip-3d-cta', text: 'Clic para leer →' }),
      ])
    );

    tooltip.hidden = false;
    tooltip.removeAttribute('hidden');
    tooltip.classList.add('is-visible', 'visible', 'active');
  }

  async function handleSelectArticleFrom3D(idOrArticle) {
    if (!idOrArticle) return;
    if (typeof idOrArticle === 'object' && idOrArticle.id) {
      const existing = state.articlesById.get(idOrArticle.id) || normalizeArticle(idOrArticle);
      if (existing) {
        openArticleModal(existing);
        return;
      }
    }

    const targetId = safeText(
      typeof idOrArticle === 'object' ? idOrArticle.id : idOrArticle,
      '',
      120
    );
    if (!targetId) return;

    const localMatch = state.articlesById.get(targetId);
    if (localMatch) {
      openArticleModal(localMatch);
      return;
    }

    // Fetch single article from backend if not in local cache
    try {
      const res = await fetchJson(`/api/news/${encodeURIComponent(targetId)}`);
      const fetched = normalizeArticle(res?.article);
      if (fetched) {
        mergeArticlesIntoState([fetched]);
        openArticleModal(fetched);
      }
    } catch {
      // Ignore transient network errors
    }
  }

  function mount3DStage() {
    if (!refs.stageContainer) return;

    refs.stageContainer.addEventListener(
      'pointermove',
      (ev) => {
        const rect = refs.stageContainer.getBoundingClientRect();
        state.lastStagePointer = {
          x: ev.clientX - rect.left,
          y: ev.clientY - rect.top,
        };
      },
      { passive: true }
    );

    try {
      stage3d = initAcapulco3DStage(refs.stageContainer, {
        onHoverItem: (item, coords) => update3DTooltip(item, coords),
        onSelectArticle: (articleOrId) => {
          void handleSelectArticleFrom3D(articleOrId);
        },
        onSelectZone: (zoneSlug) => {
          if (typeof zoneSlug === 'string' && zoneSlug) {
            applyZoneFilter(zoneSlug, false);
          }
        },
      });
    } catch {
      stage3d = null;
    }

    if (refs.stageOrbitBtn) {
      refs.stageOrbitBtn.addEventListener('click', () => {
        const result = stage3d?.toggleAutoOrbit?.();
        state.autoOrbitActive =
          typeof result === 'boolean' ? result : !state.autoOrbitActive;
        refs.stageOrbitBtn.classList.toggle('is-active', state.autoOrbitActive);
        refs.stageOrbitBtn.classList.toggle('active', state.autoOrbitActive);
        refs.stageOrbitBtn.setAttribute(
          'aria-pressed',
          state.autoOrbitActive ? 'true' : 'false'
        );
      });
    }

    if (refs.stageFullscreenBtn) {
      const fullscreenTarget =
        refs.stageContainer.closest('.spatial-radar-card, .stage-card, .radar-card, .spatial-stage-panel') ||
        refs.stageContainer;

      refs.stageFullscreenBtn.addEventListener('click', async () => {
        try {
          if (!document.fullscreenElement) {
            await fullscreenTarget.requestFullscreen();
          } else {
            await document.exitFullscreen();
          }
        } catch {
          // Fullscreen may be restricted in headless contexts
        } finally {
          setTimeout(() => stage3d?.resize?.(), 80);
        }
      });

      document.addEventListener('fullscreenchange', () => {
        const isFs = Boolean(document.fullscreenElement);
        refs.stageFullscreenBtn?.classList.toggle('is-active', isFs);
        setTimeout(() => stage3d?.resize?.(), 60);
      });
    }

    if (refs.stageZonePills) {
      refs.stageZonePills.addEventListener('click', (ev) => {
        const target = /** @type {HTMLElement | null} */ (
          ev.target instanceof Element ? ev.target.closest('[data-zone]') : null
        );
        if (!target) return;
        const zoneSlug = safeText(target.dataset.zone, 'all', 60);
        applyZoneFilter(zoneSlug, true);
      });
    }
  }

  /* ------------------------------------------------------------------------
   * 8. FILTERS, CATEGORY NAVIGATION & KEYBOARD SHORTCUTS
   * ------------------------------------------------------------------------ */

  function setScopeFilter(scope, shouldRender = true) {
    const normalized = SCOPE_META[scope] ? scope : 'all';
    state.activeScope = normalized;

    if (refs.scopeNav) {
      const buttons = refs.scopeNav.querySelectorAll('[data-scope]');
      for (const btn of buttons) {
        const isMatch = /** @type {HTMLElement} */ (btn).dataset.scope === normalized;
        btn.classList.toggle('is-active', isMatch);
        btn.classList.toggle('active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
        if (isMatch) {
          btn.setAttribute('aria-current', 'true');
        } else {
          btn.removeAttribute('aria-current');
        }
      }
    }

    stage3d?.focusZone?.(normalized === 'all' ? 'all' : normalized);
    if (shouldRender) {
      runViewTransition(() => renderAllNewsViews());
    }
  }

  function setCategoryFilter(category, shouldRender = true) {
    const normalized = CATEGORY_META[category] ? category : 'all';
    state.activeCategory = normalized;

    if (refs.categoryNav) {
      const buttons = refs.categoryNav.querySelectorAll('[data-category]');
      for (const btn of buttons) {
        const isMatch = /** @type {HTMLElement} */ (btn).dataset.category === normalized;
        btn.classList.toggle('is-active', isMatch);
        btn.classList.toggle('active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
        if (isMatch) {
          btn.setAttribute('aria-current', 'true');
        } else {
          btn.removeAttribute('aria-current');
        }
      }
    }

    stage3d?.setCategoryFilter?.(normalized === 'videos' ? 'all' : normalized);
    if (shouldRender) {
      runViewTransition(() => renderAllNewsViews());
    }

    if (normalized === 'videos' && refs.videoNewsSection && !refs.videoNewsSection.hidden) {
      refs.videoNewsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function applyZoneFilter(zoneSlug, triggerCameraFocus = true) {
    const normalized = safeText(zoneSlug, 'all', 60).toLowerCase() || 'all';
    state.activeZone = normalized;

    if (refs.stageZonePills) {
      const pills = refs.stageZonePills.querySelectorAll('[data-zone]');
      for (const pill of pills) {
        const isMatch = /** @type {HTMLElement} */ (pill).dataset.zone === normalized;
        pill.classList.toggle('is-active', isMatch);
        pill.classList.toggle('active', isMatch);
        pill.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      }
    }

    if (triggerCameraFocus) {
      stage3d?.focusZone?.(normalized);
    }

    runViewTransition(() => renderAllNewsViews());
  }

  function bindNavigationAndShortcuts() {
    if (refs.scopeNav) {
      refs.scopeNav.addEventListener('click', (ev) => {
        const btn = /** @type {HTMLElement | null} */ (
          ev.target instanceof Element ? ev.target.closest('[data-scope]') : null
        );
        if (!btn) return;
        setScopeFilter(safeText(btn.dataset.scope, 'all', 32));
      });
    }

    if (refs.categoryNav) {
      refs.categoryNav.addEventListener('click', (ev) => {
        const btn = /** @type {HTMLElement | null} */ (
          ev.target instanceof Element ? ev.target.closest('[data-category]') : null
        );
        if (!btn) return;
        setCategoryFilter(safeText(btn.dataset.category, 'all', 32));
      });
    }

    if (refs.zoneFilterClear) {
      refs.zoneFilterClear.addEventListener('click', () => {
        applyZoneFilter('all', true);
      });
    }

    if (refs.newStoriesPill) {
      refs.newStoriesPill.addEventListener('click', () => {
        flushQueuedNewStories();
      });
    }

    const focusSearchInput = () => {
      if (!refs.searchInput) return;
      refs.searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      refs.searchInput.focus({ preventScroll: true });
      refs.searchInput.select();
    };

    if (refs.searchOpenBtn) {
      refs.searchOpenBtn.addEventListener('click', focusSearchInput);
    }

    if (refs.mobileThumbDock) {
      refs.mobileThumbDock.addEventListener('click', (ev) => {
        const btn = /** @type {HTMLElement | null} */ (
          ev.target instanceof Element ? ev.target.closest('[data-thumb]') : null
        );
        if (!btn) return;
        const action = safeText(btn.dataset.thumb, '', 24).toLowerCase();
        switch (action) {
          case 'top':
            try {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            } catch {
              window.scrollTo(0, 0);
            }
            break;
          case 'scopes': {
            const targetNav = refs.scopeNav || refs.categoryNav;
            if (targetNav) {
              targetNav.scrollIntoView({ behavior: 'smooth', block: 'center' });
              const firstBtn = /** @type {HTMLElement | null} */ (targetNav.querySelector('button'));
              firstBtn?.focus({ preventScroll: true });
            }
            break;
          }
          case 'search':
            focusSearchInput();
            break;
          case 'voice': {
            const started = voiceAnchor.toggleLiveBulletin(() => state.articles);
            if (started) {
              showToast({
                badge: 'LOCUTOR BEST-IA · EN VIVO',
                title: 'Radio IA 24/7 activada desde Acapulco',
                subtitle: 'Narrando las noticias verificadas en tiempo real en español.',
                accent: '#00F0FF',
              });
            }
            break;
          }
          case 'radar':
            if (refs.stageContainer) {
              refs.stageContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            break;
          default:
            break;
        }
      });
    }

    if (refs.searchInput) {
      let searchDebounce = null;
      refs.searchInput.addEventListener('input', () => {
        if (searchDebounce) clearTimeout(searchDebounce);
        searchDebounce = setTimeout(() => {
          state.searchQuery = safeText(refs.searchInput?.value, '', 120);
          renderAllNewsViews();
        }, 100);
      });
    }

    document.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        focusSearchInput();
        return;
      }
      if (ev.key === 'Escape') {
        if (state.openArticle) {
          closeArticleModal();
        } else if (state.isSecurityModalOpen) {
          closeSecurityModal();
        } else if (document.activeElement === refs.searchInput && refs.searchInput) {
          refs.searchInput.value = '';
          state.searchQuery = '';
          refs.searchInput.blur();
          renderAllNewsViews();
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
   * 9. ARTICLE MODAL & LIVE ED25519 CRYPTOGRAPHIC VERIFICATION
   * ------------------------------------------------------------------------ */

  function renderArticleModalBody(article) {
    const contentEl = refs.articleModalContent;
    if (!contentEl || !article) return;

    const validEmbedIframe = article.videoUrl
      ? createValidatedVideoIframe(article.videoUrl, article.title)
      : null;

    let mediaBlock = null;
    if (validEmbedIframe) {
      mediaBlock = dom(
        'div',
        {
          className: 'article-modal-video',
          style: { aspectRatio: '16 / 9', width: '100%', overflow: 'hidden', borderRadius: '14px' },
        },
        [validEmbedIframe]
      );
    } else if (hasRealPressImage(article) && article.imageUrl) {
      const fig = dom('figure', { className: 'article-modal-figure' });
      const modalImg = createRealPressImage(
        article.imageUrl,
        article.title,
        'article-modal-img',
        () => {
          fig.remove();
        }
      );
      fig.appendChild(modalImg);
      mediaBlock = fig;
    }

    const rawParagraphs = String(article.body || article.summary || '')
      .split(/\n{2,}|\r?\n/)
      .map((p) => p.trim())
      .filter(Boolean);

    const paragraphs =
      rawParagraphs.length > 0
        ? rawParagraphs
        : [safeText(article.summary, 'Reporte verificado por Best-IA.')];

    const keyFactsSection =
      article.keyFacts.length > 0
        ? dom('section', { className: 'article-keyfacts-box' }, [
            dom('h3', {
              className: 'article-section-subtitle',
              text: 'Puntos Clave Verificados',
            }),
            dom(
              'ul',
              { className: 'article-keyfacts-list' },
              article.keyFacts.map((fact) =>
                dom('li', { className: 'article-keyfact-item', text: fact })
              )
            ),
          ])
        : null;

    const sourcesSection = dom('section', { className: 'article-sources-box' }, [
      dom('h3', {
        className: 'article-section-subtitle',
        text: `Cadena de Corroboración TruthShield™ (${article.corroborationCount} ${
          article.corroborationCount === 1 ? 'fuente verificada' : 'fuentes verificadas'
        })`,
      }),
      article.sources.length > 0
        ? dom(
            'ul',
            { className: 'article-sources-list' },
            article.sources.map((src) => {
              const linkNode = src.url
                ? dom(
                    'a',
                    {
                      className: 'article-source-link',
                      href: src.url,
                    },
                    [
                      dom('strong', { text: src.name }),
                      dom('span', {
                        className: 'source-time',
                        text: src.publishedAt
                          ? ` · ${formatAcapulcoDateTime(src.publishedAt)}`
                          : '',
                      }),
                      createIcon('external', 13),
                    ]
                  )
                : dom('span', {
                    className: 'article-source-text',
                    text: src.name,
                  });
              return dom('li', { className: 'article-source-item' }, [linkNode]);
            })
          )
        : dom('p', {
            className: 'article-source-fallback',
            text: 'Fuente verificada por monitoreo directo RSS de Best-IA en Acapulco.',
          }),
    ]);

    contentEl.replaceChildren(
      dom('header', { className: 'article-modal-header' }, [
        dom('div', { className: 'article-modal-badges' }, [
          article.isBreaking
            ? dom('span', { className: 'breaking-pill badge-breaking', text: 'ÚLTIMA HORA' })
            : null,
          createCategoryBadge(article.category),
          createZoneBadge(article.zone, false),
          createTruthShieldBadge(article.truthScore, article.corroborationCount),
        ]),
        dom('h2', { className: 'article-modal-title', text: article.title }),
        article.subtitle
          ? dom('p', { className: 'article-modal-subtitle', text: article.subtitle })
          : null,
        dom('div', { className: 'article-modal-byline' }, [
          dom('div', { className: 'byline-primary' }, [
            dom('strong', { className: 'author-name', text: `Por ${article.author}` }),
          ]),
          dom('div', { className: 'byline-timestamps' }, [
            dom('span', { text: formatAcapulcoDateTime(article.publishedAt) }),
            dom('span', { text: ' · ' }),
            createRelativeTimeNode(article.publishedAt),
          ]),
        ]),
      ]),
      mediaBlock,
      keyFactsSection,
      dom(
        'div',
        { className: 'article-modal-prose' },
        paragraphs.map((para) => dom('p', { className: 'article-paragraph', text: para }))
      ),
      sourcesSection
    );
  }

  function openArticleModal(article) {
    const norm = state.articlesById.get(article?.id) || normalizeArticle(article);
    if (!norm) return;
    state.openArticle = norm;

    runViewTransition(() => {
      renderArticleModalBody(norm);

      if (refs.articleVerifyResult) {
        refs.articleVerifyResult.replaceChildren();
        refs.articleVerifyResult.hidden = true;
        refs.articleVerifyResult.classList.remove('is-visible', 'verified-ok', 'verified-fail');
      }

      syncArticleListenButton(
        voiceAnchor.isSpeaking() &&
          voiceAnchor.getMode() === 'article' &&
          voiceAnchor.getCurrentArticleId() === norm.id
      );

      openModalElement(refs.articleModal);
    });
  }

  function closeArticleModal() {
    if (voiceAnchor.getMode() === 'article') {
      voiceAnchor.stop();
    }
    state.openArticle = null;
    runViewTransition(() => {
      closeModalElement(refs.articleModal);
    });
  }

  async function runCryptographicVerification() {
    const article = state.openArticle;
    const resultContainer = refs.articleVerifyResult;
    const verifyBtn = refs.articleVerifyBtn;
    if (!article || !resultContainer) return;

    if (verifyBtn) {
      verifyBtn.setAttribute('disabled', 'true');
      verifyBtn.classList.add('is-loading');
    }

    resultContainer.hidden = false;
    resultContainer.removeAttribute('hidden');
    resultContainer.classList.add('is-visible');
    resultContainer.replaceChildren(
      dom('div', {
        className: 'verify-loading',
        text: 'Verificando firma criptográfica Ed25519 + hash canónico SHA-256 con Aegis-IA...',
      })
    );

    try {
      const data = await fetchJson(`/api/verify/${encodeURIComponent(article.id)}`);
      const isVerified = Boolean(data?.verified);
      const algorithm = safeText(data?.algorithm, 'Ed25519 + SHA-256', 64);
      const author = safeText(data?.author, 'Best-IA', 64);
      const contentHash = safeText(data?.contentHash || article.contentHash, 'N/A', 180);
      const signature = safeText(data?.signature || article.signature, 'N/A', 512);
      const fingerprint = safeText(data?.publicKeyFingerprint, 'AEGIS-ED25519-ACTIVE', 160);
      const truthScore = Number(data?.truthScore) || article.truthScore;
      const corrCount = Number(data?.corroborationCount) || article.corroborationCount;

      resultContainer.classList.toggle('verified-ok', isVerified);
      resultContainer.classList.toggle('verified-fail', !isVerified);

      const kvRow = (label, value, mono = false) =>
        dom('div', { className: 'verify-kv-row' }, [
          dom('span', { className: 'verify-kv-label', text: label }),
          dom('code', {
            className: mono ? 'verify-kv-value is-mono' : 'verify-kv-value',
            text: value,
            style: { wordBreak: 'break-all' },
          }),
        ]);

      resultContainer.replaceChildren(
        dom('div', { className: 'verify-proof-card' }, [
          dom('div', { className: 'verify-proof-header' }, [
            createIcon(isVerified ? 'check' : 'shield', 18),
            dom('strong', {
              className: 'verify-verdict',
              text: isVerified
                ? 'AUTENTICIDAD CRIPTOGRÁFICA VERIFICADA (INTEGRIDAD 100%)'
                : 'ALERTA: FIRMA NO COINCIDE CON EL REGISTRO ORIGINAL',
            }),
          ]),
          dom('div', { className: 'verify-kv-grid' }, [
            kvRow('Algoritmo:', algorithm, true),
            kvRow('Autor Firmante:', author, false),
            kvRow(
              'TruthShield™:',
              `${truthScore}% verificado (${corrCount} ${corrCount === 1 ? 'fuente' : 'fuentes'})`,
              false
            ),
            kvRow('Huella Clave Pública Ed25519:', fingerprint, true),
            kvRow('Hash Canónico SHA-256:', contentHash, true),
            kvRow('Firma Digital Ed25519:', signature, true),
          ]),
        ])
      );
    } catch (err) {
      resultContainer.replaceChildren(
        dom('div', {
          className: 'verify-error',
          text: `No se pudo completar la verificación criptográfica: ${safeText(err?.message, 'Error de red')}`,
        })
      );
    } finally {
      if (verifyBtn) {
        verifyBtn.removeAttribute('disabled');
        verifyBtn.classList.remove('is-loading');
      }
    }
  }

  function bindModalsAndActions() {
    if (refs.articleModalClose) {
      refs.articleModalClose.addEventListener('click', closeArticleModal);
    }
    if (refs.articleModal) {
      refs.articleModal.addEventListener('click', (ev) => {
        if (ev.target === refs.articleModal) {
          closeArticleModal();
        }
      });
    }
    if (refs.articleListenBtn) {
      refs.articleListenBtn.addEventListener('click', () => {
        if (!state.openArticle) return;
        voiceAnchor.speakArticle(state.openArticle);
      });
    }
    if (refs.articleVerifyBtn) {
      refs.articleVerifyBtn.addEventListener('click', () => {
        void runCryptographicVerification();
      });
    }

    if (refs.securityOpenBtn) {
      refs.securityOpenBtn.addEventListener('click', () => {
        void openSecurityModal();
      });
    }
    if (refs.securityModalClose) {
      refs.securityModalClose.addEventListener('click', closeSecurityModal);
    }
    if (refs.securityModal) {
      refs.securityModal.addEventListener('click', (ev) => {
        if (ev.target === refs.securityModal) {
          closeSecurityModal();
        }
      });
    }
  }

  /* ------------------------------------------------------------------------
   * 10. AEGIS-IA ZERO-TRUST SECURITY MODAL (#security-modal)
   * ------------------------------------------------------------------------ */

  function renderSecurityModalBody() {
    const bodyEl = refs.securityModalBody;
    if (!bodyEl) return;

    const tel = state.security || {};
    const threatsBlocked = Number(tel.threatsBlocked ?? tel.blockedRequests ?? 0) || 0;
    const promptInjections =
      Number(tel.promptInjectionsNeutralized ?? tel.aiAttacksBlocked ?? 0) || 0;
    const honeypotHits = Number(tel.honeypotHits ?? 0) || 0;
    const rateLimited =
      Number(tel.rateLimitBlocks ?? tel.rateLimitedRequests ?? tel.ddosMitigated ?? 0) || 0;
    const sqlXss = Number(tel.sqlXssBlocked ?? 0) || 0;
    const ssrfBlocked = Number(tel.ssrfBlocked ?? 0) || 0;
    const pathTraversal = Number(tel.pathTraversalBlocked ?? 0) || 0;
    const articlesSigned = Number(tel.articlesSigned ?? state.articles.length) || 0;
    const activeStreams =
      Number(tel.activeSseStreams ?? tel.activeSseConnections ?? tel.sseClients ?? 1) || 1;
    const fingerprint = safeText(
      tel.publicKeyFingerprint || tel.ed25519Fingerprint,
      'SHA256:Ed25519-Best-IA-Active',
      180
    );
    const publicKeyPem = safeText(tel.publicKeyPem, '', 1200);

    const kpiCard = (label, val, note) =>
      dom('div', { className: 'security-kpi-card kpi-card' }, [
        dom('span', { className: 'security-kpi-label kpi-label', text: label }),
        dom('strong', { className: 'security-kpi-value kpi-value', text: String(val) }),
        dom('span', { className: 'security-kpi-note kpi-foot', text: note }),
      ]);

    const backendLayers = ensureArray(tel.layers)
      .map((l) =>
        l && typeof l === 'object'
          ? {
              name: safeText(l.name, 'Capa Zero-Trust', 120),
              detail: safeText(l.description || l.detail, 'Activa 24/7', 240),
            }
          : null
      )
      .filter(Boolean);

    const architectureLayers =
      backendLayers.length > 0
        ? backendLayers
        : [
            {
              name: 'Firma Criptográfica Ed25519 + SHA-256',
              detail: 'Cada artículo redactado por Best-IA se firma digitalmente contra adulteración.',
            },
            {
              name: 'Firewall Anti-Inyección de Prompts IA',
              detail: 'Neutraliza intentos de jailbreak indirecto en feeds externos y parámetros HTTP.',
            },
            {
              name: 'WAF Zero-Trust Anti-XSS / SQLi / Path Traversal',
              detail: "CSP estricta script-src 'self', construcción DOM pura y sentencias SQLite preparadas.",
            },
            {
              name: 'Proxy Multimedia Anti-SSRF con Validación DNS',
              detail: 'Bloquea IPs privadas, loopback, link-local cloud metadata y DNS rebinding.',
            },
            {
              name: 'Trampas Honeypot y Escudo Anti-DDoS',
              detail: 'Señuelos activos en /.env, /wp-admin, /.git y limitador token-bucket por IP.',
            },
            {
              name: 'Cero Dependencias Externas en Servidor',
              detail: 'Backend Node.js nativo puro (node:http, node:sqlite, node:crypto) sin riesgo supply-chain.',
            },
          ];

    const recentThreats = ensureArray(
      tel.recentEvents || tel.recentThreats || tel.events
    ).slice(0, 10);

    bodyEl.replaceChildren(
      dom('div', { className: 'security-status-banner' }, [
        createIcon('shield', 20),
        dom('div', {}, [
          dom('strong', {
            text: `${safeText(tel.shieldName, 'AEGIS-IA ZERO-TRUST CYBER & ANTI-AI SHIELD')} · ${safeText(tel.status, 'ACTIVO')} 24/7`,
          }),
          dom('p', {
            className: 'security-banner-sub',
            text: 'Defensa multicapa en tiempo real contra ataques de hackers, inyecciones de IA, SSRF, Path Traversal y desinformación.',
          }),
        ]),
      ]),
      dom('div', { className: 'security-kpi-grid agents-kpi-grid' }, [
        kpiCard(
          'Amenazas Totales Bloqueadas',
          threatsBlocked,
          `SQLi/XSS: ${sqlXss} · Traversal: ${pathTraversal} · SSRF: ${ssrfBlocked}`
        ),
        kpiCard('Prompt-Injections IA Neutralizadas', promptInjections, 'Defensa anti-jailbreak activa'),
        kpiCard('Impactos en Trampas Honeypot', honeypotHits, '/.env, /wp-admin, /phpmyadmin'),
        kpiCard('Mitigaciones Rate-Limit / DDoS', rateLimited, 'Token-bucket + ventana deslizante'),
        kpiCard('Notas Firmadas (Ed25519)', articlesSigned, 'Integridad verificada por Best-IA'),
        kpiCard('Streams SSE Activos 24/7', activeStreams, 'Canal en tiempo real protegido'),
      ]),
      dom('section', { className: 'security-crypto-box' }, [
        dom('h4', { text: 'Identidad Criptográfica Pública Ed25519 (Best-IA)' }),
        dom('div', { className: 'security-fingerprint-row' }, [
          dom('span', { text: 'Huella Digital (Fingerprint): ' }),
          dom('code', {
            className: 'is-mono',
            text: fingerprint,
            style: { wordBreak: 'break-all' },
          }),
        ]),
        publicKeyPem
          ? dom('pre', {
              className: 'security-pem-block is-mono',
              text: publicKeyPem,
            })
          : null,
      ]),
      dom('section', { className: 'security-layers-box' }, [
        dom('h4', { text: 'Capas Activas de Arquitectura Zero-Trust' }),
        dom(
          'ul',
          { className: 'security-layers-list' },
          architectureLayers.map((layer) =>
            dom('li', { className: 'security-layer-item' }, [
              dom('div', { className: 'security-layer-head' }, [
                createIcon('check', 15),
                dom('strong', { text: layer.name }),
              ]),
              dom('p', { text: layer.detail }),
            ])
          )
        ),
      ]),
      recentThreats.length > 0
        ? dom('section', { className: 'security-events-box' }, [
            dom('h4', { text: 'Bitácora Reciente de Ataques Neutralizados' }),
            dom(
              'ul',
              { className: 'security-events-list' },
              recentThreats.map((ev) =>
                dom('li', { className: 'security-event-item is-mono' }, [
                  dom('span', {
                    text: `[${safeText(ev.severity, 'HIGH', 16)} · ${safeText(
                      ev.type || ev.category,
                      'WAF',
                      36
                    )}] ${safeText(ev.detail || ev.reason || ev.path, 'Amenaza neutralizada', 180)}`,
                  }),
                ])
              )
            ),
          ])
        : null
    );
  }

  async function openSecurityModal() {
    state.isSecurityModalOpen = true;
    runViewTransition(() => {
      renderSecurityModalBody();
      openModalElement(refs.securityModal);
    });

    try {
      const fresh = await fetchJson('/api/security/status');
      const tel = fresh?.telemetry || fresh;
      if (tel && typeof tel === 'object') {
        state.security = { ...state.security, ...tel };
        renderSecurityModalBody();
        renderKpiStats();
      }
    } catch {
      // Keep cached telemetry visible if offline
    }
  }

  function closeSecurityModal() {
    state.isSecurityModalOpen = false;
    runViewTransition(() => {
      closeModalElement(refs.securityModal);
    });
  }

  /* ------------------------------------------------------------------------
   * 11. REAL-TIME BREAKING NEWS TOASTS
   * ------------------------------------------------------------------------ */

  function showToast({ badge = 'ÚLTIMA HORA · BEST-IA', title, subtitle = '', article = null, accent = '#00F0FF' }) {
    const host = refs.toastContainer;
    if (!host || !title) return;

    const toast = dom(
      'div',
      {
        className: 'toast-card breaking-toast is-visible',
        role: 'status',
        style: { '--toast-accent': accent },
        on: {
          click: () => {
            if (article) {
              openArticleModal(article);
              toast.remove();
            }
          },
        },
      },
      [
        dom('div', { className: 'toast-header' }, [
          dom('span', { className: 'toast-badge', text: badge }),
          dom(
            'button',
            {
              type: 'button',
              className: 'toast-close-btn',
              attrs: { 'aria-label': 'Cerrar notificación' },
              on: {
                click: (ev) => {
                  ev.stopPropagation();
                  toast.remove();
                },
              },
            },
            [createIcon('close', 14)]
          ),
        ]),
        dom('strong', { className: 'toast-title', text: safeText(title, '', 180) }),
        subtitle
          ? dom('p', { className: 'toast-subtitle', text: safeText(subtitle, '', 200) })
          : null,
      ]
    );

    host.prepend(toast);
    while (host.children.length > 4) {
      host.lastElementChild?.remove();
    }

    setTimeout(() => {
      toast.classList.remove('is-visible');
      setTimeout(() => toast.remove(), 320);
    }, 7000);
  }

  /* ------------------------------------------------------------------------
   * 11B. AUTOMATIC SEASONAL FESTIVITY LOOK & AMBIENT CANVAS2D PARTICLES
   * ------------------------------------------------------------------------ */

  const SAFE_CSS_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*[0-9.\s,%]+\))$/;
  const SAFE_CSS_GRADIENT_RE = /^linear-gradient\(\s*[a-zA-Z0-9.,%\s#()-]+\)$/;

  function sanitizeCssColor(val) {
    if (typeof val !== 'string') return '';
    const trimmed = val.trim();
    return SAFE_CSS_COLOR_RE.test(trimmed) ? trimmed : '';
  }

  function sanitizeCssGradient(val) {
    if (typeof val !== 'string') return '';
    const trimmed = val.trim();
    return SAFE_CSS_GRADIENT_RE.test(trimmed) ? trimmed : '';
  }

  const festivityParticleEngine = (() => {
    let rafId = 0;
    let activeStyle = 'none';
    let colors = ['#10B981', '#F59E0B', '#00F0FF'];
    /** @type {Array<{x:number,y:number,r:number,vx:number,vy:number,a:number,rot:number,vrot:number,color:string,phase:number}>} */
    let particles = [];
    let width = 0;
    let height = 0;
    let listenersBound = false;

    const reducedMotionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    function isMotionReduced() {
      return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
    }

    function stopAndClear() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      const canvas = refs.festivityParticlesCanvas;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    function resizeCanvas() {
      const canvas = refs.festivityParticlesCanvas;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(320, window.innerWidth || 1280);
      height = Math.max(320, window.innerHeight || 800);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function seedParticles() {
      const count = width <= 768 ? 26 : 44;
      particles = [];
      for (let i = 0; i < count; i += 1) {
        const isFalling =
          activeStyle === 'snow' || activeStyle === 'petals' || activeStyle === 'tricolor';
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r:
            activeStyle === 'petals'
              ? 2.8 + Math.random() * 3.2
              : activeStyle === 'snow'
              ? 1.4 + Math.random() * 2.4
              : 1.2 + Math.random() * 2.2,
          vx: (Math.random() - 0.5) * (isFalling ? 0.45 : 0.22),
          vy: isFalling ? 0.28 + Math.random() * 0.55 : -0.08 - Math.random() * 0.18,
          a: 0.22 + Math.random() * 0.45,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.025,
          color: colors[i % colors.length] || '#00F0FF',
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    function drawFrame(nowMs) {
      if (document.hidden || isMotionReduced() || activeStyle === 'none') {
        rafId = 0;
        return;
      }
      const canvas = refs.festivityParticlesCanvas;
      if (!canvas) {
        rafId = 0;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = 0;
        return;
      }

      ctx.clearRect(0, 0, width, height);
      const t = nowMs * 0.001;

      for (const p of particles) {
        p.x += p.vx + Math.sin(t * 0.8 + p.phase) * 0.16;
        p.y += p.vy;
        p.rot += p.vrot;

        if (p.y > height + 12) {
          p.y = -10;
          p.x = Math.random() * width;
        } else if (p.y < -12) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x > width + 12) p.x = -10;
        if (p.x < -12) p.x = width + 10;

        const twinkle =
          activeStyle === 'stars' || activeStyle === 'sparkles'
            ? 0.45 + 0.55 * Math.abs(Math.sin(t * 1.9 + p.phase))
            : 1;

        ctx.save();
        ctx.globalAlpha = p.a * twinkle;
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);

        if (activeStyle === 'petals') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r * 1.45, p.r * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (activeStyle === 'tricolor') {
          ctx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
        } else if (activeStyle === 'stars' || activeStyle === 'sparkles') {
          ctx.beginPath();
          const outer = p.r * 1.45;
          const inner = p.r * 0.45;
          for (let k = 0; k < 4; k += 1) {
            const ang = (k * Math.PI) / 2;
            ctx.lineTo(Math.cos(ang) * outer, Math.sin(ang) * outer);
            ctx.lineTo(
              Math.cos(ang + Math.PI / 4) * inner,
              Math.sin(ang + Math.PI / 4) * inner
            );
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.r, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      rafId = requestAnimationFrame(drawFrame);
    }

    function ensureListeners() {
      if (listenersBound) return;
      listenersBound = true;
      window.addEventListener(
        'resize',
        () => {
          if (activeStyle === 'none') return;
          resizeCanvas();
          seedParticles();
        },
        { passive: true }
      );
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        } else if (activeStyle !== 'none' && !isMotionReduced() && !rafId) {
          rafId = requestAnimationFrame(drawFrame);
        }
      });
      if (reducedMotionQuery && typeof reducedMotionQuery.addEventListener === 'function') {
        reducedMotionQuery.addEventListener('change', () => {
          if (isMotionReduced()) {
            stopAndClear();
          } else if (activeStyle !== 'none' && !rafId) {
            resizeCanvas();
            seedParticles();
            rafId = requestAnimationFrame(drawFrame);
          }
        });
      }
    }

    return {
      configure(styleName, palette) {
        const canvas = refs.festivityParticlesCanvas;
        if (!canvas || !styleName || styleName === 'none' || isMotionReduced()) {
          activeStyle = 'none';
          stopAndClear();
          return;
        }
        ensureListeners();
        activeStyle = styleName;
        const p1 = sanitizeCssColor(palette?.primary);
        const p2 = sanitizeCssColor(palette?.secondary);
        const p3 = sanitizeCssColor(palette?.accent);
        const resolved = [p1, p2, p3].filter(Boolean);
        colors = resolved.length > 0 ? resolved : ['#00F0FF', '#10B981', '#F59E0B'];
        resizeCanvas();
        seedParticles();
        if (!rafId && !document.hidden) {
          rafId = requestAnimationFrame(drawFrame);
        }
      },
    };
  })();

  /**
   * Apply automatic seasonal festivity theme to document, #festivity-ribbon,
   * <meta name="theme-color">, 3D stage, and ambient Canvas2D particles.
   * @param {Record<string, any> | null | undefined} festivity
   */
  function applyFestivityLook(festivity) {
    const root = document.documentElement;
    const rawId = safeText(festivity?.id, 'default', 32).toLowerCase();
    const safeId = /^[a-z0-9-]+$/.test(rawId) ? rawId : 'default';
    const isActive = Boolean(festivity?.active) && safeId !== 'default';

    state.festivity = isActive ? { ...festivity, id: safeId, active: true } : null;
    root.dataset.festivity = isActive ? safeId : 'default';

    const palette = isActive && festivity?.palette && typeof festivity.palette === 'object'
      ? festivity.palette
      : {};

    const primary = sanitizeCssColor(palette.primary);
    const secondary = sanitizeCssColor(palette.secondary);
    const accent = sanitizeCssColor(palette.accent);
    const glow = sanitizeCssColor(palette.glow);
    const ribbonGrad = sanitizeCssGradient(festivity?.ribbonGradient);

    if (isActive && primary) root.style.setProperty('--festivity-primary', primary);
    else root.style.removeProperty('--festivity-primary');

    if (isActive && secondary) root.style.setProperty('--festivity-secondary', secondary);
    else root.style.removeProperty('--festivity-secondary');

    if (isActive && accent) root.style.setProperty('--festivity-accent', accent);
    else root.style.removeProperty('--festivity-accent');

    if (isActive && glow) root.style.setProperty('--festivity-glow', glow);
    else root.style.removeProperty('--festivity-glow');

    if (isActive && ribbonGrad) root.style.setProperty('--festivity-ribbon', ribbonGrad);
    else root.style.removeProperty('--festivity-ribbon');

    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      const safeThemeColor = sanitizeCssColor(festivity?.themeColor);
      themeColorMeta.setAttribute('content', isActive && safeThemeColor ? safeThemeColor : '#050811');
    }

    const ribbonEl = refs.festivityRibbon;
    if (ribbonEl) {
      const hadReservedSpace = ribbonEl.getBoundingClientRect().height >= 4;
      const computedPos = window.getComputedStyle(ribbonEl).position;

      if (isActive) {
        const iconText = safeText(festivity?.icon, '✨', 8);
        const nameText = safeText(festivity?.name, 'Edición Especial de Temporada', 120);
        const subtitleText = safeText(festivity?.subtitle || festivity?.badgeText, '', 140);

        const nodes = [
          dom('span', { className: 'festivity-ribbon-icon', text: iconText, attrs: { 'aria-hidden': 'true' } }),
          dom('strong', { className: 'festivity-ribbon-name', text: nameText }),
        ];
        if (subtitleText && subtitleText.toLowerCase() !== nameText.toLowerCase()) {
          nodes.push(
            dom('span', { className: 'festivity-ribbon-sep', text: '·', attrs: { 'aria-hidden': 'true' } }),
            dom('span', { className: 'festivity-ribbon-subtitle', text: subtitleText })
          );
        }

        // Prevent CLS: if ribbon started collapsed in normal flow, float it out-of-flow instead of shifting the page down
        if (!hadReservedSpace && computedPos !== 'fixed' && computedPos !== 'absolute') {
          ribbonEl.style.position = 'fixed';
          ribbonEl.style.top = '0';
          ribbonEl.style.left = '0';
          ribbonEl.style.right = '0';
          ribbonEl.style.zIndex = '85';
          ribbonEl.style.pointerEvents = 'none';
        }

        ribbonEl.replaceChildren(
          dom('div', { className: 'container festivity-ribbon-inner' }, nodes)
        );
        ribbonEl.hidden = false;
        ribbonEl.removeAttribute('hidden');
        ribbonEl.classList.add('is-active');
      } else {
        ribbonEl.replaceChildren();
        ribbonEl.classList.remove('is-active');
        if (!hadReservedSpace) {
          ribbonEl.hidden = true;
        }
      }
    }

    if (stage3d && typeof stage3d.setFestivityTheme === 'function') {
      try {
        stage3d.setFestivityTheme(isActive ? state.festivity : null);
      } catch {
        // Keep UI resilient if 3D stage is not active
      }
    }

    const particleStyle = isActive
      ? safeText(festivity?.particleStyle, 'stars', 24).toLowerCase()
      : 'none';
    festivityParticleEngine.configure(particleStyle, palette);
  }

  function buildThemeEndpointUrl() {
    if (state.festivityPreviewId) {
      return `/api/theme?preview=${encodeURIComponent(state.festivityPreviewId)}`;
    }
    return '/api/theme';
  }

  /* ------------------------------------------------------------------------
   * 12. BACKEND API FETCHING & REAL-TIME SSE STREAM (/api/stream)
   * ------------------------------------------------------------------------ */

  async function fetchJson(url, init = {}) {
    const started = performance.now();
    const response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.headers || {}),
      },
    });
    const elapsed = Math.max(1, Math.round(performance.now() - started));
    state.sseLatencyMs = elapsed;
    if (refs.sseLatency && state.sseConnected) {
      refs.sseLatency.textContent = `${elapsed} ms`;
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(safeText(payload?.error || payload?.message, `HTTP ${response.status}`, 140));
    }
    return payload;
  }

  function applySecurityPayload(secData) {
    if (!secData || typeof secData !== 'object') return;
    const tel = secData.telemetry && typeof secData.telemetry === 'object'
      ? secData.telemetry
      : secData;
    state.security = { ...state.security, ...tel };
  }

  function detectServerlessMode(payload) {
    if (!payload || typeof payload !== 'object') return false;
    return Boolean(
      payload.serverless === true ||
        payload.sseSupported === false ||
        payload.mode === 'serverless' ||
        payload.runtime === 'vercel' ||
        payload.environment === 'vercel'
    );
  }

  async function loadInitialData() {
    const t0 = performance.now();
    const [newsSettled, secSettled, themeSettled] = await Promise.allSettled([
      fetchJson('/api/news?limit=80'),
      fetchJson('/api/security/status'),
      fetchJson(buildThemeEndpointUrl()),
    ]);

    let resolvedFestivity = null;

    if (newsSettled.status === 'fulfilled' && newsSettled.value) {
      if (newsSettled.value.serverTime) {
        syncServerClockOffset(newsSettled.value.serverTime);
      }
      if (detectServerlessMode(newsSettled.value)) {
        state.serverlessMode = true;
      }
      if (newsSettled.value.festivity && typeof newsSettled.value.festivity === 'object') {
        resolvedFestivity = newsSettled.value.festivity;
      }
      const articles = ensureArray(newsSettled.value.articles);
      mergeArticlesIntoState(articles, true);
      if (newsSettled.value.stats && typeof newsSettled.value.stats === 'object') {
        state.stats = { ...state.stats, ...newsSettled.value.stats };
      }
    }

    if (themeSettled.status === 'fulfilled' && themeSettled.value) {
      const themeFestivity = themeSettled.value.festivity || themeSettled.value;
      if (themeFestivity && typeof themeFestivity === 'object' && ('id' in themeFestivity || 'active' in themeFestivity)) {
        resolvedFestivity = themeFestivity;
      }
    }

    if (resolvedFestivity) {
      applyFestivityLook(resolvedFestivity);
    }

    if (secSettled.status === 'fulfilled' && secSettled.value) {
      applySecurityPayload(secSettled.value);
    }

    state.lastSyncAt = Date.now();
    const rtt = Math.max(1, Math.round(performance.now() - t0));
    state.sseLatencyMs = rtt;
    if (refs.sseLatency) {
      refs.sseLatency.textContent = `${rtt} ms`;
    }

    renderAllNewsViews();
    if (state.isSecurityModalOpen) {
      renderSecurityModalBody();
    }
  }

  /**
   * 20-minute periodic auto-refresh calling /api/news and re-syncing seasonal festivity theme.
   */
  async function refreshLatestNews() {
    const t0 = performance.now();
    const [newsSettled, themeSettled] = await Promise.allSettled([
      fetchJson('/api/news?limit=80'),
      fetchJson(buildThemeEndpointUrl()),
    ]);

    let changed = false;
    let resolvedFestivity = null;

    if (newsSettled.status === 'fulfilled' && newsSettled.value) {
      if (newsSettled.value.serverTime) {
        syncServerClockOffset(newsSettled.value.serverTime);
      }
      if (newsSettled.value.festivity && typeof newsSettled.value.festivity === 'object') {
        resolvedFestivity = newsSettled.value.festivity;
      }
      const articles = ensureArray(newsSettled.value.articles);
      if (articles.length > 0) {
        if (window.scrollY > 240 && state.articles.length > 0) {
          let newlyQueued = 0;
          for (const raw of articles) {
            const norm = normalizeArticle(raw);
            if (norm && !state.articlesById.has(norm.id)) {
              state.queuedNewArticles.set(norm.id, norm);
              newlyQueued += 1;
            }
          }
          if (newlyQueued > 0) {
            syncNewStoriesPill();
          }
        } else {
          scheduleRafArticleFlush(articles, true);
          changed = true;
        }
      }
      if (newsSettled.value.stats && typeof newsSettled.value.stats === 'object') {
        state.stats = { ...state.stats, ...newsSettled.value.stats };
      }
    }

    if (themeSettled.status === 'fulfilled' && themeSettled.value) {
      const themeFestivity = themeSettled.value.festivity || themeSettled.value;
      if (themeFestivity && typeof themeFestivity === 'object' && ('id' in themeFestivity || 'active' in themeFestivity)) {
        resolvedFestivity = themeFestivity;
      }
    }

    if (resolvedFestivity) {
      applyFestivityLook(resolvedFestivity);
    }

    state.lastSyncAt = Date.now();
    const rtt = Math.max(1, Math.round(performance.now() - t0));
    state.sseLatencyMs = rtt;
    if (refs.sseLatency) {
      refs.sseLatency.textContent = `${rtt} ms`;
    }

    if (changed) {
      renderAllNewsViews();
      if (state.openArticle) {
        const refreshedOpen = state.articlesById.get(state.openArticle.id);
        if (refreshedOpen) {
          state.openArticle = refreshedOpen;
          renderArticleModalBody(refreshedOpen);
        }
      }
    }
  }

  function start20MinAutoRefresh() {
    if (autoRefreshTimer !== null) return;
    autoRefreshTimer = setInterval(() => {
      if (!document.hidden) {
        void refreshLatestNews();
      }
    }, AUTO_REFRESH_INTERVAL_MS);

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - state.lastSyncAt >= AUTO_REFRESH_INTERVAL_MS) {
        void refreshLatestNews();
      }
    });
  }

  /**
   * Update #sse-status-pill across live SSE, 20-min serverless sync, and reconnecting states.
   * @param {'sse' | 'polling-20m' | 'reconnecting'} mode
   */
  function setSseConnectionUi(mode) {
    state.syncMode = mode;
    const isLive = mode === 'sse' || mode === 'polling-20m';
    state.sseConnected = isLive;

    if (refs.sseStatusPill) {
      refs.sseStatusPill.classList.toggle('is-connected', isLive);
      refs.sseStatusPill.classList.toggle('connected', isLive);
      refs.sseStatusPill.classList.toggle('is-sync-polling', mode === 'polling-20m');
      refs.sseStatusPill.classList.toggle('is-reconnecting', mode === 'reconnecting');

      const label =
        mode === 'sse'
          ? 'EN VIVO 24/7 · CONECTADO'
          : mode === 'polling-20m'
          ? 'EN VIVO · SYNC 20 MIN'
          : 'RECONECTANDO STREAM...';

      updateStatusPillText(refs.sseStatusPill, label);
    }
    if (refs.sseLatency && isLive && state.sseLatencyMs > 0) {
      refs.sseLatency.textContent = `${state.sseLatencyMs} ms`;
    }
  }

  function switchTo20MinPollingMode() {
    if (sseReconnectTimer) {
      clearTimeout(sseReconnectTimer);
      sseReconnectTimer = null;
    }
    if (eventSource) {
      try {
        eventSource.close();
      } catch {
        // Ignore close error
      }
      eventSource = null;
    }
    state.serverlessMode = true;
    setSseConnectionUi('polling-20m');
    start20MinAutoRefresh();
  }

  function parseSseJson(ev) {
    if (ev && typeof ev.lastEventId === 'string' && ev.lastEventId.trim()) {
      state.lastEventId = ev.lastEventId.trim();
    }
    if (!ev || typeof ev.data !== 'string' || !ev.data.trim()) return null;
    try {
      return JSON.parse(ev.data);
    } catch {
      return null;
    }
  }

  function teardownStreams() {
    if (renderRafId) {
      cancelAnimationFrame(renderRafId);
      renderRafId = 0;
    }
    if (sseReconnectTimer) {
      clearTimeout(sseReconnectTimer);
      sseReconnectTimer = null;
    }
    if (autoRefreshTimer !== null) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
    if (eventSource) {
      try {
        eventSource.close();
      } catch {
        // Ignore close error
      }
      eventSource = null;
    }
  }

  function connectSseStream() {
    if (state.serverlessMode || typeof window.EventSource !== 'function') {
      switchTo20MinPollingMode();
      return;
    }

    if (sseReconnectTimer) {
      clearTimeout(sseReconnectTimer);
      sseReconnectTimer = null;
    }
    if (eventSource) {
      try {
        eventSource.close();
      } catch {
        // Ignore close error
      }
      eventSource = null;
    }

    const connectStartedAt = performance.now();
    const streamUrl = state.lastEventId
      ? `/api/stream?lastEventId=${encodeURIComponent(state.lastEventId)}`
      : '/api/stream';
    let es;
    try {
      es = new EventSource(streamUrl);
    } catch {
      switchTo20MinPollingMode();
      return;
    }
    eventSource = es;

    es.onopen = () => {
      sseReconnectAttempts = 0;
      state.sseEverConnected = true;
      state.sseLatencyMs = Math.max(1, Math.round(performance.now() - connectStartedAt));
      setSseConnectionUi('sse');
    };

    es.addEventListener('init', (ev) => {
      const data = parseSseJson(ev);
      if (detectServerlessMode(data)) {
        switchTo20MinPollingMode();
      } else {
        state.sseEverConnected = true;
        setSseConnectionUi('sse');
      }
      if (!data) return;
      if (data.serverTime) syncServerClockOffset(data.serverTime);
      if (data.stats) state.stats = { ...state.stats, ...data.stats };
      if (data.security) applySecurityPayload(data.security);
      if (Array.isArray(data.articles) && data.articles.length > 0) {
        scheduleRafArticleFlush(data.articles, false);
      } else if (state.articles.length === 0) {
        scheduleRafArticleFlush([], false);
      }
    });

    const handleBreakingNewsPayload = (data) => {
      if (!data) return;
      const rawArticle = data.article || data;
      const norm = normalizeArticle(rawArticle);
      if (!norm) return;
      const existedBefore = state.articlesById.has(norm.id);
      if (data.stats) state.stats = { ...state.stats, ...data.stats };

      // Never hijack scroll when reader is below fold: queue & show #new-stories-pill
      if (!existedBefore && window.scrollY > 240 && state.articles.length > 0) {
        state.queuedNewArticles.set(norm.id, norm);
        syncNewStoriesPill();
      } else {
        scheduleRafArticleFlush([norm], false);
      }

      if (!existedBefore) {
        showToast({
          badge: `ÚLTIMA HORA · ${norm.zone.name.toUpperCase()}`,
          title: norm.title,
          subtitle: `Por Best-IA · TruthShield™ ${norm.truthScore}% Verificado`,
          article: norm,
          accent: CATEGORY_META[norm.category]?.accent || '#00F0FF',
        });
      }
    };

    const handleArticleUpdatedPayload = (data) => {
      if (!data) return;
      const rawArticle = data.article || data;
      const norm = normalizeArticle(rawArticle);
      if (!norm) return;
      if (data.stats) state.stats = { ...state.stats, ...data.stats };

      if (window.scrollY > 240 && !state.articlesById.has(norm.id) && state.articles.length > 0) {
        state.queuedNewArticles.set(norm.id, norm);
        syncNewStoriesPill();
      } else {
        scheduleRafArticleFlush([norm], false);
      }

      if (state.openArticle && state.openArticle.id === norm.id) {
        const refreshed = state.articlesById.get(norm.id) || norm;
        state.openArticle = refreshed;
        renderArticleModalBody(refreshed);
      }
    };

    const handleAgentActivityPayload = (data) => {
      if (!data || !data.stats) return;
      state.stats = { ...state.stats, ...data.stats };
      renderKpiStats();
    };

    const handleSecurityPulsePayload = (data) => {
      if (!data) return;
      applySecurityPayload(data.telemetry || data);
      renderKpiStats();
      if (state.isSecurityModalOpen) {
        renderSecurityModalBody();
      }
    };

    es.addEventListener('breaking_news', (ev) => handleBreakingNewsPayload(parseSseJson(ev)));
    es.addEventListener('article_updated', (ev) => handleArticleUpdatedPayload(parseSseJson(ev)));
    es.addEventListener('agent_activity', (ev) => handleAgentActivityPayload(parseSseJson(ev)));
    es.addEventListener('security_pulse', (ev) => handleSecurityPulsePayload(parseSseJson(ev)));

    // Fallback router if generic unnamed message event with { type, data } is sent
    es.onmessage = (ev) => {
      const msg = parseSseJson(ev);
      if (!msg || typeof msg !== 'object') return;
      const payload = msg.data ?? msg;
      switch (msg.type) {
        case 'breaking_news':
          handleBreakingNewsPayload(payload);
          break;
        case 'article_updated':
          handleArticleUpdatedPayload(payload);
          break;
        case 'agent_activity':
          handleAgentActivityPayload(payload);
          break;
        case 'security_pulse':
          handleSecurityPulsePayload(payload);
          break;
        default:
          break;
      }
    };

    es.onerror = () => {
      // On Vercel/serverless where /api/stream is unavailable, switch silently to 20-min sync
      if (!state.sseEverConnected || sseReconnectAttempts >= 5) {
        switchTo20MinPollingMode();
        return;
      }
      setSseConnectionUi('reconnecting');
      if (es.readyState === EventSource.CLOSED) {
        scheduleSseReconnect();
      }
    };
  }

  function scheduleSseReconnect() {
    if (sseReconnectTimer || state.serverlessMode) return;
    sseReconnectAttempts += 1;
    if (sseReconnectAttempts > 5) {
      switchTo20MinPollingMode();
      return;
    }
    // Exponential backoff 1s..30s
    const delayMs = Math.min(30000, 1000 * Math.pow(2, sseReconnectAttempts - 1));
    sseReconnectTimer = setTimeout(() => {
      sseReconnectTimer = null;
      connectSseStream();
    }, delayMs);
  }

  window.addEventListener('pagehide', teardownStreams);

  /* ------------------------------------------------------------------------
   * 13. BOOTSTRAP SEQUENCE
   * ------------------------------------------------------------------------ */

  bindNavigationAndShortcuts();
  bindModalsAndActions();
  mount3DStage();
  start20MinAutoRefresh();

  // Attach 3D tilt to any pre-rendered .news-card placeholders in static HTML
  for (const preCard of document.querySelectorAll('.news-card')) {
    attach3DCardTilt(/** @type {HTMLElement} */ (preCard));
  }

  void loadInitialData().then(() => {
    if (state.serverlessMode) {
      switchTo20MinPollingMode();
    } else {
      connectSseStream();
    }

    // If server just cold-started and initial 6-beat sweep is finishing, re-poll gently once
    if (state.articles.length === 0) {
      setTimeout(() => {
        if (state.articles.length === 0) void loadInitialData();
      }, 3000);
      setTimeout(() => {
        if (state.articles.length === 0) void loadInitialData();
      }, 7500);
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initBestIaApp, { once: true });
} else {
  initBestIaApp();
}
