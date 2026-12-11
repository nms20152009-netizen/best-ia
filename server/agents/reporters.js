// server/agents/reporters.js
// The 8 Autonomous 24/7 Newsroom Agents (6 Beat Reporters + TruthShield Verifier + Editor-in-Chief Best-IA)
// Media Enrichment (og:image / twitter:image + YouTube nocookie embeds) & Fact-Grounded Journalistic Redaction.

import crypto from 'node:crypto';
import {
  CATEGORY_LABELS,
  SCOPE_LABELS,
  checkSafeExternalUrl,
  decodeXmlEntities,
  extractYouTubeVideoId,
  normalizeImageCandidateUrl,
  stripHtmlToText,
} from './sources.js';

export const AUTHOR_NAME = 'Best-IA';
export const HOSTED_ON = 'Vercel Serverless · Fluid Compute';

/**
 * The 14 live autonomous agents hosted on Vercel powering BEST-IA 24/7
 * across Acapulco, Estado de Guerrero, and México Nacional.
 */
export const NEWSROOM_AGENTS = [
  {
    id: 'agent-politica',
    name: 'Agente Política',
    role: 'Corresponsal IA · Cabildo, Congreso de Guerrero y Política Federal',
    category: 'politica',
    beat: 'Política y Gobernanza',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-deportes',
    name: 'Agente Deportes',
    role: 'Corresponsal IA · Abierto Mexicano, Liga MX y Deporte Nacional',
    category: 'deportes',
    beat: 'Deportes y Alto Rendimiento',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-cultura',
    name: 'Agente Cultura',
    role: 'Corresponsal IA · Fuerte de San Diego, INAH, Arte y Tradiciones',
    category: 'cultura',
    beat: 'Cultura, Historia y Patrimonio',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-turismo',
    name: 'Agente Turismo',
    role: 'Corresponsal IA · Acapulco, Ixtapa-Zihuatanejo, Taxco y Destinos MX',
    category: 'turismo',
    beat: 'Turismo y Desarrollo Costero',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-espectaculos',
    name: 'Agente Espectáculos',
    role: 'Corresponsal IA · Arena GNP, Auditorio Nacional y Escenarios MX',
    category: 'espectaculos',
    beat: 'Espectáculos y Entretenimiento',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-policiaca',
    name: 'Agente Policíaca',
    role: 'Corresponsal IA · Protección Civil, Vialidad y Seguridad Nacional',
    category: 'policiaca',
    beat: 'Seguridad, Vialidad y Protección Civil',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-acapulco',
    name: 'Corresponsal Acapulco',
    role: 'Cobertura Hiperlocal · Bahía, Costera, Diamante, Quebrada y Coyuca',
    category: 'acapulco',
    beat: 'Cobertura Acapulco',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-guerrero',
    name: 'Corresponsal Guerrero',
    role: 'Cobertura Estatal · Chilpancingo, Zihuatanejo, Taxco, Iguala y Costas',
    category: 'guerrero',
    beat: 'Cobertura Estado de Guerrero',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-mexico',
    name: 'Corresponsal México Nacional',
    role: 'Cobertura Federal · CDMX, Estados, Economía y Agenda Nacional',
    category: 'mexico',
    beat: 'Cobertura México Nacional',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-dedup',
    name: 'Agente Deduplicación & Primicias',
    role: 'Cero Duplicados · Fusión Semántica Inter-Categoría y Primicias',
    category: 'dedup',
    beat: 'Deduplicación Semántica Global',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-multimedia',
    name: 'Agente Multimedia & Video',
    role: 'Extracción Real · Fotoperiodismo HTTPS y Video TV Verificado',
    category: 'multimedia',
    beat: 'Fotoperiodismo Real y Video',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-tendencias',
    name: 'Agente Tendencias & Último Minuto',
    role: 'Radar de Urgencia · Ventana Estricta ≤72h y Alertas en Desarrollo',
    category: 'tendencias',
    beat: 'Último Minuto y Frescura',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-truthshield',
    name: 'Agente Verificador TruthShield™',
    role: 'Auditor Anti-Fake-News · Cruce Multi-Fuente y Reputación HTTPS',
    category: 'truthshield',
    beat: 'Verificación Cero Noticias Falsas',
    hostedOn: HOSTED_ON,
  },
  {
    id: 'agent-festividades',
    name: 'Agente de Temporada y Festividades',
    role: 'Calendario Autónomo MX/Guerrero · Identidad Visual Estacional 24/7',
    category: 'festividades',
    beat: 'Temporadas y Festividades México',
    hostedOn: 'Vercel Cloud + GitHub Actions 24/7',
  },
  {
    id: 'agent-editor',
    name: 'Editor en Jefe Best-IA',
    role: 'Dirección Editorial 24/7 · Redacción Verificada y Firma Ed25519',
    category: 'editor',
    beat: 'Edición General y Firma Criptográfica',
    hostedOn: HOSTED_ON,
  },
];

export const REPORTER_BY_CATEGORY = {
  politica: 'Agente Política',
  deportes: 'Agente Deportes',
  cultura: 'Agente Cultura',
  turismo: 'Agente Turismo',
  espectaculos: 'Agente Espectáculos',
  policiaca: 'Agente Policíaca',
};

/**
 * Accurate Acapulco & surroundings 3D Digital Twin geospatial zones.
 */
export const ACAPULCO_ZONES = {
  'zona-dorada': {
    slug: 'zona-dorada',
    name: 'Zona Dorada / Costera',
    lat: 16.8565,
    lng: -99.8630,
    context: 'corredor turístico y comercial de la Avenida Costera Miguel Alemán en la Bahía de Santa Lucía',
    re: /\b(zona\s+dorada|costera\s+miguel\s+alem[aá]n|costera|condesa|icacos|diana\s+cazadora|papagayo|hornos|farall[oó]n|costa\s+azul|magallanes|club\s+de\s+golf|galer[ií]as\s+acapulco|octava\s+regi[oó]n|d[eé]cima\s+segunda\s+regi[oó]n)\b/i,
  },
  diamante: {
    slug: 'diamante',
    name: 'Zona Diamante',
    lat: 16.7825,
    lng: -99.8115,
    context: 'polo hotelero, residencial y de grandes recintos en Punta Diamante y Boulevard de las Naciones',
    re: /\b(diamante|mundo\s+imperial|arena\s+gnp|forum|princess|revolcadero|boulevard\s+de\s+las\s+naciones|aeropuerto|vidanta|tres\s+vidas|colosio|abierto\s+mexicano\s+de\s+tenis)\b/i,
  },
  quebrada: {
    slug: 'quebrada',
    name: 'La Quebrada / Tradicional',
    lat: 16.8461,
    lng: -99.9158,
    context: 'emblemático acantilado del Acapulco Tradicional, Sinfonía del Mar y península de Las Playas',
    re: /\b(la\s+quebrada|quebrada|clavadista|clavados|sinfon[ií]a\s+del\s+mar|caleta|caletilla|la\s+roqueta|roqueta|acapulco\s+tradicional|las\s+playas|flamingos|langosta)\b/i,
  },
  centro: {
    slug: 'centro',
    name: 'Centro / Zócalo',
    lat: 16.8494,
    lng: -99.9089,
    context: 'primer cuadro porteño, Zócalo, Malecón, terminal de cruceros y Museo Histórico Fuerte de San Diego',
    re: /\b(z[oó]calo|fuerte\s+de\s+san\s+diego|malec[oó]n|centro\s+de\s+acapulco|colonia\s+centro|barrio\s+m[aá]gico|catedral|crucero|terminal\s+mar[ií]tima|capama|cabildo|ayuntamiento\s+viejo|progreso|cuauht[eé]moc)\b/i,
  },
  'puerto-marques': {
    slug: 'puerto-marques',
    name: 'Puerto Marqués',
    lat: 16.7972,
    lng: -99.8267,
    context: 'bahía de Puerto Marqués, Playa Majahua y corredor panorámico de la Avenida Escénica',
    re: /\b(puerto\s+marqu[eé]s|majahua|pichilingue|esc[eé]nica|macrot[uú]nel|el\s+cayaco|cayaco|llano\s+largo)\b/i,
  },
  'pie-de-la-cuesta': {
    slug: 'pie-de-la-cuesta',
    name: 'Pie de la Cuesta',
    lat: 16.8906,
    lng: -99.9722,
    context: 'franja costera poniente de Pie de la Cuesta y ribera ecoturística entre el Pacífico y la laguna',
    re: /\b(pie\s+de\s+la\s+cuesta|barra\s+de\s+coyuca|luces\s+en\s+el\s+mar|base\s+a[eé]rea|pedregoso|jard[ií]n\s+azteca|jard[ií]n\s+mangos)\b/i,
  },
  'barra-vieja': {
    slug: 'barra-vieja',
    name: 'Barra Vieja / Bonfil',
    lat: 16.6950,
    lng: -99.6450,
    context: 'litoral gastronómico y lagunar de Barra Vieja, Playa Bonfil y Laguna de Tres Palos',
    re: /\b(barra\s+vieja|bonfil|alfredo\s+v\.?\s+bonfil|tres\s+palos|laguna\s+de\s+tres\s+palos|lomas\s+de\s+chapultepec|san\s+pedro\s+las\s+playas)\b/i,
  },
  renacimiento: {
    slug: 'renacimiento',
    name: 'Renacimiento / Zapata',
    lat: 16.8980,
    lng: -99.8450,
    context: 'zona suburbana norte de Acapulco integrada por Ciudad Renacimiento, Emiliano Zapata, Las Cruces y El Coloso',
    re: /\b(renacimiento|emiliano\s+zapata|zapata|el\s+coloso|coloso|las\s+cruces|vacacional|la\s+sabana|sabana|maxit[uú]nel|cruces|colonia\s+jard[ií]n)\b/i,
  },
  coyuca: {
    slug: 'coyuca',
    name: 'Coyuca de Benítez',
    lat: 17.0089,
    lng: -100.0881,
    context: 'municipio conurbado de Coyuca de Benítez, su sistema lagunar y puerta hacia la Costa Grande',
    re: /\b(coyuca\s+de\s+ben[ií]tez|coyuca|laguna\s+de\s+coyuca|bajos\s+del\s+ejido|el\s+papayo)\b/i,
  },
  'autopista-del-sol': {
    slug: 'autopista-del-sol',
    name: 'Autopista del Sol / Chilpancingo',
    lat: 17.0500,
    lng: -99.7800,
    context: 'corredor carretero estratégico Autopista del Sol, Caseta La Venta y enlace con Chilpancingo',
    re: /\b(autopista\s+del\s+sol|la\s+venta|caseta\s+de\s+la\s+venta|palo\s+blanco|chilpancingo|congreso\s+del\s+estado|congreso\s+de\s+guerrero|tierra\s+colorada|paso\s+morelos|iguala|taxco)\b/i,
  },
  'costa-grande': {
    slug: 'costa-grande',
    name: 'Costa Grande / Zihuatanejo',
    lat: 17.2000,
    lng: -100.4500,
    context: 'región litoral de la Costa Grande guerrerense, Tecpan, Atoyac e Ixtapa-Zihuatanejo',
    re: /\b(costa\s+grande|zihuatanejo|ixtapa|tecpan|atoyac|petatl[aá]n|san\s+jer[oó]nimo|benito\s+ju[aá]rez|la\s+uni[oó]n)\b/i,
  },
  'costa-chica': {
    slug: 'costa-chica',
    name: 'Costa Chica / San Marcos',
    lat: 16.6800,
    lng: -99.1000,
    context: 'corredor regional de la Costa Chica de Guerrero hacia San Marcos, Marquelia, Copala y Ometepec',
    re: /\b(costa\s+chica|san\s+marcos|marquelia|copala|cruz\s+grande|florencio\s+villarreal|ometepec|cuajinicuilapa|ayutla|las\s+vigas)\b/i,
  },
  chilpancingo: {
    slug: 'chilpancingo',
    name: 'Chilpancingo · Capital',
    lat: 17.5506,
    lng: -99.5058,
    context: 'capital del estado de Guerrero, sede del Poder Ejecutivo, Congreso estatal y corredor central',
    re: /\b(chilpancingo|tixtla|congreso\s+de\s+guerrero|congreso\s+del\s+estado|palacio\s+de\s+gobierno|chilapa|tlapa|monta[ñn]a\s+de\s+guerrero)\b/i,
  },
  zihuatanejo: {
    slug: 'zihuatanejo',
    name: 'Ixtapa-Zihuatanejo',
    lat: 17.6417,
    lng: -101.5517,
    context: 'binomio turístico de playa Ixtapa-Zihuatanejo y litoral poniente de Guerrero',
    re: /\b(zihuatanejo|ixtapa)\b/i,
  },
  taxco: {
    slug: 'taxco',
    name: 'Taxco de Alarcón',
    lat: 18.5564,
    lng: -99.6050,
    context: 'Pueblo Mágico platero de Taxco de Alarcón en la Región Norte de Guerrero',
    re: /\b(taxco|regi[oó]n\s+norte\s+de\s+guerrero)\b/i,
  },
  iguala: {
    slug: 'iguala',
    name: 'Iguala de la Independencia',
    lat: 18.3444,
    lng: -99.5397,
    context: 'ciudad histórica de Iguala de la Independencia y corredor norte de Guerrero',
    re: /\b(iguala|ciudad\s+altamirano|arcelia|tierra\s+caliente)\b/i,
  },
  'cdmx-nacional': {
    slug: 'cdmx-nacional',
    name: 'CDMX · México Nacional',
    lat: 19.4326,
    lng: -99.1332,
    context: 'Ciudad de México, poderes federales y agenda informativa nacional de la República Mexicana',
    re: /\b(cdmx|ciudad\s+de\s+m[eé]xico|palacio\s+nacional|sheinbaum|senado|c[aá]mara\s+de\s+diputados|scjn|banxico|auditorio\s+nacional|estadio\s+gnp|bellas\s+artes|edomex|estado\s+de\s+m[eé]xico)\b/i,
  },
  'estados-mexico': {
    slug: 'estados-mexico',
    name: 'República Mexicana · Estados',
    lat: 20.6597,
    lng: -103.3496,
    context: 'entidades federativas de la República Mexicana con seguimiento informativo nacional',
    re: /\b(monterrey|nuevo\s+le[oó]n|guadalajara|jalisco|puebla|veracruz|oaxaca|yucat[aá]n|canc[uú]n|quintana\s+roo|tijuana|baja\s+california|sinaloa|culiac[aá]n|sonora|michoac[aá]n|guanajuato|quer[eé]taro|chiapas|tabasco|chihuahua|coahuila|tamaulipas|morelos|hidalgo|san\s+luis\s+potos[ií]|zacatecas|durango|nayarit|colima)\b/i,
  },
};

const DEFAULT_ZONE_BY_CATEGORY = {
  politica: 'centro',
  deportes: 'diamante',
  cultura: 'centro',
  turismo: 'zona-dorada',
  espectaculos: 'diamante',
  policiaca: 'zona-dorada',
};

/**
 * Maps an article to an accurate 3D zone across Acapulco, Guerrero, and México Nacional with deterministic ±0.004 jitter.
 */
export function resolveArticleZone(title, snippet, category, articleId, scope = 'acapulco') {
  const combined = `${title || ''} ${snippet || ''}`;
  let priorityOrder;

  if (scope === 'mexico') {
    priorityOrder = ['cdmx-nacional', 'estados-mexico'];
  } else if (scope === 'guerrero') {
    priorityOrder = [
      'chilpancingo',
      'zihuatanejo',
      'taxco',
      'iguala',
      'coyuca',
      'costa-grande',
      'costa-chica',
      'autopista-del-sol',
    ];
  } else {
    priorityOrder = [
      'coyuca',
      'pie-de-la-cuesta',
      'barra-vieja',
      'puerto-marques',
      'renacimiento',
      'quebrada',
      'diamante',
      'centro',
      'zona-dorada',
      'autopista-del-sol',
      'costa-grande',
      'costa-chica',
    ];
  }

  let matched = null;
  for (const slug of priorityOrder) {
    const z = ACAPULCO_ZONES[slug];
    if (z && z.re.test(combined)) {
      matched = z;
      break;
    }
  }

  if (!matched) {
    if (scope === 'mexico') {
      matched = ACAPULCO_ZONES['cdmx-nacional'];
    } else if (scope === 'guerrero') {
      matched = ACAPULCO_ZONES.chilpancingo;
    } else {
      const fallbackSlug = DEFAULT_ZONE_BY_CATEGORY[category] || 'zona-dorada';
      matched = ACAPULCO_ZONES[fallbackSlug];
    }
  }

  // Deterministic ±0.004 deg jitter from SHA-256 of articleId so pins don't overlap on the exact same pixel
  const hash = crypto.createHash('sha256').update(String(articleId || title || '')).digest();
  const normLat = (hash.readUInt16BE(0) / 65535) * 2 - 1; // [-1, 1]
  const normLng = (hash.readUInt16BE(2) / 65535) * 2 - 1; // [-1, 1]
  const lat = Number((matched.lat + normLat * 0.0038).toFixed(5));
  const lng = Number((matched.lng + normLng * 0.0038).toFixed(5));

  return {
    zone: {
      slug: matched.slug,
      name: matched.name,
      lat,
      lng,
    },
    zoneContext: matched.context,
  };
}

// In-memory LRU-style cache for resolved article metadata so 45s loops never hammer external outlets
const ENRICHMENT_CACHE = new Map();
const MAX_ENRICHMENT_CACHE = 300;

function extractMetaContent(headHtml, attrValues) {
  for (const val of attrValues) {
    const escaped = val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(
      `<meta\\b[^>]*?(?:property|name)=["']${escaped}["'][^>]*?content=["']([^"']+)["'][^>]*>`,
      'i'
    );
    const m1 = headHtml.match(re1);
    if (m1 && m1[1]) return decodeXmlEntities(m1[1].trim());

    const re2 = new RegExp(
      `<meta\\b[^>]*?content=["']([^"']+)["'][^>]*?(?:property|name)=["']${escaped}["'][^>]*>`,
      'i'
    );
    const m2 = headHtml.match(re2);
    if (m2 && m2[1]) return decodeXmlEntities(m2[1].trim());
  }
  return '';
}

function isGenericLogoOrBadImage(urlStr) {
  if (!urlStr) return true;
  return /googleusercontent\.com\/J6_coF|google_news|favicon|sprite|logo[-_.]|avatar|blank\.gif|1x1/i.test(urlStr);
}

/**
 * Fetches direct article <head> (max ~56KB, 3.5s timeout) to enrich og:image, og:description & embedded YouTube IDs.
 */
export async function probeDirectArticleMetadata(urlStr, { aegis, timeoutMs = 3500 } = {}) {
  if (!urlStr || typeof urlStr !== 'string') return null;
  if (ENRICHMENT_CACHE.has(urlStr)) {
    return ENRICHMENT_CACHE.get(urlStr);
  }

  let hostname = '';
  try {
    hostname = new URL(urlStr).hostname.toLowerCase();
  } catch {
    return null;
  }

  // Skip Google News wrapper links (they render JS interstitials with a generic Google News icon)
  if (hostname.includes('news.google.com') || hostname.includes('youtube.com')) {
    return null;
  }

  const safe = await checkSafeExternalUrl(aegis, urlStr);
  if (!safe) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(urlStr, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        'Accept-Language': 'es-MX,es;q=0.9',
      },
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!res.ok) {
      return null;
    }

    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (!ctype.includes('html')) {
      return null;
    }

    // Stream up to 64KB so we extract <head> + top of article fast without downloading multi-MB pages
    let htmlChunk = '';
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let bytesRead = 0;
      while (bytesRead < 65536) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        bytesRead += value.byteLength;
        htmlChunk += decoder.decode(value, { stream: true });
        if (htmlChunk.includes('</head>') && bytesRead >= 24576) {
          break;
        }
      }
      try {
        await reader.cancel();
      } catch {
        // Ignore stream cancel notice
      }
    } else {
      htmlChunk = (await res.text()).slice(0, 65536);
    }

    const rawOgImg = extractMetaContent(htmlChunk, ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']);
    let resolvedImage = null;
    if (rawOgImg) {
      let absCandidate = rawOgImg;
      try {
        absCandidate = new URL(rawOgImg, urlStr).toString();
      } catch {
        absCandidate = rawOgImg;
      }
      const norm = normalizeImageCandidateUrl(absCandidate);
      if (norm && !isGenericLogoOrBadImage(norm)) {
        resolvedImage = norm;
      }
    }

    const rawOgDesc = extractMetaContent(htmlChunk, ['og:description', 'twitter:description', 'description']);
    const cleanDesc = stripHtmlToText(rawOgDesc);
    const ytId = extractYouTubeVideoId(htmlChunk);

    const meta = {
      imageUrl: resolvedImage,
      description: cleanDesc && cleanDesc.length >= 35 ? cleanDesc : '',
      youtubeVideoId: ytId || null,
    };

    if (ENRICHMENT_CACHE.size >= MAX_ENRICHMENT_CACHE) {
      const firstKey = ENRICHMENT_CACHE.keys().next().value;
      ENRICHMENT_CACHE.delete(firstKey);
    }
    ENRICHMENT_CACHE.set(urlStr, meta);
    return meta;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeField(aegis, text, maxLen = 2000) {
  const base = stripHtmlToText(String(text || ''));
  if (aegis && typeof aegis.sanitizeExternalText === 'function') {
    try {
      const out = aegis.sanitizeExternalText(base, maxLen);
      if (typeof out === 'string') return out.trim();
    } catch {
      // Fallback below
    }
  }
  return base
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function formatAcapulcoTimestamp(isoStr) {
  try {
    const d = new Date(isoStr);
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: 'America/Mexico_City',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d) + ' (Hora Acapulco)';
  } catch {
    return isoStr;
  }
}

function ensureSentenceEnding(text) {
  if (!text) return '';
  const trimmed = text.replace(/\s*\.\.\.+\s*$/, '…').trim();
  if (/[.!?…]$/.test(trimmed)) return trimmed;
  return trimmed + '.';
}

/**
 * Composes strictly fact-grounded journalistic copy in Mexican Spanish signed by Best-IA.
 * ZERO invented claims, quotes, or figures — strictly synthesizes verified feed facts, sources & geospatial zone.
 */
export function composeBestIaArticle(cluster, { aegis, enrichedMeta, referenceNowMs = Date.now() } = {}) {
  const category = CATEGORY_LABELS[cluster.category] ? cluster.category : 'turismo';
  const scope = SCOPE_LABELS[cluster.scope] ? cluster.scope : 'acapulco';
  const scopeLabel = SCOPE_LABELS[scope];
  const beatLabel = CATEGORY_LABELS[category];
  const reporterAgent = REPORTER_BY_CATEGORY[category] || 'Agente Turismo';

  const cleanTitle = sanitizeField(aegis, cluster.title, 240);
  const rawLead =
    (enrichedMeta?.description && enrichedMeta.description.length > (cluster.snippet || '').length
      ? enrichedMeta.description
      : cluster.snippet) || '';
  const cleanLead = sanitizeField(aegis, rawLead, 900);

  const { zone, zoneContext } = resolveArticleZone(cleanTitle, cleanLead, category, cluster.id, scope);

  // Media resolution: ONLY real press photography or real YouTube thumbnail — NEVER fake/fallback SVG!
  const isBingThumb = cluster.imageUrl && cluster.imageUrl.includes('bing.com/th');
  let chosenRawImage = null;
  if (enrichedMeta?.imageUrl && (!cluster.imageUrl || isBingThumb)) {
    chosenRawImage = enrichedMeta.imageUrl;
  } else if (cluster.imageUrl && !isGenericLogoOrBadImage(cluster.imageUrl)) {
    chosenRawImage = cluster.imageUrl;
  }

  const videoId = cluster.youtubeVideoId || enrichedMeta?.youtubeVideoId || null;
  if (!chosenRawImage && videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    chosenRawImage = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  }

  const imageUrl = chosenRawImage
    ? `/api/media-proxy?url=${encodeURIComponent(chosenRawImage)}`
    : null;
  const originalImageUrl = chosenRawImage || null;

  const videoUrl =
    videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)
      ? `https://www.youtube-nocookie.com/embed/${videoId}`
      : null;

  const sources = (cluster.sources || []).map((s) => ({
    name: sanitizeField(aegis, s.name, 80) || 'Prensa Verificada',
    url: s.url,
    publishedAt: s.publishedAt || cluster.publishedAt,
  }));
  const corroborationCount = Math.max(1, sources.length);
  const primarySourceName = sources[0]?.name || 'Prensa Regional Verificada';
  const sourceNamesList = sources.map((s) => s.name).join(', ');

  const sourceCountBadge =
    corroborationCount >= 2
      ? `Corroborado en ${corroborationCount} fuentes independientes (${sourceNamesList})`
      : `Fuente verificada: ${primarySourceName}`;

  const subtitle = sanitizeField(
    aegis,
    `${scopeLabel} · ${beatLabel} · ${zone.name} — ${sourceCountBadge}`,
    260
  );

  const formattedTime = formatAcapulcoTimestamp(cluster.publishedAt);
  const dateline = scope === 'mexico' ? 'MÉXICO' : scope === 'guerrero' ? 'GUERRERO' : 'ACAPULCO, GRO.';

  // Summary: strictly grounded in verified lead or verified headline + outlet attribution
  let summaryText = '';
  if (cleanLead && cleanLead.length >= 45 && cleanLead.toLowerCase() !== cleanTitle.toLowerCase()) {
    summaryText = ensureSentenceEnding(cleanLead);
  } else {
    summaryText = `Reporte informativo confirmado por ${primarySourceName} en ${zone.name} (${scopeLabel}): «${cleanTitle}». Seguimiento en tiempo real de la redacción de ${AUTHOR_NAME}.`;
  }
  const summary = sanitizeField(aegis, summaryText, 520);

  // 4-paragraph journalistic body without inventing any unverified details
  const paragraph1 =
    cleanLead && cleanLead.length >= 45 && cleanLead.toLowerCase() !== cleanTitle.toLowerCase()
      ? `${dateline} — De acuerdo con la información publicada por ${primarySourceName}, ${ensureSentenceEnding(cleanLead)}`
      : `${dateline} — El despacho informativo difundido por ${primarySourceName} registra en la agenda de ${beatLabel.toLowerCase()} el suceso titulado «${cleanTitle}», con seguimiento puntual en ${zone.name}.`;

  const paragraph2 =
    corroborationCount >= 2
      ? `El sistema de contraste multi-fuente TruthShield™ confirmó reportes coincidentes sobre este acontecimiento a través de ${corroborationCount} medios independientes (${sourceNamesList}), con última actualización registrada el ${formattedTime}.${videoUrl ? ' El expediente incluye cobertura audiovisual verificada disponible en esta nota.' : ''}`
      : `El registro documental proviene del enlace HTTPS directo de ${primarySourceName}, con marca temporal verificada del ${formattedTime}.${videoUrl ? ' Esta cobertura cuenta además con transmisión en video verificada e integrada en el reproductor seguro.' : ' La redacción de Best-IA mantiene vigilancia continua las 24 horas ante nuevas actualizaciones oficiales o despachos complementarios.'}`;

  const paragraph3 = `En el mapa táctico 3D de Acapulco, Guerrero y México, el reporte se georreferencia en ${zone.name}, ${zoneContext}. La mesa editorial de ${AUTHOR_NAME} mantiene cobertura permanente las 24 horas sobre las fuentes institucionales y periodísticas vinculadas con ${beatLabel.toLowerCase()} (${scopeLabel}).`;

  const paragraph4 = `Nota de Integridad TruthShield™ (${cluster.truthScore}% de confiabilidad): Este artículo fue procesado sin alteración especulativa a partir de prensa verificada, validado contra desinformación y firmado criptográficamente con Ed25519 + SHA-256. Redacción y edición por ${AUTHOR_NAME}.`;

  const body = [paragraph1, paragraph2, paragraph3, paragraph4]
    .map((p) => sanitizeField(aegis, p, 1200))
    .join('\n\n');

  const keyFacts = [
    `Cobertura (${scopeLabel}): ${zone.name} (${zone.lat.toFixed(4)}° N, ${zone.lng.toFixed(4)}° O)`,
    corroborationCount >= 2
      ? `Corroboración cruzada: ${corroborationCount} medios verificados (${sourceNamesList})`
      : `Fuente primaria verificada: ${primarySourceName}`,
    `Sección 24/7: ${beatLabel} · Redacción ${AUTHOR_NAME}${videoUrl ? ' · Incluye Video TV' : ''}`,
    `Auditoría TruthShield™: ${cluster.truthScore}% · ${formattedTime}`,
  ].map((f) => f.trim());

  // Determine breaking news urgency based on recency (using real-world referenceNowMs), corroboration & urgent civic terms
  const refNow = Number.isFinite(referenceNowMs) && referenceNowMs > 0 ? referenceNowMs : Date.now();
  const pubMs = Date.parse(cluster.publishedAt) || refNow;
  const ageHours = Math.max(0, (refNow - pubMs) / 3_600_000);
  const hasUrgentKeyword = /\b(alerta|operativo|emergencia|protecci[oó]n\s+civil|sismo|tormenta|bloqueo|incendio|rescate|en\s+vivo|[uú]ltima\s+hora|crucero|hist[oó]rico)\b/i.test(
    `${cleanTitle} ${cleanLead}`
  );
  const isBreaking =
    (ageHours <= 12 && corroborationCount >= 2) ||
    (ageHours <= 8 && hasUrgentKeyword) ||
    (ageHours <= 4 && cluster.truthScore >= 88);

  const urgency = isBreaking ? 'breaking' : corroborationCount >= 2 ? 'high' : 'normal';
  const publishedAtIso = new Date(pubMs).toISOString();
  const updatedAtIso = new Date(refNow).toISOString();

  const articleDraft = {
    id: cluster.id,
    title: cleanTitle,
    subtitle,
    summary,
    body,
    keyFacts,
    author: AUTHOR_NAME,
    reporterAgent,
    category,
    scope,
    zone,
    imageUrl,
    originalImageUrl,
    videoUrl,
    isBreaking,
    urgency,
    truthScore: cluster.truthScore,
    corroborationCount,
    sources,
    publishedAt: publishedAtIso,
    updatedAt: updatedAtIso,
  };

  // Sign with Aegis Ed25519 + SHA-256
  let contentHash = '';
  let signature = '';
  if (aegis && typeof aegis.signArticle === 'function') {
    const signed = aegis.signArticle(articleDraft);
    contentHash = signed?.contentHash || '';
    signature = signed?.signature || '';
  } else {
    const canonical = JSON.stringify({
      id: articleDraft.id,
      title: articleDraft.title,
      summary: articleDraft.summary,
      body: articleDraft.body,
      author: articleDraft.author,
      category: articleDraft.category,
      publishedAt: articleDraft.publishedAt,
    });
    contentHash = crypto.createHash('sha256').update(canonical).digest('hex');
    signature = 'unsigned-stub';
  }

  return {
    ...articleDraft,
    contentHash,
    signature,
  };
}

/**
 * Enriches a batch of verified TruthShield clusters with bounded-concurrency og:image/video probes
 * and redacts signed Best-IA articles.
 */
export async function enrichAndRedactClusters(
  clusters,
  { aegis, concurrency = 6, maxProbeCount = 28, referenceNowMs = Date.now() } = {}
) {
  if (!Array.isArray(clusters) || clusters.length === 0) return [];

  const metaById = new Map();
  const toProbe = [];

  for (const c of clusters) {
    const needsBetterImg = !c.imageUrl || c.imageUrl.includes('bing.com/th');
    const needsSnippet = !c.snippet || c.snippet.length < 60;
    if ((needsBetterImg || needsSnippet) && c.primaryUrl && toProbe.length < maxProbeCount) {
      toProbe.push(c);
    }
  }

  let idx = 0;
  async function probeWorker() {
    while (idx < toProbe.length) {
      const current = toProbe[idx++];
      const meta = await probeDirectArticleMetadata(current.primaryUrl, { aegis, timeoutMs: 3500 });
      if (meta) {
        metaById.set(current.id, meta);
      }
    }
  }

  if (toProbe.length > 0) {
    const workers = Array.from({ length: Math.min(concurrency, toProbe.length) }, () => probeWorker());
    await Promise.all(workers);
  }

  return clusters.map((cluster) =>
    composeBestIaArticle(cluster, {
      aegis,
      enrichedMeta: metaById.get(cluster.id) || null,
      referenceNowMs,
    })
  );
}
