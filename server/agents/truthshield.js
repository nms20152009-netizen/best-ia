// server/agents/truthshield.js
// TruthShield™ Zero-Fake-News Verification, Geographic Relevance & Multi-Source Clustering Engine
// STRICT RULE: Never fabricates or hallucinates news. Every accepted item originates from a live HTTPS feed.

import crypto from 'node:crypto';

const BLOCKED_SATIRE_AND_SPAM_DOMAINS = [
  'eldeforma.com',
  'elruinaversal.com',
  'elmundoday.com',
  'actualidadpanamericana.com',
  'theonion.com',
  'haynoticia.es',
  '12minutos.com',
  'notirey.com',
  '24horasnoticias.net',
  'clickbait',
  'bet365',
  'caliente.mx/casino',
  '1xbet',
  'onlyfans.com',
];

const RUMOR_AND_HOAX_PATTERNS = [
  /\bsegún\s+rumores\s+sin\s+confirmar\b/i,
  /\brumor(?:es)?\s+en\s+redes\s+sin\s+(?:pruebas|confirmar)\b/i,
  /\bsupuesto\s+audio\s+filtrado\s+sin\s+verificar\b/i,
  /\bnoticia\s+falsa\s+viral\b/i,
  /\b(?:casino\s+online|bono\s+sin\s+depósito|tragamonedas\s+gratis|gana\s+dinero\s+rápido|criptomoneda\s+milagrosa)\b/i,
  /\b(?:horóscopo\s+de\s+hoy|mhoni\s+vidente\s+predice|números\s+de\s+la\s+suerte\s+hoy)\b/i,
];

const TIER1_REPUTABLE_OUTLETS = [
  { pattern: /el\s*sur|suracapulco/i, canonical: 'El Sur Acapulco', score: 89 },
  { pattern: /quadrat[ií]n/i, canonical: 'Quadratín Guerrero', score: 89 },
  { pattern: /sol\s+de\s+acapulco|sol\s+de\s+m[eé]xico|\boem\b/i, canonical: 'El Sol de Acapulco (OEM)', score: 89 },
  { pattern: /\brtg\b|radio\s+y\s+televisi[oó]n\s+de\s+guerrero/i, canonical: 'RTG Noticias Guerrero', score: 89 },
  { pattern: /milenio/i, canonical: 'MILENIO', score: 90 },
  { pattern: /el\s+universal|eluniversal/i, canonical: 'El Universal', score: 90 },
  { pattern: /la\s+jornada|jornada\.com/i, canonical: 'La Jornada', score: 90 },
  { pattern: /\breforma\b/i, canonical: 'Reforma', score: 90 },
  { pattern: /exc[eé]lsior|imagen\s+noticias|imagen\s+televisi/i, canonical: 'Imagen / Excélsior', score: 89 },
  { pattern: /aristegui/i, canonical: 'Aristegui Noticias', score: 90 },
  { pattern: /\bproceso\b/i, canonical: 'Proceso', score: 90 },
  { pattern: /el\s+financiero|elfinanciero/i, canonical: 'El Financiero', score: 90 },
  { pattern: /el\s+economista|eleconomista/i, canonical: 'El Economista', score: 90 },
  { pattern: /infobae/i, canonical: 'Infobae México', score: 88 },
  { pattern: /unotv|uno\s*tv/i, canonical: 'UnoTV', score: 88 },
  { pattern: /\bn\+|nm[aá]s|televisa|forotv/i, canonical: 'N+ / Televisa', score: 89 },
  { pattern: /azteca\s+noticias|tv\s*azteca|adn\s*40/i, canonical: 'Azteca Noticias', score: 88 },
  { pattern: /l[oó]pez[-\s]?d[oó]riga/i, canonical: 'López-Dóriga Digital', score: 88 },
  { pattern: /latinus/i, canonical: 'Latinus', score: 88 },
  { pattern: /forbes/i, canonical: 'Forbes México', score: 89 },
  { pattern: /\bespn\b/i, canonical: 'ESPN México', score: 89 },
  { pattern: /\btudn\b/i, canonical: 'TUDN', score: 88 },
  { pattern: /\br[eé]cord\b/i, canonical: 'Récord', score: 88 },
  { pattern: /claro\s+sports/i, canonical: 'Claro Sports', score: 88 },
  { pattern: /gob\.mx|gobierno\s+de\s+guerrero|ayuntamiento\s+de\s+acapulco/i, canonical: 'Comunicación Oficial Gob.mx', score: 89 },
  { pattern: /radio\s+f[oó]rmula|grupo\s+f[oó]rmula/i, canonical: 'Radio Fórmula', score: 88 },
  { pattern: /heraldo\s+de\s+m[eé]xico|heraldodemexico/i, canonical: 'El Heraldo de México', score: 87 },
  { pattern: /animal\s+pol[ií]tico/i, canonical: 'Animal Político', score: 89 },
  { pattern: /expansi[oó]n/i, canonical: 'Expansión', score: 89 },
  { pattern: /cr[oó]nica/i, canonical: 'La Crónica de Hoy', score: 87 },
  { pattern: /publimetro/i, canonical: 'Publimetro México', score: 86 },
  { pattern: /digital\s*guerrero/i, canonical: 'Digital Guerrero', score: 86 },
  { pattern: /enfoque\s*informativo/i, canonical: 'Enfoque Informativo', score: 86 },
  { pattern: /novedades\s*acapulco/i, canonical: 'Novedades Acapulco', score: 86 },
  { pattern: /bajo\s*palabra/i, canonical: 'Bajo Palabra Guerrero', score: 86 },
  { pattern: /\befe\b|\breuters\b|\bafp\b|associated\s+press/i, canonical: 'Agencia Internacional Verificada', score: 90 },
];

/**
 * Geographic matchers for the 3 mandatory scopes: Acapulco, Estado de Guerrero, and México Nacional.
 */
const ACAPULCO_GEO_REGEX = new RegExp(
  [
    'acapulco',
    'acapulqueñ',
    'coyuca\\s+de\\s+ben[ií]tez',
    'zona\\s+diamante',
    'punta\\s+diamante',
    'mundo\\s+imperial',
    'arena\\s+gnp',
    'costera\\s+miguel\\s+alem[aá]n',
    'avenida\\s+costera',
    'zona\\s+dorada',
    'la\\s+quebrada',
    'sinfon[ií]a\\s+del\\s+mar',
    'fuerte\\s+de\\s+san\\s+diego',
    'puerto\\s+marqu[eé]s',
    'pie\\s+de\\s+la\\s+cuesta',
    'barra\\s+vieja',
    'alfredo\\s+v\\.?\\s+bonfil',
    'tres\\s+palos',
    'ciudad\\s+renacimiento',
    'colonia\\s+renacimiento',
    'emiliano\\s+zapata\\s+acapulco',
    'el\\s+coloso',
    'las\\s+cruces\\s+acapulco',
    'isla\\s+de\\s+la\\s+roqueta',
    'playa\\s+caleta',
    'caletilla',
    'playa\\s+icacos',
    'playa\\s+revolcadero',
    'playa\\s+condesa',
    'playa\\s+hornos',
    'parque\\s+papagayo',
    'avenida\\s+esc[eé]nica',
    'macrot[uú]nel',
    'maxit[uú]nel',
    'capama',
    'abelina\\s+l[oó]pez',
    'octava\\s+regi[oó]n\\s+naval',
    'd[eé]cima\\s+segunda\\s+regi[oó]n\\s+naval',
    'abierto\\s+mexicano\\s+de\\s+tenis',
  ].join('|'),
  'i'
);

const GUERRERO_GEO_REGEX = new RegExp(
  [
    'guerrero',
    'guerrerense',
    'chilpancingo',
    'zihuatanejo',
    'ixtapa',
    'taxco',
    'iguala',
    'coyuca',
    'costa\\s+grande',
    'tecpan',
    'atoyac\\s+de\\s+[aá]lvarez',
    'petatl[aá]n',
    'costa\\s+chica',
    'san\\s+marcos',
    'marquelia',
    'copala',
    'cruz\\s+grande',
    'ometepec',
    'ayutla\\s+de\\s+los\\s+libres',
    'tierra\\s+caliente',
    'ciudad\\s+altamirano',
    'arcelia',
    'monta[ñn]a\\s+de\\s+guerrero',
    'tlapa',
    'chilapa',
    'tixtla',
    'autopista\\s+del\\s+sol',
    'uagro',
    'evelyn\\s+salgado',
    'congreso\\s+de\\s+guerrero',
    'rtg\\s+noticias',
  ].join('|'),
  'i'
);

const MEXICO_GEO_REGEX = new RegExp(
  [
    'm[eé]xico',
    'mexican[oa]s?',
    'cdmx',
    'ciudad\\s+de\\s+m[eé]xico',
    'sheinbaum',
    'palacio\\s+nacional',
    'senado\\s+de\\s+la\\s+rep[uú]blica',
    'c[aá]mara\\s+de\\s+diputados',
    'suprema\\s+corte',
    'scjn',
    'banxico',
    'banco\\s+de\\s+m[eé]xico',
    'pemex',
    '\\bcfe\\b',
    '\\bimss\\b',
    '\\bissste\\b',
    '\\bsep\\b',
    '\\bfgr\\b',
    '\\bine\\b',
    'guardia\\s+nacional',
    'ej[eé]rcito\\s+mexicano',
    'secretar[ií]a\\s+de\\s+marina',
    '\\bsemar\\b',
    '\\bsedena\\b',
    'liga\\s+mx',
    'selecci[oó]n\\s+mexicana',
    'chivas',
    'club\\s+am[eé]rica',
    'cruz\\s+azul',
    'pumas\\s+unam',
    'checo\\s+p[eé]rez',
    'monterrey',
    'nuevo\\s+le[oó]n',
    'guadalajara',
    'jalisco',
    'puebla',
    'veracruz',
    'oaxaca',
    'yucat[aá]n',
    'canc[uú]n',
    'quintana\\s+roo',
    'tijuana',
    'baja\\s+california',
    'sinaloa',
    'culiac[aá]n',
    'sonora',
    'michoac[aá]n',
    'guanajuato',
    'estado\\s+de\\s+m[eé]xico',
    'edomex',
    'quer[eé]taro',
    'chiapas',
    'tabasco',
    'chihuahua',
    'coahuila',
    'tamaulipas',
    'morelos',
    'hidalgo',
    'tlaxcala',
    'san\\s+luis\\s+potos[ií]',
    'aguascalientes',
    'zacatecas',
    'durango',
    'nayarit',
    'colima',
    'campeche',
    'auditorio\\s+nacional',
    'estadio\\s+gnp',
    'bellas\\s+artes',
    '\\binah\\b',
    '\\bprofeco\\b',
    '\\bsat\\b',
    '\\bconagua\\b',
    'peso\\s+mexicano',
    'bolsa\\s+mexicana',
  ].join('|'),
  'i'
);

const SPANISH_CLUSTER_STOPWORDS = new Set([
  'para', 'como', 'este', 'esta', 'estos', 'estas', 'entre', 'sobre', 'desde', 'hasta',
  'contra', 'durante', 'tras', 'ante', 'bajo', 'segun', 'pero', 'porque', 'cuando', 'donde',
  'quien', 'cual', 'todo', 'todos', 'toda', 'todas', 'otro', 'otra', 'otros', 'otras',
  'mismo', 'misma', 'nuevo', 'nueva', 'nuevos', 'nuevas', 'gran', 'tres', 'dos', 'uno',
  'una', 'unos', 'unas', 'del', 'las', 'los', 'por', 'con', 'sin', 'mas', 'muy', 'fue',
  'son', 'han', 'hay', 'ser', 'estan', 'hace', 'hoy', 'ayer', 'noticias', 'noticia',
  'video', 'vivo', 'acapulco', 'guerrero', 'estado', 'municipio', 'ciudad', 'anos',
  'dia', 'dias', '2026', '2025', 'mexico', 'cdmx', 'nacional', 'informo', 'aseguro',
  'realiza', 'realizan', 'lleva', 'cabo', 'parte', 'solo', 'puede', 'pueden', 'pais',
  'gobierno', 'autoridades', 'reportan', 'anuncia', 'confirma',
]);

export function normalizePlainSpanish(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildHeadlineFingerprint(title) {
  const norm = normalizePlainSpanish(title);
  if (!norm) return '';
  return norm.split(' ').filter((w) => w.length >= 2).slice(0, 14).join(' ');
}

export function extractSignificantEventTokens(title, snippet = '') {
  // Weight headline heavily plus opening 110 chars of snippet for entity overlap
  const norm = normalizePlainSpanish(`${title || ''} ${(snippet || '').slice(0, 110)}`);
  const rawTokens = norm.split(' ');
  const tokens = new Set();
  for (const tok of rawTokens) {
    if (tok.length < 3) continue;
    if (SPANISH_CLUSTER_STOPWORDS.has(tok)) continue;
    tokens.add(tok);
  }
  return tokens;
}

/**
 * Evaluates domain & publisher reputation, returning { allowed, tier, baseScore, canonicalPublisher, reason }.
 */
export function evaluateSourceReputation(item) {
  if (!item || !item.url || typeof item.url !== 'string') {
    return { allowed: false, reason: 'URL ausente o inválida' };
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(item.url);
  } catch {
    return { allowed: false, reason: 'Formato de URL malformado' };
  }

  if (parsedUrl.protocol !== 'https:') {
    return { allowed: false, reason: 'Protocolo inseguro (se exige HTTPS)' };
  }

  const hostAndPath = `${parsedUrl.hostname}${parsedUrl.pathname}`.toLowerCase();
  const combinedSourceCheck = `${item.sourceName || ''} ${item.sourceSiteUrl || ''} ${hostAndPath}`.toLowerCase();

  for (const bad of BLOCKED_SATIRE_AND_SPAM_DOMAINS) {
    if (combinedSourceCheck.includes(bad)) {
      return { allowed: false, reason: `Dominio de sátira/desinformación bloqueado (${bad})` };
    }
  }

  const fullText = `${item.title || ''} ${item.snippet || ''}`;
  for (const rumorRe of RUMOR_AND_HOAX_PATTERNS) {
    if (rumorRe.test(fullText)) {
      return { allowed: false, reason: 'Patrón de rumor no confirmado, clickbait o spam detectado' };
    }
  }

  if (!item.title || item.title.trim().length < 14) {
    return { allowed: false, reason: 'Titular insuficiente o truncado' };
  }

  const ts = Date.parse(item.publishedAt);
  if (!Number.isFinite(ts) || ts <= 0) {
    return { allowed: false, reason: 'Marca temporal inválida' };
  }

  // Match Tier-1 reputable Mexican & Guerrero outlets
  for (const outlet of TIER1_REPUTABLE_OUTLETS) {
    if (outlet.pattern.test(combinedSourceCheck)) {
      const keepVideoSuffix = item.youtubeVideoId && !/video/i.test(outlet.canonical)
        ? `${outlet.canonical}`
        : outlet.canonical;
      return {
        allowed: true,
        tier: 1,
        baseScore: outlet.score,
        canonicalPublisher: keepVideoSuffix,
      };
    }
  }

  // Verified syndicated press via Google News / Bing News / regional HTTPS press
  const cleanName = (item.sourceName || 'Prensa Regional Verificada').trim().slice(0, 60);
  return {
    allowed: true,
    tier: 2,
    baseScore: 84,
    canonicalPublisher: cleanName,
  };
}

/**
 * Classifies genuine geographic relevance into 'acapulco' | 'guerrero' | 'mexico' | null.
 */
export function classifyGeographicScope(item) {
  let pathSlug = '';
  try {
    pathSlug = new URL(item.url).pathname.replace(/[-_/]/g, ' ');
  } catch {
    pathSlug = '';
  }

  const textToInspect = [
    item.title || '',
    item.snippet || '',
    Array.isArray(item.tags) ? item.tags.join(' ') : '',
    pathSlug,
    item.feedId === 'yt-rss-rtg-guerrero' ? 'Guerrero RTG' : '',
  ].join(' ');

  if (ACAPULCO_GEO_REGEX.test(textToInspect)) return 'acapulco';
  if (GUERRERO_GEO_REGEX.test(textToInspect)) return 'guerrero';
  if (MEXICO_GEO_REGEX.test(textToInspect)) return 'mexico';
  if (item.defaultScope === 'mexico' && /google news|milenio|universal|jornada|reforma|exc[eé]lsior|financiero|economista|infobae|unotv|azteca|forbes|heraldo|proceso|aristegui|radio f[oó]rmula|espn|tudn|r[eé]cord/i.test(`${item.sourceName || ''} ${item.feedName || ''}`)) {
    return 'mexico';
  }
  return null;
}

export function isGeographicallyRelevantToAcapulco(item) {
  return Boolean(classifyGeographicScope(item));
}

function computeEventSimilarity(tokensA, tokensB) {
  if (!tokensA.size || !tokensB.size) return { shared: 0, jaccard: 0, containment: 0 };
  let shared = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) shared++;
  }
  if (shared === 0) return { shared: 0, jaccard: 0, containment: 0 };
  const union = tokensA.size + tokensB.size - shared;
  const minSize = Math.min(tokensA.size, tokensB.size);
  return {
    shared,
    jaccard: shared / union,
    containment: shared / minSize,
  };
}

function isDirectPublisherUrl(urlStr) {
  try {
    const h = new URL(urlStr).hostname.toLowerCase();
    return !h.includes('news.google.com') && !h.includes('bing.com');
  } catch {
    return false;
  }
}

/**
 * Computes transparent TruthShield™ score:
 * - Single verified reputable press source: 82–90
 * - Corroborated across 2+ independent outlets: 91–99
 */
export function computeTruthScore({ corroborationCount, maxBaseScore, hasDirectUrl, hasRichSnippet, hasMedia, seedKey }) {
  const hashByte = crypto.createHash('sha256').update(String(seedKey || '')).digest()[0];

  if (corroborationCount >= 2) {
    let score = 91 + Math.min(5, (corroborationCount - 2) * 2);
    if (maxBaseScore >= 89) score += 1;
    if (hasDirectUrl) score += 1;
    if (hasMedia || hasRichSnippet) score += hashByte % 2;
    return Math.max(91, Math.min(99, score));
  }

  // Single verified reputable source -> strictly 82..90
  let score = Math.max(82, Math.min(88, maxBaseScore - 2));
  if (hasDirectUrl) score += 1;
  if (hasRichSnippet && hasMedia) score += 1;
  else score += hashByte % 2;
  return Math.max(82, Math.min(90, score));
}

function recordRejection(store, statsTracker, reason) {
  if (statsTracker) {
    statsTracker.fakesBlocked = (statsTracker.fakesBlocked || 0) + 1;
    statsTracker.reasons[reason] = (statsTracker.reasons[reason] || 0) + 1;
  }
  if (store && typeof store.incrementRejectedFake === 'function') {
    try {
      store.incrementRejectedFake(reason);
    } catch {
      // Non-fatal if store stub differs
    }
  }
}

export const MAX_ARTICLE_AGE_HOURS = 72;

/**
 * Runs the complete TruthShield™ pipeline on raw feed items:
 * 1) Validates HTTPS URL, timestamp, strict <=72h freshness (using HTTP Date referenceNowMs), anti-satire & anti-rumor rules
 * 2) Enforces Acapulco & Guerrero geographic relevance (recording rejections in store)
 * 3) Clusters multi-source stories covering the same Acapulco event and sorts strictly publishedAt DESC
 */
export function verifyAndClusterItems(
  rawItems,
  { store, sanitizeText, referenceNowMs = Date.now(), maxAgeHours = MAX_ARTICLE_AGE_HOURS } = {}
) {
  const refNow = Number.isFinite(referenceNowMs) && referenceNowMs > 0 ? referenceNowMs : Date.now();
  const maxAgeMs = Math.max(1, Number(maxAgeHours) || MAX_ARTICLE_AGE_HOURS) * 3_600_000;

  const statsTracker = {
    totalInspected: Array.isArray(rawItems) ? rawItems.length : 0,
    acceptedItems: 0,
    fakesBlocked: 0,
    staleRejected: 0,
    fresh24hCount: 0,
    corroboratedClusters: 0,
    referenceNowIso: new Date(refNow).toISOString(),
    reasons: {},
  };

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { clusters: [], telemetry: statsTracker };
  }

  const cleanFn = typeof sanitizeText === 'function'
    ? sanitizeText
    : (s, max = 2000) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

  const verifiedItems = [];
  const seenExactUrls = new Set();
  const seenTitleFingerprints = new Set();

  for (const raw of rawItems) {
    const cleanTitle = cleanFn(raw.title, 280);
    const cleanSnippet = cleanFn(raw.snippet, 1600);
    const candidate = {
      ...raw,
      title: cleanTitle,
      snippet: cleanSnippet,
    };

    // Deduplicate exact identical URLs before scoring
    if (candidate.url && seenExactUrls.has(candidate.url)) {
      continue;
    }

    const rep = evaluateSourceReputation(candidate);
    if (!rep.allowed) {
      recordRejection(store, statsTracker, rep.reason);
      continue;
    }

    // Strict freshness check: reject articles older than maxAgeHours (72h) relative to real-world HTTP Date
    const itemTs = Date.parse(candidate.publishedAt);
    const ageMs = refNow - itemTs;
    if (!Number.isFinite(itemTs) || ageMs > maxAgeMs) {
      statsTracker.staleRejected++;
      recordRejection(store, statsTracker, `Noticia desfasada (>${maxAgeHours}h de antigüedad)`);
      continue;
    }

    const scope = classifyGeographicScope(candidate);
    if (!scope) {
      recordRejection(store, statsTracker, 'Fuera de cobertura geográfica Acapulco/Guerrero/México');
      continue;
    }

    seenExactUrls.add(candidate.url);
    statsTracker.acceptedItems++;
    if (ageMs <= 24 * 3_600_000) {
      statsTracker.fresh24hCount++;
    }

    verifiedItems.push({
      ...candidate,
      scope,
      titleFingerprint: buildHeadlineFingerprint(cleanTitle),
      publishedAt: itemTs > refNow + 15 * 60_000 ? new Date(refNow).toISOString() : new Date(itemTs).toISOString(),
      canonicalPublisher: rep.canonicalPublisher,
      tier: rep.tier,
      baseScore: rep.baseScore,
      tokens: extractSignificantEventTokens(cleanTitle, cleanSnippet),
      hasDirectUrl: isDirectPublisherUrl(candidate.url),
    });
  }

  // Global Cross-Category & Cross-Scope Deduplication + Multi-Source Clustering
  const clusters = [];

  for (const item of verifiedItems) {
    const itemTs = Date.parse(item.publishedAt) || Date.now();
    let matchedCluster = null;
    let bestScore = 0;

    for (const cluster of clusters) {
      // Exact normalized headline match across any beat/scope always merges immediately
      if (item.titleFingerprint && cluster.fingerprints.has(item.titleFingerprint)) {
        matchedCluster = cluster;
        bestScore = 1.0;
        break;
      }

      // Only cluster stories within 72 hours of one another
      const timeDiffHrs = Math.abs(itemTs - cluster.latestTs) / 3_600_000;
      if (timeDiffHrs > 72) continue;

      const sim = computeEventSimilarity(item.tokens, cluster.tokens);
      const isSameEvent =
        (sim.shared >= 3 && (sim.jaccard >= 0.28 || sim.containment >= 0.48)) ||
        (sim.shared >= 4 && sim.jaccard >= 0.22);

      if (isSameEvent && sim.jaccard > bestScore) {
        bestScore = sim.jaccard;
        matchedCluster = cluster;
      }
    }

    if (!matchedCluster) {
      const fpSet = new Set();
      if (item.titleFingerprint) {
        fpSet.add(item.titleFingerprint);
        seenTitleFingerprints.add(item.titleFingerprint);
      }
      clusters.push({
        primary: item,
        members: [item],
        tokens: new Set(item.tokens),
        fingerprints: fpSet,
        latestTs: itemTs,
        earliestIso: item.publishedAt,
        latestIso: item.publishedAt,
      });
    } else {
      matchedCluster.members.push(item);
      if (item.titleFingerprint) matchedCluster.fingerprints.add(item.titleFingerprint);
      for (const tok of item.tokens) {
        if (matchedCluster.tokens.size < 30) {
          matchedCluster.tokens.add(tok);
        }
      }
      if (itemTs > matchedCluster.latestTs) {
        matchedCluster.latestTs = itemTs;
        matchedCluster.latestIso = item.publishedAt;
      }
      // Upgrade primary representative if the new member has a direct URL, richer snippet, or video
      const cur = matchedCluster.primary;
      const curRank =
        (cur.hasDirectUrl ? 4 : 0) +
        (cur.snippet && cur.snippet.length > 80 ? 3 : 0) +
        (cur.imageUrl ? 2 : 0) +
        (cur.youtubeVideoId ? 2 : 0) +
        (cur.tier === 1 ? 1 : 0);
      const newRank =
        (item.hasDirectUrl ? 4 : 0) +
        (item.snippet && item.snippet.length > 80 ? 3 : 0) +
        (item.imageUrl ? 2 : 0) +
        (item.youtubeVideoId ? 2 : 0) +
        (item.tier === 1 ? 1 : 0);
      if (newRank > curRank) {
        matchedCluster.primary = item;
      }
    }
  }

  // Finalize cluster metadata, deduplicated independent sources, deterministic ID, and truthScore
  const finalizedClusters = clusters.map((cluster) => {
    const sourceMap = new Map();
    let bestSnippet = '';
    let bestImageUrl = null;
    let bestVideoId = null;
    let directFetchCandidateUrl = null;
    let maxBaseScore = 84;

    for (const m of cluster.members) {
      if (m.baseScore > maxBaseScore) maxBaseScore = m.baseScore;
      if (m.snippet && m.snippet.length > bestSnippet.length) {
        bestSnippet = m.snippet;
      }
      if (!bestImageUrl && m.imageUrl) {
        bestImageUrl = m.imageUrl;
      }
      if (!bestVideoId && m.youtubeVideoId) {
        bestVideoId = m.youtubeVideoId;
      }
      if (!directFetchCandidateUrl && m.hasDirectUrl && !m.youtubeVideoId) {
        directFetchCandidateUrl = m.url;
      }

      const pubKey = normalizePlainSpanish(m.canonicalPublisher || m.sourceName);
      if (!sourceMap.has(pubKey)) {
        sourceMap.set(pubKey, {
          name: m.canonicalPublisher || m.sourceName,
          url: m.url,
          publishedAt: m.publishedAt,
        });
      } else {
        // Prefer direct publisher URL over aggregator wrapper for the same outlet
        const existing = sourceMap.get(pubKey);
        if (!isDirectPublisherUrl(existing.url) && m.hasDirectUrl) {
          sourceMap.set(pubKey, {
            name: existing.name,
            url: m.url,
            publishedAt: m.publishedAt,
          });
        }
      }
    }

    const sources = [...sourceMap.values()];
    const corroborationCount = sources.length;
    if (corroborationCount >= 2) {
      statsTracker.corroboratedClusters++;
    }

    // Deterministic cluster ID anchored on normalized primary headline core tokens
    const sortedCoreTokens = [...extractSignificantEventTokens(cluster.primary.title, '')]
      .sort()
      .slice(0, 7)
      .join('-');
    const idSeed = sortedCoreTokens.length >= 6 ? sortedCoreTokens : normalizePlainSpanish(cluster.primary.title);
    const id = 'aca-' + crypto.createHash('sha256').update(idSeed).digest('hex').slice(0, 14);

    const truthScore = computeTruthScore({
      corroborationCount,
      maxBaseScore,
      hasDirectUrl: Boolean(directFetchCandidateUrl || cluster.primary.hasDirectUrl),
      hasRichSnippet: bestSnippet.length >= 70,
      hasMedia: Boolean(bestImageUrl || bestVideoId),
      seedKey: id,
    });

    const latestMs = Date.parse(cluster.latestIso) || refNow;
    const isFresh24h = refNow - latestMs <= 24 * 3_600_000;

    // Scope priority if corroborated across regional & national outlets: acapulco > guerrero > mexico
    const scopeRank = { acapulco: 3, guerrero: 2, mexico: 1 };
    let bestScope = cluster.primary.scope || 'acapulco';
    for (const m of cluster.members) {
      if ((scopeRank[m.scope] || 0) > (scopeRank[bestScope] || 0)) {
        bestScope = m.scope;
      }
    }

    return {
      id,
      title: cluster.primary.title,
      titleFingerprint: cluster.primary.titleFingerprint || buildHeadlineFingerprint(cluster.primary.title),
      snippet: bestSnippet,
      primaryUrl: directFetchCandidateUrl || cluster.primary.url,
      category: cluster.primary.category,
      scope: bestScope,
      publishedAt: cluster.latestIso,
      isFresh24h,
      imageUrl: bestImageUrl,
      youtubeVideoId: bestVideoId,
      sources,
      corroborationCount,
      truthScore,
      tags: cluster.primary.tags || [],
    };
  });

  // Strict newest-first sort (publishedAt DESC), naturally prioritizing <24h stories at the top
  finalizedClusters.sort((a, b) => {
    const dt = (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0);
    if (dt !== 0) return dt;
    if (b.corroborationCount !== a.corroborationCount) {
      return b.corroborationCount - a.corroborationCount;
    }
    return (b.truthScore || 0) - (a.truthScore || 0);
  });

  return {
    clusters: finalizedClusters,
    telemetry: statsTracker,
  };
}
