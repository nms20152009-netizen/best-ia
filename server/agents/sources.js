// server/agents/sources.js
// BEST-IA 24/7 Live RSS/Atom, Regional Guerrero Press & YouTube Feed Engine
// Zero external dependencies — built strictly on Node.js v24 built-in fetch, URL & AbortSignal.

export const CATEGORIES = [
  'politica',
  'deportes',
  'cultura',
  'turismo',
  'espectaculos',
  'policiaca',
];

export const CATEGORY_LABELS = {
  politica: 'Política',
  deportes: 'Deportes',
  cultura: 'Cultura',
  turismo: 'Turismo',
  espectaculos: 'Espectáculos',
  policiaca: 'Policíaca',
};

export const SCOPES = ['acapulco', 'guerrero', 'mexico'];

export const SCOPE_LABELS = {
  acapulco: 'Acapulco',
  guerrero: 'Guerrero',
  mexico: 'México',
};

function gnewsUrl(query) {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=es-419&gl=MX&ceid=MX:es-419`;
}

function bingNewsUrl(query) {
  return `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&mkt=es-MX`;
}

function ytChannelFeedUrl(channelId) {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
}

function ytSearchUrl(query) {
  // sp=CAI%3D sorts YouTube search results by upload date (most recent news coverage)
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=CAI%253D`;
}

/**
 * Live real-time feed catalog across all 6 mandatory Acapulco & Guerrero beats + YouTube TV.
 */
export const FEED_SOURCES = [
  // ==================== 1. POLÍTICA ====================
  {
    id: 'gnews-politica-aca',
    name: 'Google News México · Política Acapulco',
    category: 'politica',
    kind: 'rss',
    defaultPublisher: 'Prensa verificada vía Google News',
    url: gnewsUrl('Acapulco ("gobierno municipal" OR cabildo OR alcaldía OR Abelina OR "Congreso de Guerrero" OR ayuntamiento) when:3d'),
  },
  {
    id: 'gnews-ultima-hora-aca',
    name: 'Google News México · Última Hora Acapulco 24h',
    category: 'politica',
    kind: 'rss',
    defaultPublisher: 'Prensa verificada vía Google News',
    reclassifyByContent: true,
    url: gnewsUrl('Acapulco Guerrero when:24h'),
  },
  {
    id: 'bing-politica-aca',
    name: 'Red Informativa · Gobierno y Cabildo Acapulco',
    category: 'politica',
    kind: 'rss',
    defaultPublisher: 'Prensa Regional Guerrero',
    url: bingNewsUrl('Acapulco gobierno municipal cabildo alcaldia Congreso Guerrero'),
  },
  {
    id: 'elsur-guerrero-pol',
    name: 'El Sur de Acapulco · Guerrero y Política',
    category: 'politica',
    kind: 'rss',
    defaultPublisher: 'El Sur Acapulco',
    publisherUrl: 'https://suracapulco.mx',
    reclassifyByContent: true,
    url: 'https://suracapulco.mx/category/guerrero/feed/',
  },
  {
    id: 'quadratin-gro-general',
    name: 'Quadratín Guerrero · Red Estatal y Acapulco',
    category: 'politica',
    kind: 'rss',
    defaultPublisher: 'Quadratín Guerrero',
    publisherUrl: 'https://guerrero.quadratin.com.mx',
    reclassifyByContent: true,
    url: 'https://guerrero.quadratin.com.mx/feed/',
  },

  // ==================== 2. DEPORTES ====================
  {
    id: 'gnews-deportes-aca',
    name: 'Google News México · Deportes Acapulco',
    category: 'deportes',
    kind: 'rss',
    defaultPublisher: 'Prensa Deportiva México',
    url: gnewsUrl('Acapulco (deportes OR "Abierto Mexicano de Tenis" OR surf OR torneo OR maratón OR futbol OR clavados) Guerrero when:3d'),
  },
  {
    id: 'bing-deportes-aca',
    name: 'Red Deportiva · Acapulco y Guerrero',
    category: 'deportes',
    kind: 'rss',
    defaultPublisher: 'Prensa Deportiva Guerrero',
    url: bingNewsUrl('Acapulco torneo deporte tenis surf futbol competencia Guerrero'),
  },
  {
    id: 'elsur-deportes',
    name: 'El Sur de Acapulco · Deportes',
    category: 'deportes',
    kind: 'rss',
    defaultPublisher: 'El Sur Acapulco',
    publisherUrl: 'https://suracapulco.mx',
    url: 'https://suracapulco.mx/category/deportes/feed/',
  },

  // ==================== 3. CULTURA ====================
  {
    id: 'gnews-cultura-aca',
    name: 'Google News México · Cultura Acapulco',
    category: 'cultura',
    kind: 'rss',
    defaultPublisher: 'Prensa Cultural México',
    url: gnewsUrl('Acapulco (cultura OR "Fuerte de San Diego" OR festival OR exposición OR tradiciones OR sinfónica OR arte) Guerrero when:3d'),
  },
  {
    id: 'bing-cultura-aca',
    name: 'Red Cultural · Acapulco y Tradiciones de Guerrero',
    category: 'cultura',
    kind: 'rss',
    defaultPublisher: 'Prensa Cultural Guerrero',
    url: bingNewsUrl('Acapulco cultura festival Fuerte San Diego arte tradiciones Guerrero'),
  },
  {
    id: 'elsur-cultura',
    name: 'El Sur de Acapulco · Cultura',
    category: 'cultura',
    kind: 'rss',
    defaultPublisher: 'El Sur Acapulco',
    publisherUrl: 'https://suracapulco.mx',
    url: 'https://suracapulco.mx/category/cultura/feed/',
  },

  // ==================== 4. TURISMO ====================
  {
    id: 'gnews-turismo-aca',
    name: 'Google News México · Turismo Acapulco',
    category: 'turismo',
    kind: 'rss',
    defaultPublisher: 'Prensa Turística México',
    url: gnewsUrl('Acapulco (turismo OR "ocupación hotelera" OR "Zona Diamante" OR crucero OR "La Quebrada" OR playas OR Sectur) when:3d'),
  },
  {
    id: 'bing-turismo-aca',
    name: 'Red Turística · Bahía de Acapulco y Zona Diamante',
    category: 'turismo',
    kind: 'rss',
    defaultPublisher: 'Prensa Turística Guerrero',
    url: bingNewsUrl('Acapulco turismo ocupacion hotelera playas Diamante Quebrada cruceros'),
  },
  {
    id: 'quadratin-acapulco-tag',
    name: 'Quadratín Guerrero · Acapulco Directo',
    category: 'turismo',
    kind: 'rss',
    defaultPublisher: 'Quadratín Guerrero',
    publisherUrl: 'https://guerrero.quadratin.com.mx',
    reclassifyByContent: true,
    url: 'https://guerrero.quadratin.com.mx/tag/acapulco/feed/',
  },
  {
    id: 'digital-guerrero-aca',
    name: 'Digital Guerrero · Cobertura Acapulco',
    category: 'turismo',
    kind: 'rss',
    defaultPublisher: 'Digital Guerrero',
    publisherUrl: 'https://digitalguerrero.com.mx',
    reclassifyByContent: true,
    url: 'https://digitalguerrero.com.mx/category/acapulco/feed/',
  },

  // ==================== 5. ESPECTÁCULOS ====================
  {
    id: 'gnews-espectaculos-aca',
    name: 'Google News México · Espectáculos Acapulco',
    category: 'espectaculos',
    kind: 'rss',
    defaultPublisher: 'Prensa Espectáculos México',
    url: gnewsUrl('Acapulco (espectáculos OR "Arena GNP" OR "Forum Mundo Imperial" OR concierto OR música OR cantante OR artista OR cine OR entretenimiento OR festival OR gala OR show) when:3d'),
  },
  {
    id: 'bing-espectaculos-aca',
    name: 'Red Espectáculos · Arena GNP y Mundo Imperial Acapulco',
    category: 'espectaculos',
    kind: 'rss',
    defaultPublisher: 'Prensa Espectáculos México',
    url: bingNewsUrl('Acapulco concierto espectaculos Arena GNP Forum Mundo Imperial artistas evento'),
  },
  {
    id: 'elsoldeacapulco-oem',
    name: 'El Sol de Acapulco / OEM · Red Informativa',
    category: 'espectaculos',
    kind: 'rss',
    defaultPublisher: 'El Sol de Acapulco (OEM)',
    publisherUrl: 'https://www.elsoldeacapulco.com.mx',
    reclassifyByContent: true,
    url: 'https://www.elsoldeacapulco.com.mx/rss.xml',
  },

  // ==================== 6. POLICÍACA / SEGURIDAD / PROTECCIÓN CIVIL ====================
  {
    id: 'gnews-policiaca-aca',
    name: 'Google News México · Seguridad y Protección Civil Acapulco',
    category: 'policiaca',
    kind: 'rss',
    defaultPublisher: 'Prensa Seguridad México',
    url: gnewsUrl('Acapulco (seguridad OR "Protección Civil" OR vialidad OR Costera OR operativo OR Guardia Nacional OR Coyuca) when:24h'),
  },
  {
    id: 'bing-policiaca-aca',
    name: 'Red Seguridad y Vialidad · Costera y Coyuca',
    category: 'policiaca',
    kind: 'rss',
    defaultPublisher: 'Prensa Seguridad Guerrero',
    url: bingNewsUrl('Acapulco seguridad Proteccion Civil operativo Costera policiaca Coyuca'),
  },
  {
    id: 'elsur-acapulco-local',
    name: 'El Sur de Acapulco · Sección Acapulco',
    category: 'policiaca',
    kind: 'rss',
    defaultPublisher: 'El Sur Acapulco',
    publisherUrl: 'https://suracapulco.mx',
    reclassifyByContent: true,
    url: 'https://suracapulco.mx/category/acapulco/feed/',
  },
  {
    id: 'enfoque-informativo-aca',
    name: 'Enfoque Informativo · Acapulco y Guerrero',
    category: 'policiaca',
    kind: 'rss',
    defaultPublisher: 'Enfoque Informativo',
    publisherUrl: 'https://enfoqueinformativo.mx',
    reclassifyByContent: true,
    url: 'https://enfoqueinformativo.mx/feed/',
  },

  // ==================== 7. ESTADO DE GUERRERO (CHILPANCINGO, ZIHUATANEJO, TAXCO, IGUALA, REGIONES) ====================
  {
    id: 'gnews-guerrero-estatal',
    name: 'Google News México · Estado de Guerrero 24h',
    category: 'politica',
    defaultScope: 'guerrero',
    kind: 'rss',
    defaultPublisher: 'Prensa Estatal Guerrero',
    reclassifyByContent: true,
    url: gnewsUrl('(Chilpancingo OR Zihuatanejo OR Ixtapa OR Taxco OR Iguala OR "Costa Chica" OR "Costa Grande" OR "Tierra Caliente" OR "Montaña de Guerrero") Guerrero when:3d'),
  },
  {
    id: 'bing-guerrero-estatal',
    name: 'Red Estatal · Chilpancingo, Taxco, Iguala y Zihuatanejo',
    category: 'politica',
    defaultScope: 'guerrero',
    kind: 'rss',
    defaultPublisher: 'Prensa Estatal Guerrero',
    reclassifyByContent: true,
    url: bingNewsUrl('Guerrero Chilpancingo Zihuatanejo Taxco Iguala noticias hoy'),
  },

  // ==================== 8. MÉXICO NACIONAL (CDMX, ESTADOS, ECONOMÍA, POLÍTICA, DEPORTES, CULTURA, SEGURIDAD) ====================
  {
    id: 'gnews-mexico-portada',
    name: 'Google News México · Portada Nacional en Vivo',
    category: 'politica',
    defaultScope: 'mexico',
    kind: 'rss',
    defaultPublisher: 'Prensa Nacional México',
    reclassifyByContent: true,
    url: 'https://news.google.com/rss?hl=es-419&gl=MX&ceid=MX:es-419',
  },
  {
    id: 'gnews-mexico-politica-econ',
    name: 'Google News México · Política y Economía Nacional 24h',
    category: 'politica',
    defaultScope: 'mexico',
    kind: 'rss',
    defaultPublisher: 'Prensa Nacional México',
    url: gnewsUrl('(México OR CDMX OR Sheinbaum OR Senado OR Diputados OR Banxico OR economía) when:24h'),
  },
  {
    id: 'gnews-mexico-seguridad',
    name: 'Google News México · Seguridad Nacional 24h',
    category: 'policiaca',
    defaultScope: 'mexico',
    kind: 'rss',
    defaultPublisher: 'Prensa Nacional México',
    url: gnewsUrl('(México OR CDMX OR Jalisco OR Sinaloa OR Michoacán OR "Guardia Nacional" OR FGR) seguridad when:24h'),
  },
  {
    id: 'gnews-mexico-deportes',
    name: 'Google News México · Deportes Nacionales 24h',
    category: 'deportes',
    defaultScope: 'mexico',
    kind: 'rss',
    defaultPublisher: 'Prensa Deportiva México',
    url: gnewsUrl('("Liga MX" OR "Selección Mexicana" OR Chivas OR América OR Cruz Azul OR Pumas OR "Checo Pérez" OR boxeo mexicano) when:24h'),
  },
  {
    id: 'gnews-mexico-cultura-turismo',
    name: 'Google News México · Cultura y Turismo Nacional 3d',
    category: 'cultura',
    defaultScope: 'mexico',
    kind: 'rss',
    defaultPublisher: 'Prensa Cultural México',
    reclassifyByContent: true,
    url: gnewsUrl('(México OR CDMX OR Oaxaca OR Cancún OR Yucatán OR Guadalajara OR "Bellas Artes" OR INAH OR Sectur) (cultura OR turismo OR museo OR festival) when:3d'),
  },
  {
    id: 'gnews-mexico-espectaculos',
    name: 'Google News México · Espectáculos y Entretenimiento 24h',
    category: 'espectaculos',
    defaultScope: 'mexico',
    kind: 'rss',
    defaultPublisher: 'Prensa Espectáculos México',
    url: gnewsUrl('(México OR CDMX OR "Auditorio Nacional" OR "Estadio GNP") (concierto OR espectáculos OR cine OR cantante OR serie OR teatro) when:24h'),
  },
  {
    id: 'bing-mexico-nacional',
    name: 'Red Nacional · Noticias de México y Estados',
    category: 'politica',
    defaultScope: 'mexico',
    kind: 'rss',
    defaultPublisher: 'Prensa Nacional México',
    reclassifyByContent: true,
    url: bingNewsUrl('Mexico noticias hoy CDMX estados gobierno economia'),
  },

  // ==================== 9. YOUTUBE PUBLIC RSS & VIDEO FEEDS ====================
  {
    id: 'yt-rss-rtg-guerrero',
    name: 'RTG Noticias Guerrero · YouTube RSS Oficial',
    category: 'politica',
    kind: 'youtube_rss',
    defaultPublisher: 'RTG Noticias Guerrero',
    publisherUrl: 'https://www.youtube.com/channel/UCyEn8tDwvfbM9KgxTfFymOw',
    reclassifyByContent: true,
    url: ytChannelFeedUrl('UCyEn8tDwvfbM9KgxTfFymOw'),
  },
  {
    id: 'yt-rss-milenio',
    name: 'MILENIO Noticias · YouTube RSS Oficial',
    category: 'policiaca',
    kind: 'youtube_rss',
    defaultPublisher: 'MILENIO',
    publisherUrl: 'https://www.youtube.com/channel/UCFxHplbcoJK9m70c4VyTIxg',
    reclassifyByContent: true,
    url: ytChannelFeedUrl('UCFxHplbcoJK9m70c4VyTIxg'),
  },
  {
    id: 'yt-rss-quadratin',
    name: 'Quadratín Noticias · YouTube RSS Oficial',
    category: 'politica',
    kind: 'youtube_rss',
    defaultPublisher: 'Quadratín Noticias',
    publisherUrl: 'https://www.youtube.com/channel/UCbEX1fchynJfxZPs5XjC1ww',
    reclassifyByContent: true,
    url: ytChannelFeedUrl('UCbEX1fchynJfxZPs5XjC1ww'),
  },
  {
    id: 'yt-rss-imagen',
    name: 'Imagen Noticias · YouTube RSS Oficial',
    category: 'turismo',
    kind: 'youtube_rss',
    defaultPublisher: 'Imagen Noticias',
    publisherUrl: 'https://www.youtube.com/channel/UCcHtke0raf8vNYLM1Hbq3Jw',
    reclassifyByContent: true,
    url: ytChannelFeedUrl('UCcHtke0raf8vNYLM1Hbq3Jw'),
  },
  {
    id: 'yt-live-search-acapulco-general',
    name: 'YouTube Noticias México · Reportajes Acapulco en Vivo',
    category: 'turismo',
    kind: 'youtube_search',
    defaultPublisher: 'YouTube Prensa Verificada',
    reclassifyByContent: true,
    url: ytSearchUrl('Acapulco noticias Milenio OR Imagen OR Azteca OR Televisa OR Universal OR Quadratin OR RTG'),
  },
  {
    id: 'yt-live-search-acapulco-turismo-cultura',
    name: 'YouTube TV · Turismo, Deportes y Eventos Acapulco',
    category: 'turismo',
    kind: 'youtube_search',
    defaultPublisher: 'YouTube Prensa Verificada',
    reclassifyByContent: true,
    url: ytSearchUrl('Acapulco playas OR Quebrada OR Diamante OR Arena GNP OR turismo reportaje'),
  },
];

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  ntilde: 'ñ',
  Ntilde: 'Ñ',
  uuml: 'ü',
  Uuml: 'Ü',
  iquest: '¿',
  iexcl: '¡',
  laquo: '«',
  raquo: '»',
  ndash: '–',
  mdash: '—',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  hellip: '…',
  ordm: 'º',
  ordf: 'ª',
  deg: '°',
};

/**
 * Decodes XML/HTML named & numeric character entities cleanly without external libraries.
 */
export function decodeXmlEntities(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]{1,6});/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#([0-9]{1,7});/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]{2,10});/g, (full, name) => (name in NAMED_ENTITIES ? NAMED_ENTITIES[name] : full));
}

export function stripHtmlToText(html) {
  if (!html || typeof html !== 'string') return '';
  // Run entity decoding before & after stripping HTML tags because RSS descriptions often double-encode HTML
  const once = decodeXmlEntities(html);
  const noTags = once
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeXmlEntities(noTags)
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagValue(xmlBlock, tagNames) {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const m = xmlBlock.match(re);
    if (m && m[1] !== undefined) {
      return m[1].trim();
    }
  }
  return '';
}

function extractAllTagValues(xmlBlock, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'gi');
  const out = [];
  for (const m of xmlBlock.matchAll(re)) {
    const val = stripHtmlToText(m[1]);
    if (val) out.push(val);
  }
  return out;
}

function extractAttrFromTag(xmlBlock, tagPattern, attrName) {
  const re = new RegExp(`<${tagPattern}\\b[^>]*?\\b${attrName}=["']([^"']+)["'][^>]*>`, 'i');
  const m = xmlBlock.match(re);
  return m ? decodeXmlEntities(m[1].trim()) : '';
}

/**
 * Unwraps aggregator redirect URLs (such as Bing News apiclick) and normalizes canonical https:// links.
 */
export function normalizeCanonicalArticleUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let cleaned = decodeXmlEntities(rawUrl.trim());

  try {
    const parsed = new URL(cleaned);
    // Unwrap Bing News redirect wrapper to extract direct https:// publisher article URL
    if (parsed.hostname.endsWith('bing.com') && parsed.pathname.includes('apiclick')) {
      const inner = parsed.searchParams.get('url');
      if (inner) {
        cleaned = inner.trim();
      }
    }
  } catch {
    return '';
  }

  try {
    const finalUrl = new URL(cleaned);
    if (finalUrl.protocol === 'http:') {
      // Upgrade known HTTPS-capable press domains
      finalUrl.protocol = 'https:';
    }
    if (finalUrl.protocol !== 'https:') return '';
    // Strip noisy UTM tracking params so identical URLs deduplicate deterministically
    for (const key of [...finalUrl.searchParams.keys()]) {
      if (/^utm_|^fbclid$|^gclid$/i.test(key)) {
        finalUrl.searchParams.delete(key);
      }
    }
    return finalUrl.toString();
  } catch {
    return '';
  }
}

export function normalizeImageCandidateUrl(rawImgUrl) {
  if (!rawImgUrl || typeof rawImgUrl !== 'string') return null;
  let cleaned = decodeXmlEntities(rawImgUrl.trim());
  if (!cleaned || cleaned.startsWith('data:')) return null;
  if (cleaned.startsWith('//')) cleaned = 'https:' + cleaned;

  try {
    const u = new URL(cleaned);
    if (u.protocol === 'http:' && (u.hostname.endsWith('bing.com') || u.hostname.endsWith('ytimg.com'))) {
      u.protocol = 'https:';
    }
    if (u.protocol !== 'https:') return null;
    // Reject tiny 1x1 tracking pixels, Google News generic icons, or gravatars
    if (/1x1|pixel|spacer|blank\.gif|googleusercontent\.com\/.*=s0|lh3\.googleusercontent\.com\/J6_coFbogxhRI9iM864NL_liGXvsQp2AupsKei7z0cNNfDvGUmWUy20nuUhkREQyrpY4bEeIBuc/i.test(u.href)) {
      return null;
    }
    if (u.hostname.endsWith('bing.com') && u.pathname === '/th' && !u.searchParams.has('w')) {
      u.searchParams.set('w', '880');
      u.searchParams.set('h', '500');
      u.searchParams.set('c', '7');
    }
    return u.toString();
  } catch {
    return null;
  }
}

export function extractYouTubeVideoId(textOrUrl) {
  if (!textOrUrl || typeof textOrUrl !== 'string') return null;
  const directPatterns = [
    /(?:youtube\.com\/watch\?(?:[^"'\s]*&)?v=|youtu\.be\/|youtube(?:-nocookie)?\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/i,
    /<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/i,
    /yt:video:([A-Za-z0-9_-]{11})/i,
  ];
  for (const re of directPatterns) {
    const m = textOrUrl.match(re);
    if (m && m[1]) return m[1];
  }
  return null;
}

function parsePubDateToIso(rawDate, referenceNowMs = Date.now()) {
  if (!rawDate) return null;
  const cleaned = stripHtmlToText(rawDate);
  const ts = Date.parse(cleaned);
  if (!Number.isFinite(ts) || ts <= 0) {
    return null;
  }
  const ref = Number.isFinite(referenceNowMs) && referenceNowMs > 0 ? referenceNowMs : Date.now();
  // Guard against malformed future timestamps
  if (ts > ref + 15 * 60 * 1000) {
    return new Date(ref).toISOString();
  }
  return new Date(ts).toISOString();
}

function parseRelativeSpanishTimeToIso(relText, referenceNowMs = Date.now()) {
  const now = Number.isFinite(referenceNowMs) && referenceNowMs > 0 ? referenceNowMs : Date.now();
  if (!relText || typeof relText !== 'string') return null;
  const lower = relText.toLowerCase();
  const numMatch = lower.match(/(\d+)/);
  const n = numMatch ? parseInt(numMatch[1], 10) : 1;

  if (/segundo|seg\b/.test(lower)) return new Date(now - n * 1000).toISOString();
  if (/minuto|min\b/.test(lower)) return new Date(now - n * 60_000).toISOString();
  if (/hora|hr\b|\bh\b/.test(lower)) return new Date(now - n * 3_600_000).toISOString();
  if (/d[ií]a|day/.test(lower)) return new Date(now - n * 86_400_000).toISOString();
  if (/semana|week/.test(lower)) return new Date(now - n * 7 * 86_400_000).toISOString();
  if (/mes|month|\bm\b/.test(lower)) return new Date(now - n * 30 * 86_400_000).toISOString();
  if (/a[ñn]o|year/.test(lower)) return new Date(now - n * 365 * 86_400_000).toISOString();
  return null;
}

function extractImageFromBlock(block) {
  // 1. <media:content url="..."> or <media:thumbnail url="...">
  const mediaContent = extractAttrFromTag(block, 'media:content', 'url');
  const normMedia = normalizeImageCandidateUrl(mediaContent);
  if (normMedia) return normMedia;

  const mediaThumb = extractAttrFromTag(block, 'media:thumbnail', 'url');
  const normThumb = normalizeImageCandidateUrl(mediaThumb);
  if (normThumb) return normThumb;

  // 2. <enclosure url="..." type="image/...">
  const encUrl = extractAttrFromTag(block, 'enclosure', 'url');
  const encType = extractAttrFromTag(block, 'enclosure', 'type');
  if (encUrl && (!encType || encType.startsWith('image/') || /\.(jpe?g|png|webp|avif)(\?|$)/i.test(encUrl))) {
    const normEnc = normalizeImageCandidateUrl(encUrl);
    if (normEnc) return normEnc;
  }

  // 3. <News:Image>https://...</News:Image> (Bing News RSS)
  const newsImg = extractTagValue(block, ['News:Image', 'image']);
  if (newsImg && !newsImg.includes('<')) {
    const normNewsImg = normalizeImageCandidateUrl(newsImg);
    if (normNewsImg) return normNewsImg;
  }

  // 4. Embedded <img src="..."> inside <content:encoded> or <description>
  const decodedBlock = decodeXmlEntities(block);
  const imgMatch = decodedBlock.match(/<img\b[^>]*?\bsrc=["']([^"']+)["'][^>]*>/i);
  if (imgMatch && imgMatch[1]) {
    const normEmbedded = normalizeImageCandidateUrl(imgMatch[1]);
    if (normEmbedded) return normEmbedded;
  }

  return null;
}

/**
 * Classifies an Acapulco/Guerrero item into the best-matching beat among the 6 mandatory categories.
 */
export function classifyCategoryByContent(title, snippet, tagList = [], fallbackCategory = 'turismo') {
  const text = `${title || ''} ${snippet || ''} ${(tagList || []).join(' ')}`.toLowerCase();

  const rules = [
    {
      category: 'deportes',
      weight: 0,
      re: /\b(deporte|deportes|deportivo|deportiva|tenis|abierto mexicano|atp|surf|surfista|futbol|fútbol|torneo|campeonato|maratón|maraton|triatlón|nadador|natación|clavados|clavadista|boxeo|box|atleta|estadio|cancha|liga|copa\b|selección|medalla)\b/gi,
    },
    {
      category: 'espectaculos',
      weight: 0,
      re: /\b(espectáculo|espectaculos|concierto|arena gnp|forum mundo imperial|cantante|artista|farándula|farandula|actor|actriz|show\b|musical|gira\b|boleto|taquilla|escenario|comediante|estreno|alfombra roja|premiación)\b/gi,
    },
    {
      category: 'cultura',
      weight: 0,
      re: /\b(cultura|cultural|fuerte de san diego|museo|exposición|exposicion|sinfónica|sinfonica|orquesta|danza|teatro|literatura|libro|pintura|escultura|patrimonio|tradición|tradiciones|artesano|artesanía|folclor|arqueológic|historia|histórico|uagro|universidad|educación|rectora)\b/gi,
    },
    {
      category: 'policiaca',
      weight: 0,
      re: /\b(policía|policiaca|policíaca|seguridad pública|guardia nacional|ejército|marina|semar|sedena|fiscalía|fge|detenido|detienen|vinculan|operativo|vialidad|accidente|choque|incendio|protección civil|sismo|lluvia|tormenta|huracán|bloqueo|balacera|homicidio|delito|rescate|emergencia|patrulla)\b/gi,
    },
    {
      category: 'turismo',
      weight: 0,
      re: /\b(turismo|turista|turístico|turistica|ocupación hotelera|hotel|hoteles|playa|playas|crucero|cruceros|la quebrada|zona diamante|punta diamante|costera miguel alemán|puerto marqués|pie de la cuesta|barra vieja|vacaciones|puente vacacional|sectur|aeropuerto|vuelo|gastronomía|restaurante|yate|bahía)\b/gi,
    },
    {
      category: 'politica',
      weight: 0,
      re: /\b(política|politica|gobierno|gobernadora|evelyn salgado|alcaldesa|abelina|cabildo|ayuntamiento|congreso|diputado|diputada|senador|reforma|presupuesto|elección|ine\b|morena\b|pri\b|pan\b|prd\b|mc\b|secretaría general|municipio|síndico|regidor|obra pública|capama)\b/gi,
    },
  ];

  let bestCat = fallbackCategory;
  let bestScore = 0;

  for (const r of rules) {
    const matches = text.match(r.re);
    const score = matches ? matches.length : 0;
    if (score > bestScore) {
      bestScore = score;
      bestCat = r.category;
    }
  }

  return CATEGORIES.includes(bestCat) ? bestCat : 'turismo';
}

/**
 * Dependency-free RSS 2.0 & Atom 1.0 XML parser supporting CDATA, <item>/<entry>,
 * <source>, <News:Source>, <media:*>, <enclosure>, <yt:videoId>, and embedded HTML images.
 */
export function parseRssOrAtomXml(xmlText, feedMeta = {}, referenceNowMs = Date.now()) {
  if (!xmlText || typeof xmlText !== 'string') return [];

  const blocks = [];
  for (const m of xmlText.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    blocks.push({ type: 'item', xml: m[1] });
  }
  for (const m of xmlText.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi)) {
    blocks.push({ type: 'entry', xml: m[1] });
  }

  const parsedItems = [];

  for (const { type, xml } of blocks) {
    let rawTitle = stripHtmlToText(extractTagValue(xml, ['title']));
    if (!rawTitle) continue;

    // Extract link (<link>url</link> in RSS or <link href="url"/> in Atom)
    let rawLink = '';
    if (type === 'entry') {
      rawLink =
        extractAttrFromTag(xml, 'link[^>]*rel=["\']alternate["\']', 'href') ||
        extractAttrFromTag(xml, 'link', 'href') ||
        extractTagValue(xml, ['link']);
    } else {
      rawLink = extractTagValue(xml, ['link']) || extractAttrFromTag(xml, 'link', 'href');
    }

    const ytId =
      extractYouTubeVideoId(xml) ||
      extractYouTubeVideoId(rawLink);

    if (!rawLink && ytId) {
      rawLink = `https://www.youtube.com/watch?v=${ytId}`;
    }

    const canonicalUrl = normalizeCanonicalArticleUrl(rawLink);
    if (!canonicalUrl) continue;

    // Extract publisher source name & URL
    let sourceName =
      stripHtmlToText(extractTagValue(xml, ['source', 'News:Source'])) ||
      stripHtmlToText(extractTagValue(xml, ['name'])) ||
      '';
    let sourceSiteUrl = extractAttrFromTag(xml, 'source', 'url') || feedMeta.publisherUrl || '';

    // Google News titles often end with " - Publisher Name"
    const dashMatch = rawTitle.match(/^([\s\S]{15,}?)\s+-\s+([^-|]{2,45})$/);
    if (dashMatch) {
      const candidateTitle = dashMatch[1].trim();
      const candidatePub = dashMatch[2].trim();
      if (!sourceName || /google news/i.test(sourceName)) {
        sourceName = candidatePub;
      }
      rawTitle = candidateTitle;
    }

    if (!sourceName) {
      sourceName = feedMeta.defaultPublisher || 'Prensa Regional Acapulco';
    }

    // Extract description / content
    const rawDescHtml = extractTagValue(xml, ['content:encoded', 'media:description', 'description', 'summary', 'content']);
    let cleanSnippet = stripHtmlToText(rawDescHtml);

    // Strip WordPress trailing "El cargo ... apareció primero en ..." or "Source" boilerplate
    cleanSnippet = cleanSnippet
      .replace(/\s*El cargo\s+[\s\S]*?apareció primero en[\s\S]*$/i, '')
      .replace(/\s*La entrada\s+[\s\S]*?se publicó primero en[\s\S]*$/i, '')
      .replace(/\s*Source\s*$/i, '')
      .trim();

    // Detect Google News boilerplate description that merely repeats the headline + publisher
    const normTitlePrefix = rawTitle.toLowerCase().slice(0, 38);
    if (
      cleanSnippet &&
      cleanSnippet.toLowerCase().startsWith(normTitlePrefix) &&
      cleanSnippet.length <= rawTitle.length + sourceName.length + 25
    ) {
      cleanSnippet = '';
    }

    const pubDateRaw = extractTagValue(xml, ['pubDate', 'published', 'updated', 'dc:date']);
    const publishedAt = parsePubDateToIso(pubDateRaw, referenceNowMs);
    if (!publishedAt) continue;

    const tags = extractAllTagValues(xml, 'category');
    let imageUrl = extractImageFromBlock(xml);
    if (!imageUrl && ytId) {
      imageUrl = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
    }

    const category = feedMeta.reclassifyByContent
      ? classifyCategoryByContent(rawTitle, cleanSnippet, tags, feedMeta.category)
      : feedMeta.category || classifyCategoryByContent(rawTitle, cleanSnippet, tags, 'turismo');

    parsedItems.push({
      feedId: feedMeta.id || 'rss',
      feedName: feedMeta.name || sourceName,
      title: rawTitle,
      snippet: cleanSnippet,
      url: canonicalUrl,
      sourceName,
      sourceSiteUrl,
      publishedAt,
      category,
      defaultScope: feedMeta.defaultScope || null,
      tags,
      imageUrl,
      youtubeVideoId: ytId || null,
    });
  }

  return parsedItems;
}

const VERIFIED_YOUTUBE_NEWS_CHANNELS = new RegExp(
  'milenio|imagen noticias|azteca noticias|n\\+|nmás|televisa|forotv|el universal|unotv|uno tv|excélsior|excelsior|adn40|adn 40|quadratín|quadratin|rtg|radio y televisión de guerrero|el sur|sol de acapulco|aristegui|lópez-dóriga|lopez-doriga|proceso|jornada|reforma|financiero|infobae|radio fórmula|grupo fórmula|heraldo|telediario|espn|tudn|claro sports|abierto mexicano',
  'i'
);

/**
 * Parses YouTube's public search page ytInitialData JSON to extract real, playable Acapulco news videos
 * from verified Mexican news outlets.
 */
export function parseYouTubeSearchHtml(htmlText, feedMeta = {}, referenceNowMs = Date.now()) {
  if (!htmlText || typeof htmlText !== 'string') return [];
  const m = htmlText.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});<\/script>/);
  if (!m || !m[1]) return [];

  let data;
  try {
    data = JSON.parse(m[1]);
  } catch {
    return [];
  }

  const sections =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const results = [];

  for (const sec of sections) {
    const contents = sec?.itemSectionRenderer?.contents || [];
    for (const entry of contents) {
      const v = entry?.videoRenderer;
      if (!v || !v.videoId || !/^[A-Za-z0-9_-]{11}$/.test(v.videoId)) continue;

      const title = (v.title?.runs || []).map((r) => r.text).join('').trim();
      const channelName = (v.ownerText?.runs?.[0]?.text || v.longBylineText?.runs?.[0]?.text || '').trim();
      const channelId =
        v.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
        v.longBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
        '';

      if (!title || !channelName) continue;
      // Enforce verified news broadcaster check so random personal vlogs never enter the newsroom
      if (!VERIFIED_YOUTUBE_NEWS_CHANNELS.test(channelName)) continue;

      const snippetRuns =
        v.detailedMetadataSnippets?.[0]?.snippetText?.runs ||
        v.descriptionSnippet?.runs ||
        [];
      const snippet = snippetRuns.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
      const relTime = v.publishedTimeText?.simpleText || '';
      const publishedAt = parseRelativeSpanishTimeToIso(relTime, referenceNowMs);
      if (!publishedAt) continue;

      const category = classifyCategoryByContent(title, snippet, [channelName], feedMeta.category || 'turismo');

      results.push({
        feedId: feedMeta.id || 'yt-search',
        feedName: feedMeta.name || 'YouTube Prensa Verificada',
        title,
        snippet,
        url: `https://www.youtube.com/watch?v=${v.videoId}`,
        sourceName: `${channelName} (Video)`,
        sourceSiteUrl: channelId ? `https://www.youtube.com/channel/${channelId}` : 'https://www.youtube.com',
        publishedAt,
        category,
        tags: ['Video', channelName],
        imageUrl: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        youtubeVideoId: v.videoId,
      });

      if (results.length >= 14) break;
    }
    if (results.length >= 14) break;
  }

  return results;
}

/**
 * Safely checks URL via Aegis SSRF validator (supports sync/async boolean or object return shapes).
 */
export async function checkSafeExternalUrl(aegis, urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  const h = parsed.hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '[::1]' ||
    h === '[::]' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
  ) {
    return false;
  }

  if (aegis && typeof aegis.validateSafeFetchUrl === 'function') {
    try {
      const verdict = await aegis.validateSafeFetchUrl(urlStr);
      if (verdict === false) return false;
      if (verdict && typeof verdict === 'object') {
        if (verdict.ok === false || verdict.valid === false || verdict.safe === false) return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Fetches a single live feed with strict timeout and zero external dependencies.
 */
export async function fetchSingleFeed(feed, { aegis, timeoutMs = 6000, maxItemsPerFeed = 18 } = {}) {
  const safe = await checkSafeExternalUrl(aegis, feed.url);
  if (!safe) {
    return { feedId: feed.id, ok: false, items: [], error: 'URL rechazada por filtro SSRF' };
  }

  try {
    const res = await fetch(feed.url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 BEST-IA-Newsroom/1.0',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8, */*;q=0.5',
        'Accept-Language': 'es-MX,es-419;q=0.9,es;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      return { feedId: feed.id, ok: false, items: [], serverTimeMs: null, error: `HTTP ${res.status}` };
    }

    const headerDateRaw = res.headers.get('date');
    const parsedHeaderMs = headerDateRaw ? Date.parse(headerDateRaw) : NaN;
    const serverTimeMs = Number.isFinite(parsedHeaderMs) && parsedHeaderMs > 1_700_000_000_000 ? parsedHeaderMs : null;
    const effectiveNowMs = serverTimeMs || Date.now();

    const body = await res.text();
    const parsed =
      feed.kind === 'youtube_search'
        ? parseYouTubeSearchHtml(body, feed, effectiveNowMs)
        : parseRssOrAtomXml(body, feed, effectiveNowMs);

    return {
      feedId: feed.id,
      feedName: feed.name,
      category: feed.category,
      ok: true,
      serverTimeMs,
      items: parsed.slice(0, maxItemsPerFeed),
    };
  } catch (err) {
    return {
      feedId: feed.id,
      feedName: feed.name,
      category: feed.category,
      ok: false,
      serverTimeMs: null,
      items: [],
      error: err?.message || 'Error de red',
    };
  }
}

/**
 * Fetches multiple feeds with bounded concurrency so all 6 beats resolve within seconds.
 * Captures real-world reference time from HTTP Date headers (median) so local clock skew never breaks freshness.
 */
export async function fetchFeedBatch(feeds, { aegis, concurrency = 7, timeoutMs = 6000, maxItemsPerFeed = 18 } = {}) {
  const list = Array.isArray(feeds) ? feeds : FEED_SOURCES;
  const results = new Array(list.length);
  let cursor = 0;

  async function worker() {
    while (cursor < list.length) {
      const idx = cursor++;
      results[idx] = await fetchSingleFeed(list[idx], { aegis, timeoutMs, maxItemsPerFeed });
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, list.length) }, () => worker());
  await Promise.all(workers);

  const allItems = [];
  const serverTimes = [];
  let activeFeeds = 0;
  for (const r of results) {
    if (r && r.ok) {
      activeFeeds++;
      allItems.push(...r.items);
      if (Number.isFinite(r.serverTimeMs)) {
        serverTimes.push(r.serverTimeMs);
      }
    }
  }

  let referenceNowMs = Date.now();
  if (serverTimes.length > 0) {
    serverTimes.sort((a, b) => a - b);
    referenceNowMs = serverTimes[Math.floor(serverTimes.length / 2)];
  }

  return {
    feedResults: results,
    activeFeeds,
    totalFeeds: list.length,
    referenceNowMs,
    items: allItems,
  };
}
