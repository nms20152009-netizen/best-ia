/**
 * BEST-IA · Interactive 3D WebGL Digital Twin & Live Geospatial News Radar
 * Region: Acapulco Bay · Estado de Guerrero · México Nacional (24/7)
 * Zero external CDN dependencies — strict CSP `script-src 'self'` compliant.
 */

import * as THREE from '/vendor/three.module.min.js';

// ============================================================================
// 1. GEOGRAPHIC CONSTANTS, CATEGORY PALETTE & ACAPULCO / GUERRERO / MÉXICO ZONES
// ============================================================================

const GEO_BOUNDS = Object.freeze({
  minLat: 16.55,
  maxLat: 21.40,
  minLng: -104.20,
  maxLng: -98.60,
  centerLat: 16.845,
  centerLng: -99.885,
});

// Nonlinear asinh focal projection parameters:
// Keeps Bahía de Santa Lucía (Acapulco) detailed in the center-south foreground (z = +14)
// while smoothly compressing ALL of Guerrero (Chilpancingo, Zihuatanejo, Taxco, Iguala)
// and México Nacional (CDMX, Estados) onto the 132 x 114 tactical holographic table.
const PROJ = Object.freeze({
  focalLng: 0.085,
  scaleX: 12.2,
  focalLat: 0.075,
  scaleZ: 12.8,
  bayOffsetZ: 14.0,
  tableWidth: 132,
  tableDepth: 114,
});

const CATEGORY_COLORS = Object.freeze({
  politica: '#3B82F6',     // Electric Blue
  deportes: '#10B981',     // Emerald Green
  cultura: '#A855F7',      // Royal Violet
  turismo: '#06B6D4',      // Pacific Cyan
  espectaculos: '#EC4899', // Neon Magenta
  policiaca: '#EF4444',    // Alert Crimson
  default: '#00F0FF',
});

const CATEGORY_LABELS = Object.freeze({
  politica: 'POLÍTICA',
  deportes: 'DEPORTES',
  cultura: 'CULTURA',
  turismo: 'TURISMO',
  espectaculos: 'ESPECTÁCULOS',
  policiaca: 'POLICÍACA',
});

const ZONES = Object.freeze([
  {
    slug: 'quebrada',
    name: 'La Quebrada',
    shortLabel: 'La Quebrada',
    lat: 16.8461,
    lng: -99.9158,
    primary: true,
    camRadius: 24,
    camTheta: -0.36,
    camPhi: 0.82,
  },
  {
    slug: 'centro',
    name: 'Centro / Zócalo',
    shortLabel: 'Centro',
    lat: 16.8494,
    lng: -99.9089,
    primary: true,
    camRadius: 24,
    camTheta: -0.18,
    camPhi: 0.80,
  },
  {
    slug: 'zona-dorada',
    name: 'Zona Dorada',
    shortLabel: 'Zona Dorada',
    lat: 16.8565,
    lng: -99.8630,
    primary: true,
    camRadius: 25,
    camTheta: 0.14,
    camPhi: 0.80,
  },
  {
    slug: 'puerto-marques',
    name: 'Puerto Marqués',
    shortLabel: 'Puerto Marqués',
    lat: 16.7972,
    lng: -99.8267,
    primary: true,
    camRadius: 25,
    camTheta: 0.28,
    camPhi: 0.82,
  },
  {
    slug: 'diamante',
    name: 'Zona Diamante',
    shortLabel: 'Zona Diamante',
    lat: 16.7825,
    lng: -99.8115,
    primary: true,
    camRadius: 27,
    camTheta: 0.34,
    camPhi: 0.84,
  },
  {
    slug: 'pie-de-la-cuesta',
    name: 'Pie de la Cuesta',
    shortLabel: 'Pie de la Cuesta',
    lat: 16.8906,
    lng: -99.9722,
    primary: true,
    camRadius: 28,
    camTheta: -0.32,
    camPhi: 0.84,
  },
  {
    slug: 'coyuca',
    name: 'Coyuca de Benítez',
    shortLabel: 'Coyuca',
    lat: 17.0089,
    lng: -100.0881,
    primary: true,
    camRadius: 32,
    camTheta: -0.28,
    camPhi: 0.86,
  },
  {
    slug: 'renacimiento',
    name: 'Renacimiento',
    shortLabel: 'Renacimiento',
    lat: 16.8980,
    lng: -99.8450,
    primary: false,
    camRadius: 28,
    camTheta: 0.12,
    camPhi: 0.78,
  },
  {
    slug: 'barra-vieja',
    name: 'Barra Vieja',
    shortLabel: 'Barra Vieja',
    lat: 16.6950,
    lng: -99.6450,
    primary: false,
    camRadius: 31,
    camTheta: 0.32,
    camPhi: 0.84,
  },
  {
    slug: 'autopista-del-sol',
    name: 'Autopista del Sol',
    shortLabel: 'Autopista del Sol',
    lat: 17.0500,
    lng: -99.7800,
    primary: false,
    camRadius: 33,
    camTheta: 0.08,
    camPhi: 0.82,
  },
  {
    slug: 'costa-grande',
    name: 'Costa Grande',
    shortLabel: 'Costa Grande',
    lat: 17.2000,
    lng: -100.4500,
    primary: false,
    camRadius: 34,
    camTheta: -0.35,
    camPhi: 0.86,
  },
  {
    slug: 'costa-chica',
    name: 'Costa Chica',
    shortLabel: 'Costa Chica',
    lat: 16.6800,
    lng: -99.1000,
    primary: false,
    camRadius: 34,
    camTheta: 0.36,
    camPhi: 0.86,
  },
  // --- Wider Estado de Guerrero ---
  {
    slug: 'chilpancingo',
    name: 'Chilpancingo, Gro.',
    shortLabel: 'Chilpancingo',
    lat: 17.5506,
    lng: -99.5058,
    primary: true,
    camRadius: 34,
    camTheta: 0.16,
    camPhi: 0.82,
  },
  {
    slug: 'zihuatanejo',
    name: 'Zihuatanejo / Ixtapa',
    shortLabel: 'Zihuatanejo',
    lat: 17.6417,
    lng: -101.5517,
    primary: true,
    camRadius: 36,
    camTheta: -0.34,
    camPhi: 0.84,
  },
  {
    slug: 'taxco',
    name: 'Taxco de Alarcón',
    shortLabel: 'Taxco',
    lat: 18.5564,
    lng: -99.6050,
    primary: true,
    camRadius: 36,
    camTheta: 0.12,
    camPhi: 0.80,
  },
  {
    slug: 'iguala',
    name: 'Iguala de la Independencia',
    shortLabel: 'Iguala',
    lat: 18.3444,
    lng: -99.5397,
    primary: false,
    camRadius: 35,
    camTheta: 0.14,
    camPhi: 0.82,
  },
  // --- México Nacional ---
  {
    slug: 'cdmx-nacional',
    name: 'CDMX · México Nacional',
    shortLabel: 'CDMX · México',
    lat: 19.4326,
    lng: -99.1332,
    primary: true,
    camRadius: 40,
    camTheta: 0.18,
    camPhi: 0.80,
  },
  {
    slug: 'estados-mexico',
    name: 'Estados · México',
    shortLabel: 'Estados · México',
    lat: 20.6597,
    lng: -103.3496,
    primary: false,
    camRadius: 44,
    camTheta: -0.26,
    camPhi: 0.82,
  },
]);

const LANDMARKS = Object.freeze([
  { slug: 'acapulco-bay', shortLabel: 'Acapulco', lat: 16.8420, lng: -99.8840, primary: true },
  { slug: 'isla-roqueta', shortLabel: 'Isla Roqueta', lat: 16.8208, lng: -99.9055, primary: false },
  { slug: 'cerro-veladero', shortLabel: 'El Veladero', lat: 16.8860, lng: -99.8840, primary: false },
]);

const ZONE_BY_SLUG = new Map();
for (const z of ZONES) {
  ZONE_BY_SLUG.set(z.slug, z);
}

// ============================================================================
// 2. NONLINEAR FOCAL PROJECTION & PROCEDURAL ACAPULCO TOPOGRAPHY
// ============================================================================

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function hashString(str) {
  const s = String(str || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Projects geographic (lat, lng) into 3D world (x, z) coordinates with
 * smooth asinh nonlinear compression centered on Bahía de Santa Lucía.
 * +x = East (+lng), -z = North (+lat), +z = South (Pacific Ocean).
 */
function latLngToWorld(lat, lng) {
  const safeLat = clamp(Number.isFinite(lat) ? lat : GEO_BOUNDS.centerLat, 16.45, 22.0);
  const safeLng = clamp(Number.isFinite(lng) ? lng : GEO_BOUNDS.centerLng, -105.0, -98.0);
  const dLng = safeLng - GEO_BOUNDS.centerLng;
  const dLat = safeLat - GEO_BOUNDS.centerLat;

  const x = PROJ.scaleX * Math.asinh(dLng / PROJ.focalLng);
  const z = PROJ.bayOffsetZ - PROJ.scaleZ * Math.asinh(dLat / PROJ.focalLat);
  return {
    x: clamp(x, -PROJ.tableWidth * 0.485, PROJ.tableWidth * 0.485),
    z: clamp(z, -PROJ.tableDepth * 0.485, PROJ.tableDepth * 0.485),
  };
}

/**
 * Exact analytical inverse of latLngToWorld for terrain mesh generation & cursor telemetry.
 */
function worldToLatLng(x, z) {
  const lng = GEO_BOUNDS.centerLng + PROJ.focalLng * Math.sinh(x / PROJ.scaleX);
  const lat = GEO_BOUNDS.centerLat + PROJ.focalLat * Math.sinh((PROJ.bayOffsetZ - z) / PROJ.scaleZ);
  return { lat, lng };
}

function gaussian2D(lat, lng, cLat, cLng, rLat, rLng) {
  const dy = (lat - cLat) / rLat;
  const dx = (lng - cLng) / rLng;
  const d2 = dx * dx + dy * dy;
  return d2 > 14 ? 0 : Math.exp(-d2);
}

function rotatedGaussian2D(lat, lng, cLat, cLng, rMajor, rMinor, angleRad) {
  const dLng = lng - cLng;
  const dLat = lat - cLat;
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const u = (dLng * cosA + dLat * sinA) / rMajor;
  const v = (-dLng * sinA + dLat * cosA) / rMinor;
  const d2 = u * u + v * v;
  return d2 > 14 ? 0 : Math.exp(-d2);
}

function ridgeNoise(lat, lng) {
  // Deterministic multi-octave trigonometric ridge FBM (fast & smooth derivatives)
  const p1 = Math.sin(lng * 115.0 + lat * 82.0) * Math.cos(lat * 128.0 - lng * 64.0);
  const p2 = Math.sin(lng * 260.0 - lat * 195.0) * Math.cos(lat * 240.0 + lng * 170.0);
  const p3 = Math.sin(lng * 520.0 + lat * 460.0);
  const r1 = 1.0 - Math.abs(p1);
  const r2 = 1.0 - Math.abs(p2);
  return r1 * 0.58 + r2 * 0.28 + p3 * 0.14;
}

/**
 * Geo-accurate procedural elevation model of Acapulco Bay & Guerrero surroundings.
 * Returns elevation in world Y units:
 *   y < 0.0  -> Pacific Ocean, Bahía de Santa Lucía, Puerto Marqués & coastal lagoons
 *   y = 0.0  -> Sea level shoreline
 *   y > 0.0  -> Beaches, coastal cliffs, Isla de la Roqueta, Cerro del Veladero & Sierra Madre
 */
function getTerrainElevation(lat, lng) {
  // 1. Mexican Pacific WNW-to-ESE regional coastline baseline (Costa Chica -> Acapulco -> Zihuatanejo -> Occidente)
  const u = lng - GEO_BOUNDS.centerLng;
  const trend = u < 0
    ? -0.45 * u + 0.14 * Math.tanh(-u / 0.45) * 0.45
    : -0.68 * Math.tanh(u / 0.34) * 0.34;
  const coastLat = 16.828 + trend + 0.0032 * Math.sin(lng * 42.0);
  const inland = lat - coastLat;

  // Base shelf: ocean abyssal slope vs coastal plain rising smoothly into Sierra Madre del Sur & Eje Neovolcánico
  let elev;
  if (inland < 0) {
    elev = -3.4 * Math.tanh(-inland / 0.028) - 0.12;
  } else {
    const coastalPlain = 1.05 * Math.tanh(inland / 0.011);
    const sierraRise = 5.4 * Math.tanh(Math.pow(inland / 0.32, 1.15));
    elev = 0.22 + coastalPlain + sierraRise;
  }

  // Zihuatanejo / Ixtapa coastal headland & bay framing
  elev += 1.85 * gaussian2D(lat, lng, 17.6480, -101.5450, 0.075, 0.095);

  // Sculpted highland basins for Chilpancingo, Iguala, Taxco & Valle de México (CDMX)
  elev -= 1.35 * gaussian2D(lat, lng, 17.5506, -99.5058, 0.095, 0.110);
  elev -= 1.10 * gaussian2D(lat, lng, 18.3444, -99.5397, 0.110, 0.120);
  elev += 1.40 * gaussian2D(lat, lng, 18.5564, -99.6050, 0.105, 0.115);
  elev -= 1.25 * gaussian2D(lat, lng, 19.4326, -99.1332, 0.180, 0.220);

  // 2. Península de Las Playas / Caleta & La Quebrada rocky promontory (west arm of Bay)
  elev += 4.15 * gaussian2D(lat, lng, 16.8375, -99.9095, 0.0135, 0.0125);
  elev += 1.95 * gaussian2D(lat, lng, 16.8465, -99.9165, 0.0095, 0.0095);

  // 3. Península Las Brisas / Punta Bruja / Escénica ridge (east arm of Bay)
  elev += 4.55 * rotatedGaussian2D(lat, lng, 16.8275, -99.8535, 0.021, 0.0125, -0.55);

  // 4. Carve Bahía de Santa Lucía (Acapulco Bay iconic semicircular bowl + Boca Grande mouth)
  const bayBowl = gaussian2D(lat, lng, 16.8360, -99.8820, 0.0190, 0.0225);
  const bayMouth = gaussian2D(lat, lng, 16.8165, -99.8835, 0.0175, 0.0130);
  elev -= 4.30 * bayBowl + 3.25 * bayMouth;

  // 5. Boca Chica narrow turquoise channel between Caleta and Isla de la Roqueta
  elev -= 2.65 * gaussian2D(lat, lng, 16.8276, -99.9055, 0.0031, 0.0078);

  // 6. Isla de la Roqueta rising proudly at the southwest bay entrance
  elev += 5.55 * rotatedGaussian2D(lat, lng, 16.8208, -99.9055, 0.0085, 0.0043, -0.18);

  // 7. Punta Diamante headland & Bahía de Puerto Marqués horseshoe cove
  elev += 3.45 * rotatedGaussian2D(lat, lng, 16.7760, -99.8395, 0.0145, 0.0082, -0.25);
  elev -= 3.65 * gaussian2D(lat, lng, 16.7935, -99.8395, 0.0082, 0.0082);

  // 8. Iconic Amphitheater Mountains wrapping Acapulco Bay:
  //    Cerro del Veladero, Cumbres de Llano Largo & Palma Sola western sierra
  const veladeroCore = gaussian2D(lat, lng, 16.8855, -99.8845, 0.021, 0.032);
  const veladeroEast = rotatedGaussian2D(lat, lng, 16.8560, -99.8330, 0.024, 0.016, -0.65);
  const veladeroWest = rotatedGaussian2D(lat, lng, 16.8760, -99.9340, 0.025, 0.016, 0.45);
  elev += 6.10 * veladeroCore + 4.40 * veladeroEast + 4.10 * veladeroWest;

  // 9. Urban Sabana / Renacimiento valley basin north-northeast of Cerro del Veladero
  elev -= 2.15 * gaussian2D(lat, lng, 16.8990, -99.8440, 0.016, 0.020);

  // 10. Laguna de Coyuca (NW) & Laguna de Tres Palos (SE) shimmering coastal lagoons
  elev -= 2.10 * rotatedGaussian2D(lat, lng, 16.9370, -100.0240, 0.038, 0.012, -0.50);
  elev -= 2.20 * rotatedGaussian2D(lat, lng, 16.7660, -99.7220, 0.048, 0.014, -0.45);

  // 11. Mountain ridge sculptural micro-relief (applied only on elevated land)
  const noise = ridgeNoise(lat, lng);
  if (elev > 0.35) {
    const mountainFactor = clamp((elev - 0.35) / 4.2, 0, 1.35);
    elev += (noise - 0.38) * 1.65 * mountainFactor;
  } else {
    elev += (noise - 0.5) * 0.14;
  }

  return clamp(elev, -4.2, 11.2);
}

/**
 * Ensures any zone/beacon coordinate sits above sea level on coastal land.
 */
function getSurfaceBeaconY(lat, lng) {
  return Math.max(0.28, getTerrainElevation(lat, lng));
}

// ============================================================================
// 3. COASTAL HIGHWAY CORRIDOR DEFINITIONS (GEO-ACCURATE SPLINES)
// ============================================================================

const HIGHWAY_CORRIDORS = Object.freeze([
  {
    name: 'Costera Miguel Alemán',
    color: '#00F0FF',
    opacity: 0.92,
    points: [
      [16.8325, -99.9065], // Caleta
      [16.8461, -99.9145], // Quebrada / Sinfonía
      [16.8495, -99.9082], // Centro / Zócalo
      [16.8562, -99.8950], // Parque Papagayo / Hornos
      [16.8582, -99.8760], // Condesa / Diana
      [16.8555, -99.8605], // Zona Dorada / Icacos
      [16.8455, -99.8515], // Base Naval
    ],
  },
  {
    name: 'Escénica y Blvd. de las Naciones (Diamante)',
    color: '#F59E0B',
    opacity: 0.85,
    points: [
      [16.8455, -99.8515], // Base Naval
      [16.8285, -99.8490], // Las Brisas Escénica
      [16.8090, -99.8350], // Cima Escénica
      [16.7980, -99.8250], // Glorieta Puerto Marqués
      [16.7825, -99.8115], // Zona Diamante
      [16.7560, -99.7620], // Aeropuerto / Blvd Naciones
      [16.6960, -99.6450], // Barra Vieja
      [16.6800, -99.1000], // Corredor Costa Chica
    ],
  },
  {
    name: 'Autopista del Sol · Guerrero – CDMX',
    color: '#10B981',
    opacity: 0.85,
    points: [
      [16.8575, -99.8820], // Salida Maxitúnel Acapulco
      [16.8980, -99.8450], // Renacimiento / Zapata
      [17.0500, -99.7800], // Autopista del Sol Sur
      [17.5506, -99.5058], // Chilpancingo
      [18.3444, -99.5397], // Iguala
      [18.5564, -99.6050], // Taxco
      [19.4326, -99.1332], // CDMX · México Nacional
    ],
  },
  {
    name: 'Corredor Pacífico · Costa Grande – Zihuatanejo – Occidente',
    color: '#38BDF8',
    opacity: 0.82,
    points: [
      [16.8495, -99.9095], // Centro Acapulco
      [16.8906, -99.9722], // Pie de la Cuesta
      [17.0089, -100.0881], // Coyuca de Benítez
      [17.2000, -100.4500], // Costa Grande
      [17.6417, -101.5517], // Zihuatanejo / Ixtapa
      [20.6597, -103.3496], // Estados · México
    ],
  },
]);

// ============================================================================
// 4. CUSTOM GLSL SHADERS (TERRAIN TOPOGRAPHY + PACIFIC FRESNEL OCEAN)
// ============================================================================

const TERRAIN_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vElev;

  void main() {
    vElev = position.y;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const DEFAULT_FESTIVITY_THEME = Object.freeze({
  active: false,
  id: 'default',
  primary: '#00F0FF',
  secondary: '#10B981',
  accent: '#38BDF8',
  particleStyle: 'stars',
});

function parseSafeHexColor(colorStr, fallbackHex) {
  if (typeof colorStr !== 'string' || !colorStr.trim()) return fallbackHex;
  const trimmed = colorStr.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) return trimmed;
  return fallbackHex;
}

function normalizeFestivityTheme(festivity) {
  if (!festivity || typeof festivity !== 'object' || festivity.active === false || !festivity.id || festivity.id === 'default') {
    return DEFAULT_FESTIVITY_THEME;
  }
  const palette = festivity.palette && typeof festivity.palette === 'object' ? festivity.palette : {};
  const rawStyle = typeof festivity.particleStyle === 'string' ? festivity.particleStyle.toLowerCase() : 'stars';
  const validStyles = new Set(['stars', 'snow', 'petals', 'tricolor', 'sparkles']);
  return {
    active: true,
    id: String(festivity.id),
    primary: parseSafeHexColor(palette.primary, DEFAULT_FESTIVITY_THEME.primary),
    secondary: parseSafeHexColor(palette.secondary, DEFAULT_FESTIVITY_THEME.secondary),
    accent: parseSafeHexColor(palette.accent, DEFAULT_FESTIVITY_THEME.accent),
    particleStyle: validStyles.has(rawStyle) ? rawStyle : 'stars',
  };
}

const TERRAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uRadarAngle;
  uniform vec3 uSweepTint;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vElev;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 L1 = normalize(vec3(-0.48, 0.78, 0.40));
    vec3 L2 = normalize(vec3(0.55, 0.45, -0.65));
    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);

    // Base volcanic obsidian & coastal ridge palette
    vec3 abyssColor = vec3(0.010, 0.026, 0.058);
    vec3 lowLand = vec3(0.032, 0.068, 0.130);
    vec3 midMountain = vec3(0.058, 0.118, 0.205);
    vec3 highPeak = vec3(0.098, 0.195, 0.315);

    vec3 baseCol;
    if (vElev < 0.0) {
      float depthT = clamp(-vElev / 3.5, 0.0, 1.0);
      baseCol = mix(vec3(0.018, 0.062, 0.115), abyssColor, depthT);
    } else {
      float h1 = clamp(vElev / 3.2, 0.0, 1.0);
      float h2 = clamp((vElev - 3.2) / 5.5, 0.0, 1.0);
      baseCol = mix(lowLand, midMountain, h1);
      baseCol = mix(baseCol, highPeak, h2);
    }

    // Sculptural lighting + steep cliff rim highlight
    float slope = 1.0 - clamp(N.y, 0.0, 1.0);
    vec3 litCol = baseCol * (0.44 + 0.72 * diff1 + 0.28 * diff2);
    litCol += vec3(0.02, 0.12, 0.22) * smoothstep(0.25, 0.85, slope) * step(0.0, vElev);

    // Glowing topographic elevation contour lines (above sea level)
    if (vElev >= -0.04) {
      float contourPhase = abs(fract(vElev / 0.68 - 0.5) - 0.5);
      float contourLine = 1.0 - smoothstep(0.018, 0.062, contourPhase);
      float majorPhase = abs(fract(vElev / 2.04 - 0.5) - 0.5);
      float majorLine = 1.0 - smoothstep(0.012, 0.042, majorPhase);

      vec3 contourCol = mix(vec3(0.0, 0.72, 0.92), vec3(0.06, 0.94, 0.68), clamp(vElev / 8.0, 0.0, 1.0));
      litCol += contourCol * (contourLine * 0.24 + majorLine * 0.36);
    }

    // Crisp luminous Acapulco coastline glow right along sea level y = 0
    float shoreDist = abs(vElev - 0.04);
    float shoreGlow = 1.0 - smoothstep(0.0, 0.26, shoreDist);
    litCol += vec3(0.0, 0.92, 1.0) * shoreGlow * 0.62;

    // Subtle tactical lat/lng holographic graticule grid
    float gx = 1.0 - smoothstep(0.01, 0.045, abs(fract(vWorldPos.x / 8.0 - 0.5) - 0.5));
    float gz = 1.0 - smoothstep(0.01, 0.045, abs(fract(vWorldPos.z / 8.0 - 0.5) - 0.5));
    float grid = max(gx, gz) * step(0.0, vElev);
    litCol += vec3(0.04, 0.38, 0.58) * grid * 0.11;

    // Live rotating radar sweep reflection across Acapulco, Guerrero & México terrain
    vec2 bayDelta = vWorldPos.xz - vec2(0.0, 14.0);
    float fragAngle = atan(bayDelta.y, bayDelta.x);
    float angleDiff = mod(uRadarAngle - fragAngle + 6.2831853, 6.2831853);
    float sweepTrail = exp(-angleDiff * 3.6) * step(angleDiff, 1.45);
    float radialDist = length(bayDelta);
    float radialMask = 1.0 - smoothstep(56.0, 74.0, radialDist);
    litCol += uSweepTint * sweepTrail * radialMask * 0.17 * step(0.0, vElev);

    // Expanding sonar pulse ring from Acapulco Bay center
    float pulseR = mod(uTime * 11.0, 72.0);
    float ring = 1.0 - smoothstep(0.0, 1.45, abs(radialDist - pulseR));
    litCol += uSweepTint * ring * radialMask * 0.18 * step(0.0, vElev);

    // Outer tactical table edge vignette (132 x 114 table)
    float edgeX = smoothstep(66.0, 60.0, abs(vWorldPos.x));
    float edgeZ = smoothstep(57.0, 51.0, abs(vWorldPos.z));
    float tableMask = edgeX * edgeZ;

    gl_FragColor = vec4(litCol * (0.45 + 0.55 * tableMask), 1.0);
  }
`;

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vWave;

  void main() {
    vec3 pos = position;
    // Calmer harmonic ripples inside Acapulco Bay center, livelier swells offshore
    float bayCalm = smoothstep(3.0, 22.0, length(pos.xz));
    float w1 = sin(pos.x * 0.42 + uTime * 1.65) * cos(pos.z * 0.36 + uTime * 1.25);
    float w2 = sin((pos.x * 0.85 - pos.z * 0.72) + uTime * 2.35) * 0.45;
    float wave = (w1 + w2) * (0.035 + 0.075 * bayCalm);
    pos.y += wave;
    vWave = wave;

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCameraPos;
  uniform float uRadarAngle;
  uniform vec3 uSweepTint;
  varying vec3 vWorldPos;
  varying float vWave;

  void main() {
    // Perturbed wave normal for dynamic Fresnel & sun/moon specular shimmer
    float nx = cos(vWorldPos.x * 0.65 + uTime * 1.8) * 0.09;
    float nz = sin(vWorldPos.z * 0.58 - uTime * 1.5) * 0.09;
    vec3 N = normalize(vec3(nx, 1.0, nz));
    vec3 V = normalize(uCameraPos - vWorldPos);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

    // Acapulco Bay turquoise-cyan core blending into deep midnight Pacific sapphire
    vec2 bayDelta = vWorldPos.xz - vec2(0.0, 14.0);
    float bayFactor = 1.0 - smoothstep(2.0, 26.0, length(bayDelta - vec2(0.0, 2.0)));
    vec3 deepPacific = vec3(0.012, 0.058, 0.145);
    vec3 bayTurquoise = vec3(0.015, 0.215, 0.345);
    vec3 fresnelCyan = vec3(0.02, 0.78, 0.96);

    vec3 waterCol = mix(deepPacific, bayTurquoise, bayFactor * 0.75);
    waterCol = mix(waterCol, fresnelCyan, clamp(fresnel * 0.72, 0.0, 0.82));

    // Wave crest shimmer & specular highlight
    vec3 L = normalize(vec3(-0.35, 0.80, 0.48));
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 48.0);
    waterCol += vec3(0.25, 0.92, 1.0) * (spec * 0.42 + max(vWave, 0.0) * 1.6);

    // Subtle animated marine telemetry caustic lines
    float caustic = sin(vWorldPos.x * 1.8 + uTime * 1.4) * sin(vWorldPos.z * 1.8 - uTime * 1.1);
    waterCol += vec3(0.0, 0.55, 0.78) * smoothstep(0.75, 0.99, caustic) * 0.12;

    // Radar sweep beam over ocean waters
    float fragAngle = atan(bayDelta.y, bayDelta.x);
    float angleDiff = mod(uRadarAngle - fragAngle + 6.2831853, 6.2831853);
    float sweepTrail = exp(-angleDiff * 4.2) * step(angleDiff, 1.35);
    float radialMask = 1.0 - smoothstep(56.0, 74.0, length(bayDelta));
    waterCol += uSweepTint * sweepTrail * radialMask * 0.24;

    gl_FragColor = vec4(waterCol, 0.84);
  }
`;

// ============================================================================
// 5. HIGH-DPI CANVAS SPRITE GENERATORS (CRISP 3D ZONE & ORBITAL LABELS)
// ============================================================================

function createZoneLabelTexture(text, isPrimary = true) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const fontSize = isPrimary ? 30 : 25;
  ctx.font = `700 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
  const textMetrics = ctx.measureText(text.toUpperCase());
  const padX = 34;
  const pillW = Math.min(490, Math.max(180, textMetrics.width + padX * 2 + 24));
  const pillH = isPrimary ? 66 : 56;
  const pillX = (canvas.width - pillW) * 0.5;
  const pillY = 18;
  const r = pillH * 0.5;

  // Dark obsidian glass pill
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pillX + r, pillY);
  ctx.lineTo(pillX + pillW - r, pillY);
  ctx.quadraticCurveTo(pillX + pillW, pillY, pillX + pillW, pillY + r);
  ctx.quadraticCurveTo(pillX + pillW, pillY + pillH, pillX + pillW - r, pillY + pillH);
  ctx.lineTo(pillX + r, pillY + pillH);
  ctx.quadraticCurveTo(pillX, pillY + pillH, pillX, pillY + r);
  ctx.quadraticCurveTo(pillX, pillY, pillX + r, pillY);
  ctx.closePath();

  ctx.fillStyle = isPrimary ? 'rgba(5, 12, 26, 0.86)' : 'rgba(5, 11, 22, 0.72)';
  ctx.fill();
  ctx.lineWidth = isPrimary ? 2.5 : 1.8;
  ctx.strokeStyle = isPrimary ? 'rgba(0, 240, 255, 0.68)' : 'rgba(148, 163, 184, 0.38)';
  ctx.stroke();

  // Glowing status dot inside pill
  const dotX = pillX + 24;
  const dotY = pillY + pillH * 0.5;
  ctx.beginPath();
  ctx.arc(dotX, dotY, isPrimary ? 6.5 : 5, 0, Math.PI * 2);
  ctx.fillStyle = isPrimary ? '#00F0FF' : '#38BDF8';
  ctx.fill();

  // Crisp label typography
  ctx.fillStyle = isPrimary ? '#F8FAFC' : '#CBD5E1';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.toUpperCase(), pillX + pillW * 0.5 + 10, dotY + 1);

  // Center pointer stem down to terrain anchor
  ctx.beginPath();
  ctx.moveTo(canvas.width * 0.5, pillY + pillH);
  ctx.lineTo(canvas.width * 0.5, canvas.height - 6);
  ctx.strokeStyle = isPrimary ? 'rgba(0, 240, 255, 0.65)' : 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(canvas.width * 0.5, canvas.height - 6, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = isPrimary ? '#00F0FF' : '#94A3B8';
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  if ('SRGBColorSpace' in THREE) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function createOrbitalBadgeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(4, 12, 28, 0.88)';
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.82)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect
    ? ctx.roundRect(16, 16, 608, 80, 40)
    : ctx.rect(16, 16, 608, 80);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(58, 56, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#10B981';
  ctx.fill();

  ctx.font = '700 26px "JetBrains Mono", "Space Grotesk", monospace';
  ctx.fillStyle = '#00F0FF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BEST-IA 24/7 · RED NEURAL SATELITAL', 336, 57);

  const tex = new THREE.CanvasTexture(canvas);
  if ('SRGBColorSpace' in THREE) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function createGlowDiscTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 6. ARTICLE NORMALIZATION & BEACON SPATIAL DECONFLICTION
// ============================================================================

function normalizeArticleLocation(article) {
  let rawZone = article && article.zone;
  if (typeof rawZone === 'string') {
    try {
      rawZone = JSON.parse(rawZone);
    } catch {
      rawZone = { slug: rawZone };
    }
  }
  const slug = rawZone && typeof rawZone.slug === 'string' ? rawZone.slug : 'zona-dorada';
  const preset = ZONE_BY_SLUG.get(slug) || ZONE_BY_SLUG.get('zona-dorada');

  let lat = rawZone && Number.isFinite(Number(rawZone.lat)) ? Number(rawZone.lat) : preset.lat;
  let lng = rawZone && Number.isFinite(Number(rawZone.lng)) ? Number(rawZone.lng) : preset.lng;

  // Deterministic micro-jitter when exact preset center is passed without jitter
  if (Math.abs(lat - preset.lat) < 0.00005 && Math.abs(lng - preset.lng) < 0.00005) {
    const h = hashString(article && (article.id || article.title));
    const angle = ((h % 360) * Math.PI) / 180;
    const rad = 0.0014 + ((h >>> 9) % 100) * 0.000028;
    lat += Math.sin(angle) * rad;
    lng += Math.cos(angle) * rad;
  }

  return {
    slug,
    name: (rawZone && rawZone.name) || preset.name,
    lat: clamp(lat, GEO_BOUNDS.minLat - 0.04, GEO_BOUNDS.maxLat + 0.04),
    lng: clamp(lng, GEO_BOUNDS.minLng - 0.04, GEO_BOUNDS.maxLng + 0.04),
  };
}

function computeBeaconWorldPositions(articles) {
  const placed = [];
  const minSep = 1.35; // Minimum world-unit spacing so clustered beacons stay individually clickable

  return articles.map((article, index) => {
    const loc = normalizeArticleLocation(article);
    const base = latLngToWorld(loc.lat, loc.lng);
    let x = base.x;
    let z = base.z;

    // Golden-angle spiral deconfliction if multiple stories share a tight neighborhood
    let attempt = 0;
    while (attempt < 18) {
      let collision = false;
      for (let i = 0; i < placed.length; i++) {
        const dx = x - placed[i].x;
        const dz = z - placed[i].z;
        if (dx * dx + dz * dz < minSep * minSep) {
          collision = true;
          break;
        }
      }
      if (!collision) break;
      attempt++;
      const angle = (index + attempt) * 2.39996323;
      const radius = 0.85 * Math.sqrt(attempt);
      x = clamp(base.x + Math.cos(angle) * radius, -PROJ.tableWidth * 0.47, PROJ.tableWidth * 0.47);
      z = clamp(base.z + Math.sin(angle) * radius, -PROJ.tableDepth * 0.47, PROJ.tableDepth * 0.47);
    }

    // Ensure beacon sits on coastal land above sea level
    const inv = worldToLatLng(x, z);
    const y = getSurfaceBeaconY(inv.lat, inv.lng);
    placed.push({ x, z });

    return {
      article,
      loc,
      x,
      y,
      z,
      colorHex: CATEGORY_COLORS[article && article.category] || CATEGORY_COLORS.default,
      isBreaking: Boolean(article && article.isBreaking),
      hasVideo: Boolean(article && article.videoUrl),
    };
  });
}

function matchesCategoryFilter(article, filter) {
  if (!filter || filter === 'all') return true;
  if (filter === 'videos') return Boolean(article && article.videoUrl);
  return Boolean(article && article.category === filter);
}

// ============================================================================
// 7. GRACEFUL CANVAS2D ISOMETRIC 3D FALLBACK RADAR (HEADLESS / NO-WEBGL SAFE)
// ============================================================================

function initCanvas2DFallbackStage(hostEl, stageLayer, hudReadoutEl, callbacks) {
  const { onSelectArticle, onHoverItem, onSelectZone } = callbacks;
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;cursor:grab;touch-action:none;';
  stageLayer.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  if (hudReadoutEl) {
    hudReadoutEl.textContent = '16.845°N · 99.885°W · BAHÍA DE SANTA LUCÍA · RADAR TÁCTICO ISO-3D';
  }

  // Pre-sample coastline & elevation contour polylines for fast 60fps isometric projection
  const gridCols = 64;
  const gridRows = 50;
  const gridSamples = [];
  for (let r = 0; r <= gridRows; r++) {
    const row = [];
    const z = (-0.5 + r / gridRows) * PROJ.tableDepth;
    for (let c = 0; c <= gridCols; c++) {
      const x = (-0.5 + c / gridCols) * PROJ.tableWidth;
      const { lat, lng } = worldToLatLng(x, z);
      row.push({ x, y: getTerrainElevation(lat, lng), z });
    }
    gridSamples.push(row);
  }

  const state = {
    width: 800,
    height: 500,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    articles: [],
    beacons: [],
    categoryFilter: 'all',
    selectedArticleId: null,
    hoveredBeacon: null,
    autoOrbit: true,
    disposed: false,
    hidden: document.hidden,
    rafId: 0,
    theta: 0.08,
    phi: 0.88,
    radius: 56,
    thetaGoal: 0.08,
    phiGoal: 0.88,
    radiusGoal: 56,
    target: { x: 0, y: 0.5, z: 1.5 },
    targetGoal: { x: 0, y: 0.5, z: 1.5 },
    dragging: false,
    downX: 0,
    downY: 0,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
    projectedBeacons: [],
    projectedZones: [],
    festivity: DEFAULT_FESTIVITY_THEME,
  };

  function projectPoint(wx, wy, wz) {
    const sinPhi = Math.sin(state.phi);
    const cosPhi = Math.cos(state.phi);
    const sinTheta = Math.sin(state.theta);
    const cosTheta = Math.cos(state.theta);

    const camX = state.target.x + state.radius * sinPhi * sinTheta;
    const camY = state.target.y + state.radius * cosPhi;
    const camZ = state.target.z + state.radius * sinPhi * cosTheta;

    // Camera basis vectors looking at state.target
    let fx = state.target.x - camX;
    let fy = state.target.y - camY;
    let fz = state.target.z - camZ;
    const fLen = Math.hypot(fx, fy, fz) || 1;
    fx /= fLen;
    fy /= fLen;
    fz /= fLen;

    // Right = normalize(cross(forward, up(0,1,0))) = normalize((-fz, 0, fx))
    let rx = fz * -1;
    let rz = fx;
    // Wait: forward x (0,1,0) = (-fz, 0, fx)
    const rLen = Math.hypot(rx, rz) || 1;
    rx /= rLen;
    rz /= rLen;

    // Up = cross(right, forward)
    const ux = -rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy;

    const dx = wx - camX;
    const dy = wy - camY;
    const dz = wz - camZ;

    const depth = dx * fx + dy * fy + dz * fz;
    if (depth <= 1.0) return null;

    const px = dx * rx + dz * rz;
    const py = dx * ux + dy * uy + dz * uz;
    const fovScale = (state.height * 0.5) / Math.tan((45 * Math.PI) / 360);

    return {
      sx: state.width * 0.5 + (px / depth) * fovScale,
      sy: state.height * 0.5 - (py / depth) * fovScale,
      depth,
      scale: fovScale / depth,
    };
  }

  function resize() {
    const rect = hostEl.getBoundingClientRect();
    state.width = Math.max(280, Math.floor(rect.width || 800));
    state.height = Math.max(260, Math.floor(rect.height || 460));
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
  }

  function rebuildBeacons() {
    state.beacons = computeBeaconWorldPositions(state.articles).map((b) => ({
      ...b,
      visible: matchesCategoryFilter(b.article, state.categoryFilter),
    }));
  }

  function pickAt(localX, localY) {
    let best = null;
    let bestD2 = 24 * 24;
    for (const pb of state.projectedBeacons) {
      const dx = localX - pb.sx;
      const dy = localY - pb.sy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = { kind: 'beacon', item: pb.beacon };
      }
    }
    if (best) return best;

    let bestZone = null;
    let bestZoneD2 = 28 * 28;
    for (const pz of state.projectedZones) {
      const dx = localX - pz.sx;
      const dy = localY - pz.sy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestZoneD2) {
        bestZoneD2 = d2;
        bestZone = { kind: 'zone', item: pz.zone };
      }
    }
    return bestZone;
  }

  const onPointerDown = (e) => {
    state.dragging = true;
    state.downX = e.clientX;
    state.downY = e.clientY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.movedDist = 0;
    canvas.style.cursor = 'grabbing';
  };

  const onPointerMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;

    if (state.dragging) {
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.movedDist += Math.hypot(dx, dy);
      state.thetaGoal -= dx * 0.0065;
      state.phiGoal = clamp(state.phiGoal - dy * 0.0055, 0.32, 1.34);
      return;
    }

    const hit = pickAt(lx, ly);
    const nextBeacon = hit && hit.kind === 'beacon' ? hit.item : null;
    canvas.style.cursor = hit ? 'pointer' : 'grab';

    if (nextBeacon !== state.hoveredBeacon) {
      state.hoveredBeacon = nextBeacon;
      if (typeof onHoverItem === 'function') {
        onHoverItem(
          nextBeacon ? nextBeacon.article : null,
          nextBeacon
            ? { x: lx, y: ly, clientX: e.clientX, clientY: e.clientY, zoneName: nextBeacon.loc.name }
            : null
        );
      }
    } else if (nextBeacon && typeof onHoverItem === 'function') {
      onHoverItem(nextBeacon.article, {
        x: lx,
        y: ly,
        clientX: e.clientX,
        clientY: e.clientY,
        zoneName: nextBeacon.loc.name,
      });
    }
  };

  const onPointerUp = (e) => {
    if (!state.dragging) return;
    state.dragging = false;
    canvas.style.cursor = state.hoveredBeacon ? 'pointer' : 'grab';

    if (state.movedDist < 6) {
      const rect = canvas.getBoundingClientRect();
      const hit = pickAt(e.clientX - rect.left, e.clientY - rect.top);
      if (hit && hit.kind === 'beacon') {
        state.selectedArticleId = hit.item.article.id;
        if (typeof onSelectArticle === 'function') {
          onSelectArticle(hit.item.article.id, hit.item.article);
        }
      } else if (hit && hit.kind === 'zone') {
        focusZone(hit.item.slug);
        if (typeof onSelectZone === 'function') {
          onSelectZone(hit.item.slug, hit.item);
        }
      }
    }
  };

  const onPointerLeave = () => {
    state.dragging = false;
    if (state.hoveredBeacon) {
      state.hoveredBeacon = null;
      if (typeof onHoverItem === 'function') {
        onHoverItem(null, null);
      }
    }
  };

  const onWheel = (e) => {
    e.preventDefault();
    state.radiusGoal = clamp(state.radiusGoal + e.deltaY * 0.04, 18, 96);
  };

  const onVisibilityChange = () => {
    state.hidden = document.hidden;
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('visibilitychange', onVisibilityChange);

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
  if (ro) ro.observe(hostEl);

  function renderFrame(nowMs) {
    if (state.disposed) return;
    state.rafId = requestAnimationFrame(renderFrame);
    if (state.hidden) return;

    const t = nowMs * 0.001;
    if (state.autoOrbit && !state.dragging && !state.hoveredBeacon) {
      state.thetaGoal += 0.0022;
    }

    state.theta += (state.thetaGoal - state.theta) * 0.08;
    state.phi += (state.phiGoal - state.phi) * 0.08;
    state.radius += (state.radiusGoal - state.radius) * 0.08;
    state.target.x += (state.targetGoal.x - state.target.x) * 0.08;
    state.target.y += (state.targetGoal.y - state.target.y) * 0.08;
    state.target.z += (state.targetGoal.z - state.target.z) * 0.08;

    ctx.save();
    ctx.scale(state.dpr, state.dpr);

    // Obsidian radial atmosphere
    const bg = ctx.createRadialGradient(
      state.width * 0.5,
      state.height * 0.45,
      30,
      state.width * 0.5,
      state.height * 0.5,
      Math.max(state.width, state.height) * 0.75
    );
    bg.addColorStop(0, '#071428');
    bg.addColorStop(0.6, '#040a16');
    bg.addColorStop(1, '#02050c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, state.width, state.height);

    // Radar range rings on sea plane y = 0
    for (const r of [14, 28, 42]) {
      ctx.beginPath();
      for (let s = 0; s <= 64; s++) {
        const ang = (s / 64) * Math.PI * 2;
        const p = projectPoint(Math.cos(ang) * r, 0, Math.sin(ang) * r);
        if (!p) continue;
        if (s === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Topographic terrain wireframe & bright coastline glow
    for (let r = 0; r <= gridRows; r++) {
      ctx.beginPath();
      let started = false;
      for (let c = 0; c <= gridCols; c++) {
        const cell = gridSamples[r][c];
        const wy = Math.max(0, cell.y);
        const p = projectPoint(cell.x, wy, cell.z);
        if (!p) continue;
        if (!started) {
          ctx.moveTo(p.sx, p.sy);
          started = true;
        } else {
          ctx.lineTo(p.sx, p.sy);
        }
      }
      ctx.strokeStyle = r % 2 === 0 ? 'rgba(0, 224, 255, 0.20)' : 'rgba(56, 189, 248, 0.09)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    for (let c = 0; c <= gridCols; c += 2) {
      ctx.beginPath();
      let started = false;
      for (let r = 0; r <= gridRows; r++) {
        const cell = gridSamples[r][c];
        const p = projectPoint(cell.x, Math.max(0, cell.y), cell.z);
        if (!p) continue;
        if (!started) {
          ctx.moveTo(p.sx, p.sy);
          started = true;
        } else {
          ctx.lineTo(p.sx, p.sy);
        }
      }
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.11)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Coastal highways
    for (const hw of HIGHWAY_CORRIDORS) {
      ctx.beginPath();
      let started = false;
      for (const [lat, lng] of hw.points) {
        const w = latLngToWorld(lat, lng);
        const p = projectPoint(w.x, getSurfaceBeaconY(lat, lng) + 0.18, w.z);
        if (!p) continue;
        if (!started) {
          ctx.moveTo(p.sx, p.sy);
          started = true;
        } else {
          ctx.lineTo(p.sx, p.sy);
        }
      }
      ctx.strokeStyle = hw.color;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Orbital BEST-IA 24/7 satellite ring + neural data arcs
    const orbitY = 21;
    const orbitR = 24;
    ctx.beginPath();
    for (let s = 0; s <= 64; s++) {
      const ang = (s / 64) * Math.PI * 2 + t * 0.25;
      const p = projectPoint(Math.cos(ang) * orbitR, orbitY, Math.sin(ang) * orbitR);
      if (!p) continue;
      if (s === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    }
    ctx.strokeStyle = state.festivity.primary || '#00F0FF';
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Zone labels (responsive sizing on narrow mobile viewports < 500px)
    state.projectedZones = [];
    const isNarrow2D = state.width < 500;
    const labelFontPx = isNarrow2D ? 9 : 11;
    const pillH = isNarrow2D ? 16 : 19;
    for (const z of ZONES) {
      if (!z.primary) continue;
      const w = latLngToWorld(z.lat, z.lng);
      const wy = getSurfaceBeaconY(z.lat, z.lng) + 1.4;
      const p = projectPoint(w.x, wy, w.z);
      if (!p) continue;
      state.projectedZones.push({ sx: p.sx, sy: p.sy, zone: z });

      ctx.font = `600 ${labelFontPx}px "Space Grotesk", sans-serif`;
      const tw = ctx.measureText(z.shortLabel.toUpperCase()).width + (isNarrow2D ? 10 : 16);
      ctx.fillStyle = 'rgba(5, 12, 26, 0.82)';
      ctx.strokeStyle = state.festivity.primary || 'rgba(0, 240, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.fillRect(p.sx - tw * 0.5, p.sy - pillH * 0.5, tw, pillH);
      ctx.strokeRect(p.sx - tw * 0.5, p.sy - pillH * 0.5, tw, pillH);
      ctx.fillStyle = '#E2E8F0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(z.shortLabel.toUpperCase(), p.sx, p.sy);
    }

    // Live 3D news beacons + satellite arcs
    state.projectedBeacons = [];
    const visibleBeacons = state.beacons.filter((b) => b.visible);
    visibleBeacons.slice(0, 14).forEach((b, idx) => {
      const satAng = t * 0.35 + idx * 0.9;
      const pSat = projectPoint(Math.cos(satAng) * orbitR, orbitY, Math.sin(satAng) * orbitR);
      const pBase = projectPoint(b.x, b.y + 1.8, b.z);
      const pMid = projectPoint(b.x * 0.5, orbitY * 0.62, b.z * 0.5);
      if (pSat && pBase && pMid) {
        ctx.beginPath();
        ctx.moveTo(pSat.sx, pSat.sy);
        ctx.quadraticCurveTo(pMid.sx, pMid.sy, pBase.sx, pBase.sy);
        ctx.strokeStyle = b.colorHex;
        ctx.globalAlpha = 0.24;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    });

    for (const b of visibleBeacons) {
      const beamH = b.isBreaking ? 7.5 : 4.6;
      const pGround = projectPoint(b.x, b.y, b.z);
      const pCrystal = projectPoint(b.x, b.y + (b.isBreaking ? 2.8 : 1.9) + Math.sin(t * 2.6 + b.x) * 0.25, b.z);
      const pTop = projectPoint(b.x, b.y + beamH, b.z);
      if (!pGround || !pCrystal || !pTop) continue;

      state.projectedBeacons.push({ sx: pCrystal.sx, sy: pCrystal.sy, beacon: b });

      // Shockwave ring
      const wavePhase = (t * (b.isBreaking ? 1.4 : 0.9) + (b.x + 60) * 0.1) % 1;
      ctx.beginPath();
      ctx.ellipse(
        pGround.sx,
        pGround.sy,
        4 + wavePhase * (b.isBreaking ? 20 : 13),
        2 + wavePhase * (b.isBreaking ? 10 : 6.5),
        0,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = b.colorHex;
      ctx.globalAlpha = (1 - wavePhase) * 0.75;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Vertical beam
      ctx.beginPath();
      ctx.moveTo(pGround.sx, pGround.sy);
      ctx.lineTo(pTop.sx, pTop.sy);
      ctx.strokeStyle = b.colorHex;
      ctx.globalAlpha = b.isBreaking ? 0.65 : 0.42;
      ctx.lineWidth = b.isBreaking ? 3.2 : 2.0;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Glowing octahedron diamond
      const r = (state.hoveredBeacon === b ? 8.5 : b.isBreaking ? 6.8 : 5.2);
      ctx.beginPath();
      ctx.moveTo(pCrystal.sx, pCrystal.sy - r * 1.25);
      ctx.lineTo(pCrystal.sx + r, pCrystal.sy);
      ctx.lineTo(pCrystal.sx, pCrystal.sy + r * 1.25);
      ctx.lineTo(pCrystal.sx - r, pCrystal.sy);
      ctx.closePath();
      ctx.fillStyle = b.colorHex;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.restore();
  }

  function focusZone(zoneSlug) {
    if (!zoneSlug || zoneSlug === 'all' || zoneSlug === 'overview') {
      state.targetGoal = { x: 0, y: 1.0, z: -2.0 };
      state.radiusGoal = 74;
      state.phiGoal = 0.90;
      state.thetaGoal = 0.05;
      return;
    }
    if (zoneSlug === 'acapulco') {
      state.targetGoal = { x: 0, y: 0.8, z: PROJ.bayOffsetZ };
      state.radiusGoal = 34;
      state.phiGoal = 0.84;
      state.thetaGoal = 0.06;
      return;
    }
    if (zoneSlug === 'guerrero') {
      state.targetGoal = { x: -2.0, y: 1.4, z: -8.0 };
      state.radiusGoal = 64;
      state.phiGoal = 0.86;
      state.thetaGoal = 0.04;
      return;
    }
    if (zoneSlug === 'mexico') {
      state.targetGoal = { x: -4.0, y: 2.0, z: -24.0 };
      state.radiusGoal = 78;
      state.phiGoal = 0.84;
      state.thetaGoal = 0.06;
      return;
    }
    const z = ZONE_BY_SLUG.get(zoneSlug);
    if (!z) return;
    const w = latLngToWorld(z.lat, z.lng);
    state.targetGoal = { x: w.x, y: getSurfaceBeaconY(z.lat, z.lng), z: w.z };
    state.radiusGoal = z.camRadius || 26;
    state.thetaGoal = z.camTheta ?? 0.1;
    state.phiGoal = z.camPhi || 0.82;
  }

  function focusArticle(articleOrId) {
    if (!articleOrId) return;
    const targetId = typeof articleOrId === 'string' ? articleOrId : articleOrId.id;
    const found = state.beacons.find((b) => b.article && b.article.id === targetId);
    if (found) {
      state.selectedArticleId = targetId;
      state.targetGoal = { x: found.x, y: found.y + 1.2, z: found.z };
      state.radiusGoal = 21;
      state.phiGoal = 0.80;
      return;
    }
    if (typeof articleOrId === 'object') {
      const loc = normalizeArticleLocation(articleOrId);
      const w = latLngToWorld(loc.lat, loc.lng);
      state.targetGoal = { x: w.x, y: getSurfaceBeaconY(loc.lat, loc.lng) + 1.0, z: w.z };
      state.radiusGoal = 22;
      state.phiGoal = 0.80;
    }
  }

  resize();
  state.rafId = requestAnimationFrame(renderFrame);

  return {
    setArticles(articles) {
      state.articles = Array.isArray(articles) ? articles : [];
      rebuildBeacons();
    },
    setCategoryFilter(category) {
      state.categoryFilter = category || 'all';
      for (const b of state.beacons) {
        b.visible = matchesCategoryFilter(b.article, state.categoryFilter);
      }
      return state.beacons.filter((b) => b.visible).length;
    },
    setFestivityTheme(festivity) {
      state.festivity = normalizeFestivityTheme(festivity);
    },
    setFestivityTheme,

    focusZone,
    focusArticle,
    toggleAutoOrbit(force) {
      state.autoOrbit = typeof force === 'boolean' ? force : !state.autoOrbit;
      return state.autoOrbit;
    },
    resize,
    dispose() {
      state.disposed = true;
      cancelAnimationFrame(state.rafId);
      if (ro) ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (stageLayer.parentNode) stageLayer.parentNode.removeChild(stageLayer);
    },
  };
}

// ============================================================================
// 8. PRIMARY THREE.JS WEBGL 3D DIGITAL TWIN & GEOSPATIAL NEWS RADAR
// ============================================================================

export function initAcapulco3DStage(
  containerEl,
  { onSelectArticle, onHoverItem, onSelectZone } = {}
) {
  const hostEl =
    typeof containerEl === 'string' ? document.querySelector(containerEl) : containerEl;

  if (!hostEl) {
    return {
      setArticles() {},
      setCategoryFilter() { return 0; },
      setFestivityTheme() {},
      focusZone() {},
      focusArticle() {},
      toggleAutoOrbit() { return false; },
      resize() {},
      dispose() {},
    };
  }

  const computedPos = window.getComputedStyle(hostEl).position;
  if (computedPos === 'static') {
    hostEl.style.position = 'relative';
  }

  // Dedicated viewport layer prepended inside hostEl so any sibling HUD overlays
  // (#stage-3d-tooltip, #stage-zone-pills, buttons) remain untouched on top.
  const stageLayer = document.createElement('div');
  stageLayer.className = 'bestia-3d-viewport';
  stageLayer.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;overflow:hidden;z-index:0;touch-action:none;user-select:none;';
  hostEl.prepend(stageLayer);

  // Non-intrusive live geospatial telemetry micro-bar at top-left (clears bottom stage-legend-bar)
  const hudReadoutEl = document.createElement('div');
  hudReadoutEl.className = 'bestia-3d-telemetry';
  hudReadoutEl.style.cssText =
    'position:absolute;left:14px;top:12px;z-index:2;pointer-events:none;' +
    'font:500 10.5px/1.3 "JetBrains Mono",monospace;letter-spacing:0.06em;' +
    'color:rgba(148,226,255,0.78);background:rgba(4,10,22,0.62);' +
    'border:1px solid rgba(0,240,255,0.20);border-radius:999px;padding:4px 10px;' +
    'backdrop-filter:blur(6px);white-space:nowrap;max-width:calc(100% - 28px);overflow:hidden;text-overflow:ellipsis;';
  hudReadoutEl.textContent =
    '16.8450°N · 99.8850°W · ACAPULCO · GUERRERO · MÉXICO · GEMELO DIGITAL 3D';
  stageLayer.appendChild(hudReadoutEl);

  // Attempt WebGLRenderer creation; fall back cleanly to Canvas2D Iso-3D if unavailable
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    const gl = renderer.getContext();
    if (!gl) {
      throw new Error('WebGL context unavailable');
    }
  } catch {
    return initCanvas2DFallbackStage(hostEl, stageLayer, hudReadoutEl, {
      onSelectArticle,
      onHoverItem,
      onSelectZone,
    });
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  if ('SRGBColorSpace' in THREE && 'outputColorSpace' in renderer) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x030712, 1);

  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;cursor:grab;outline:none;touch-action:none;';
  stageLayer.insertBefore(canvas, hudReadoutEl);

  // --------------------------------------------------------------------------
  // Scene, Fog, Camera & Studio/Coastal Lighting
  // --------------------------------------------------------------------------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030814);
  scene.fog = new THREE.FogExp2(0x030814, 0.0058);

  const camera = new THREE.PerspectiveCamera(44, 16 / 10, 0.5, 320);

  const disposableGeometries = [];
  const disposableMaterials = [];
  const disposableTextures = [];
  const trackGeo = (g) => { disposableGeometries.push(g); return g; };
  const trackMat = (m) => { disposableMaterials.push(m); return m; };
  const trackTex = (t) => { disposableTextures.push(t); return t; };

  const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x050914, 1.15);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xe0f2fe, 1.65);
  dirLight.position.set(-28, 46, 26);
  scene.add(dirLight);

  const bayGlowLight = new THREE.PointLight(0x00f0ff, 2.4, 78, 0);
  bayGlowLight.position.set(0, 7, PROJ.bayOffsetZ);
  scene.add(bayGlowLight);

  const glowDiscTex = trackTex(createGlowDiscTexture());

  // --------------------------------------------------------------------------
  // A. Atmospheric Orbital Starfield & Seasonal 3D Ambient Particles
  // --------------------------------------------------------------------------
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const starCount = 780;
  const starPositions = new Float32Array(starCount * 3);
  const starBasePositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const starTargetColors = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 105 + (hashString(`sr-${i}`) % 85);
    const theta = ((hashString(`st-${i}`) % 3600) / 3600) * Math.PI * 2;
    const phi = 0.08 + ((hashString(`sp-${i}`) % 1000) / 1000) * 1.28;
    const sx = r * Math.sin(phi) * Math.cos(theta);
    const sy = r * Math.cos(phi) + 6;
    const sz = r * Math.sin(phi) * Math.sin(theta);
    starPositions[i * 3] = sx;
    starPositions[i * 3 + 1] = sy;
    starPositions[i * 3 + 2] = sz;
    starBasePositions[i * 3] = sx;
    starBasePositions[i * 3 + 1] = sy;
    starBasePositions[i * 3 + 2] = sz;

    const tint = i % 5 === 0 ? [0.0, 0.94, 1.0] : i % 7 === 0 ? [0.38, 0.72, 1.0] : [0.85, 0.92, 1.0];
    starColors[i * 3] = tint[0];
    starColors[i * 3 + 1] = tint[1];
    starColors[i * 3 + 2] = tint[2];
    starTargetColors[i * 3] = tint[0];
    starTargetColors[i * 3 + 1] = tint[1];
    starTargetColors[i * 3 + 2] = tint[2];
  }
  const starGeo = trackGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.Float32BufferAttribute(starColors, 3));
  const starMat = trackMat(
    new THREE.PointsMaterial({
      size: 1.05,
      map: glowDiscTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const starField = new THREE.Points(starGeo, starMat);
  scene.add(starField);

  // --------------------------------------------------------------------------
  // B. Procedural 3D Acapulco Bay & Guerrero Coastal Topography Mesh
  // --------------------------------------------------------------------------
  const segX = 184;
  const segZ = 144;
  const terrainGeo = trackGeo(
    new THREE.PlaneGeometry(PROJ.tableWidth, PROJ.tableDepth, segX, segZ)
  );
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const { lat, lng } = worldToLatLng(vx, vz);
    posAttr.setY(i, getTerrainElevation(lat, lng));
  }
  terrainGeo.computeVertexNormals();

  const terrainUniforms = {
    uTime: { value: 0 },
    uRadarAngle: { value: 0 },
    uSweepTint: { value: new THREE.Color(0x00f0ff) },
  };

  const terrainMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: terrainUniforms,
      vertexShader: TERRAIN_VERTEX_SHADER,
      fragmentShader: TERRAIN_FRAGMENT_SHADER,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  scene.add(terrainMesh);

  // Subtle holographic wireframe ridge overlay on top of obsidian mountains
  const wireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      wireframe: true,
      transparent: true,
      opacity: 0.032,
      depthWrite: false,
    })
  );
  const terrainWire = new THREE.Mesh(terrainGeo, wireMat);
  terrainWire.position.y = 0.015;
  scene.add(terrainWire);

  // Tactical Pedestal Rim Frame surrounding the 3D terrain table
  const rimPts = [
    new THREE.Vector3(-PROJ.tableWidth * 0.5, 0.08, -PROJ.tableDepth * 0.5),
    new THREE.Vector3(PROJ.tableWidth * 0.5, 0.08, -PROJ.tableDepth * 0.5),
    new THREE.Vector3(PROJ.tableWidth * 0.5, 0.08, PROJ.tableDepth * 0.5),
    new THREE.Vector3(-PROJ.tableWidth * 0.5, 0.08, PROJ.tableDepth * 0.5),
  ];
  const rimGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(rimPts));
  const rimMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.34,
    })
  );
  const rimLoop = new THREE.LineLoop(rimGeo, rimMat);
  scene.add(rimLoop);

  // --------------------------------------------------------------------------
  // C. Animated Custom Shader Pacific Ocean & Bahía de Santa Lucía Surface
  // --------------------------------------------------------------------------
  const oceanGeo = trackGeo(
    new THREE.PlaneGeometry(PROJ.tableWidth, PROJ.tableDepth, 132, 102)
  );
  oceanGeo.rotateX(-Math.PI / 2);

  const oceanUniforms = {
    uTime: { value: 0 },
    uCameraPos: { value: new THREE.Vector3() },
    uRadarAngle: { value: 0 },
    uSweepTint: { value: new THREE.Color(0x00f0ff) },
  };

  const oceanMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: oceanUniforms,
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    })
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = 0.0;
  scene.add(oceanMesh);

  // --------------------------------------------------------------------------
  // D. Glowing Coastal Highway Splines + Animated Traffic Photon Pulses
  // --------------------------------------------------------------------------
  const highwaysGroup = new THREE.Group();
  scene.add(highwaysGroup);

  const highwayTrafficSpecs = [];
  for (const hw of HIGHWAY_CORRIDORS) {
    const curvePts = hw.points.map(([lat, lng]) => {
      const w = latLngToWorld(lat, lng);
      const y = getSurfaceBeaconY(lat, lng) + 0.16;
      return new THREE.Vector3(w.x, y, w.z);
    });
    const curve = new THREE.CatmullRomCurve3(curvePts, false, 'catmullrom', 0.35);

    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 84, 0.10, 6, false));
    const tubeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(hw.color),
        transparent: true,
        opacity: hw.opacity * 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    highwaysGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

    // Moving photon traffic stream along each coastal artery
    const packetCount = 8;
    const pArr = new Float32Array(packetCount * 3);
    const pGeo = trackGeo(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.Float32BufferAttribute(pArr, 3));
    const pMat = trackMat(
      new THREE.PointsMaterial({
        color: new THREE.Color(hw.color),
        map: glowDiscTex,
        size: 0.95,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const pPoints = new THREE.Points(pGeo, pMat);
    highwaysGroup.add(pPoints);
    highwayTrafficSpecs.push({ curve, pGeo, packetCount, speed: 0.075 + highwayTrafficSpecs.length * 0.012 });
  }

  // --------------------------------------------------------------------------
  // E. Rotating Surface Radar Sweep & Concentric Geospatial Range Rings
  // --------------------------------------------------------------------------
  const radarGroup = new THREE.Group();
  radarGroup.position.set(0, 0.11, PROJ.bayOffsetZ);
  scene.add(radarGroup);

  const radarRingMats = [];
  for (const radius of [12, 24, 36, 48]) {
    const ringGeo = trackGeo(new THREE.RingGeometry(radius - 0.09, radius + 0.09, 96));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: radius === 24 ? 0.24 : 0.13,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    radarRingMats.push(ringMat);
    radarGroup.add(new THREE.Mesh(ringGeo, ringMat));
  }

  // Translucent rotating radar sweep sector wedge
  const sweepSectorGeo = trackGeo(new THREE.CircleGeometry(46, 44, 0, Math.PI * 0.26));
  sweepSectorGeo.rotateX(-Math.PI / 2);
  const sweepSectorMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.075,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const sweepSectorMesh = new THREE.Mesh(sweepSectorGeo, sweepSectorMat);
  radarGroup.add(sweepSectorMesh);

  // Leading edge laser line of radar sweep
  const laserGeo = trackGeo(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.03, 0),
      new THREE.Vector3(46, 0.03, 0),
    ])
  );
  const laserMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.55,
    })
  );
  const sweepLaserLine = new THREE.Line(laserGeo, laserMat);
  radarGroup.add(sweepLaserLine);

  // --------------------------------------------------------------------------
  // F. Orbital "BEST-IA 24/7" Neural Satellite Ring & Bezier Data Arcs
  // --------------------------------------------------------------------------
  const ORBIT_Y = 23.5;
  const ORBIT_R = 25.5;
  const orbitalGroup = new THREE.Group();
  orbitalGroup.position.set(0, ORBIT_Y, 0);
  scene.add(orbitalGroup);

  const outerOrbitGeo = trackGeo(new THREE.TorusGeometry(ORBIT_R, 0.09, 12, 128));
  outerOrbitGeo.rotateX(Math.PI / 2);
  const outerOrbitMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  orbitalGroup.add(new THREE.Mesh(outerOrbitGeo, outerOrbitMat));

  const innerOrbitGeo = trackGeo(new THREE.TorusGeometry(ORBIT_R * 0.72, 0.055, 10, 96));
  innerOrbitGeo.rotateX(Math.PI / 2);
  const innerOrbitMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  orbitalGroup.add(new THREE.Mesh(innerOrbitGeo, innerOrbitMat));

  // 6 glowing satellite relay nodes orbiting along the ring
  const satNodeGeo = trackGeo(new THREE.OctahedronGeometry(0.42, 0));
  const satNodeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
    })
  );
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const node = new THREE.Mesh(satNodeGeo, satNodeMat);
    node.position.set(Math.cos(ang) * ORBIT_R, 0, Math.sin(ang) * ORBIT_R);
    orbitalGroup.add(node);
  }

  // Floating "BEST-IA 24/7 · RED NEURAL SATELITAL" sprite badge on orbital ring
  const orbitalBadgeTex = trackTex(createOrbitalBadgeTexture());
  const orbitalBadgeMat = trackMat(
    new THREE.SpriteMaterial({
      map: orbitalBadgeTex,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    })
  );
  const orbitalBadgeSprite = new THREE.Sprite(orbitalBadgeMat);
  orbitalBadgeSprite.scale.set(16.5, 2.9, 1);
  orbitalBadgeSprite.position.set(0, 2.6, -ORBIT_R * 0.75);
  orbitalGroup.add(orbitalBadgeSprite);

  // Dynamic Neural Satellite Data Arcs container
  const arcsGroup = new THREE.Group();
  scene.add(arcsGroup);
  let activeArcItems = [];

  function clearNeuralArcs() {
    for (const item of activeArcItems) {
      arcsGroup.remove(item.line);
      arcsGroup.remove(item.packets);
      item.line.geometry.dispose();
      item.line.material.dispose();
      item.packets.geometry.dispose();
      item.packets.material.dispose();
    }
    activeArcItems = [];
  }

  function rebuildNeuralArcs(visibleBeaconRecords) {
    clearNeuralArcs();
    // Prioritize breaking & top recent beacons (up to 16 crisp neural arcs)
    const prioritized = [...visibleBeaconRecords]
      .sort((a, b) => Number(b.isBreaking) - Number(a.isBreaking))
      .slice(0, 16);

    prioritized.forEach((b, idx) => {
      const orbitAngle = Math.atan2(b.z, b.x) + (idx % 3 - 1) * 0.28;
      const start = new THREE.Vector3(
        Math.cos(orbitAngle) * ORBIT_R,
        ORBIT_Y,
        Math.sin(orbitAngle) * ORBIT_R
      );
      const end = new THREE.Vector3(b.x, b.y + (b.isBreaking ? 3.2 : 2.1), b.z);
      const mid = new THREE.Vector3(
        (start.x + end.x) * 0.48,
        ORBIT_Y * 0.74 + 3.2,
        (start.z + end.z) * 0.48
      );

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const arcPts = curve.getPoints(36);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
      const arcMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(b.colorHex),
        transparent: true,
        opacity: b.isBreaking ? 0.46 : 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(arcGeo, arcMat);
      arcsGroup.add(line);

      // 3 glowing photon data packets streaming from BEST-IA orbital ring down to the beacon
      const packetCount = b.isBreaking ? 4 : 2;
      const packetArr = new Float32Array(packetCount * 3);
      const packetGeo = new THREE.BufferGeometry();
      packetGeo.setAttribute('position', new THREE.Float32BufferAttribute(packetArr, 3));
      const packetMat = new THREE.PointsMaterial({
        color: new THREE.Color(b.colorHex),
        map: glowDiscTex,
        size: b.isBreaking ? 1.35 : 1.0,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const packets = new THREE.Points(packetGeo, packetMat);
      arcsGroup.add(packets);

      activeArcItems.push({
        curve,
        line,
        packets,
        packetGeo,
        packetCount,
        speed: b.isBreaking ? 0.52 : 0.34,
        phaseOffset: idx * 0.19,
      });
    });
  }

  // --------------------------------------------------------------------------
  // G. Crisp 3D Zone Landmarks & Clickable Holographic Labels
  // --------------------------------------------------------------------------
  const zonesGroup = new THREE.Group();
  scene.add(zonesGroup);
  const zoneHitTargets = [];
  const responsiveLabels = [];

  const zoneRingGeo = trackGeo(new THREE.RingGeometry(0.45, 0.68, 32));
  zoneRingGeo.rotateX(-Math.PI / 2);

  for (const z of ZONES) {
    const w = latLngToWorld(z.lat, z.lng);
    const y = getSurfaceBeaconY(z.lat, z.lng);

    const anchorRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: z.primary ? 0x00f0ff : 0x64748b,
        transparent: true,
        opacity: z.primary ? 0.55 : 0.28,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const anchorRing = new THREE.Mesh(zoneRingGeo, anchorRingMat);
    anchorRing.position.set(w.x, y + 0.08, w.z);
    zonesGroup.add(anchorRing);

    const tex = trackTex(createZoneLabelTexture(z.shortLabel, z.primary));
    const spriteMat = trackMat(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: z.primary ? 0.94 : 0.72,
        depthWrite: false,
        depthTest: false,
      })
    );
    const sprite = new THREE.Sprite(spriteMat);
    const labelScale = z.primary ? 6.6 : 5.4;
    sprite.scale.set(labelScale, labelScale * 0.25, 1);
    sprite.position.set(w.x, y + (z.primary ? 1.55 : 1.25), w.z);
    sprite.renderOrder = 10;
    sprite.userData = { kind: 'zone', zone: z };
    zonesGroup.add(sprite);
    zoneHitTargets.push(sprite);
    responsiveLabels.push({ sprite, baseScale: labelScale, primary: z.primary });
  }

  // Iconic physical Acapulco landmarks (Acapulco Bay, Isla Roqueta & Cerro del Veladero)
  for (const lm of LANDMARKS) {
    const w = latLngToWorld(lm.lat, lm.lng);
    const y = getSurfaceBeaconY(lm.lat, lm.lng);
    const isMain = Boolean(lm.primary);
    const tex = trackTex(createZoneLabelTexture(lm.shortLabel, isMain));
    const spriteMat = trackMat(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: isMain ? 0.96 : 0.62,
        depthWrite: false,
        depthTest: !isMain,
      })
    );
    const sprite = new THREE.Sprite(spriteMat);
    const scaleW = isMain ? 7.4 : 4.9;
    sprite.scale.set(scaleW, scaleW * 0.25, 1);
    sprite.position.set(w.x, y + (isMain ? 2.4 : 1.15), w.z);
    if (isMain) {
      sprite.renderOrder = 11;
      sprite.userData = { kind: 'zone', zone: { slug: 'acapulco', name: 'Acapulco' } };
      zoneHitTargets.push(sprite);
    }
    zonesGroup.add(sprite);
    responsiveLabels.push({ sprite, baseScale: scaleW, primary: isMain });
  }

  // --------------------------------------------------------------------------
  // H. Live 3D Volumetric News Beacons (Crystal + Vertical Beam + Shockwaves)
  // --------------------------------------------------------------------------
  const beaconsGroup = new THREE.Group();
  scene.add(beaconsGroup);

  // Shared beacon geometries for GPU instancing-grade draw efficiency
  const crystalGeo = trackGeo(new THREE.OctahedronGeometry(0.58, 0));
  const cageGeo = trackGeo(new THREE.OctahedronGeometry(0.84, 0));
  const beamGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.36, 1.0, 14, 1, true));
  beamGeo.translate(0, 0.5, 0);
  const shockRingGeo = trackGeo(new THREE.RingGeometry(0.42, 0.62, 36));
  shockRingGeo.rotateX(-Math.PI / 2);
  const baseDiscGeo = trackGeo(new THREE.CircleGeometry(0.46, 24));
  baseDiscGeo.rotateX(-Math.PI / 2);
  const hitCylinderGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.15, 6.4, 10));
  hitCylinderGeo.translate(0, 3.0, 0);
  const hitInvisibleMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );

  let beaconEntities = [];
  let beaconHitMeshes = [];

  function disposeBeaconEntities() {
    for (const entity of beaconEntities) {
      beaconsGroup.remove(entity.root);
      for (const mat of entity.materials) {
        mat.dispose();
      }
    }
    beaconEntities = [];
    beaconHitMeshes = [];
  }

  function buildBeaconEntities(articles, categoryFilter) {
    disposeBeaconEntities();
    const records = computeBeaconWorldPositions(articles);

    records.forEach((rec, idx) => {
      const color = new THREE.Color(rec.colorHex);
      const root = new THREE.Group();
      root.position.set(rec.x, rec.y, rec.z);

      const materials = [];

      // 1. Surface glow disc
      const baseMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(baseMat);
      const baseDisc = new THREE.Mesh(baseDiscGeo, baseMat);
      baseDisc.position.y = 0.06;
      root.add(baseDisc);

      // 2. Expanding surface shockwave ring (dual staggered rings for breaking news!)
      const shockMat1 = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(shockMat1);
      const shockRing1 = new THREE.Mesh(shockRingGeo, shockMat1);
      shockRing1.position.y = 0.07;
      root.add(shockRing1);

      let shockRing2 = null;
      let shockMat2 = null;
      if (rec.isBreaking) {
        shockMat2 = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.7,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        materials.push(shockMat2);
        shockRing2 = new THREE.Mesh(shockRingGeo, shockMat2);
        shockRing2.position.y = 0.08;
        root.add(shockRing2);
      }

      // 3. Volumetric vertical light beam column
      const beamHeight = rec.isBreaking ? 8.8 : rec.hasVideo ? 6.2 : 5.0;
      const beamMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: rec.isBreaking ? 0.44 : 0.28,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(beamMat);
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.scale.set(rec.isBreaking ? 1.35 : 1.0, beamHeight, rec.isBreaking ? 1.35 : 1.0);
      root.add(beamMesh);

      // 4. Floating glowing 3D crystal octahedron
      const crystalMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: rec.isBreaking ? 1.35 : 0.92,
        roughness: 0.18,
        metalness: 0.35,
      });
      materials.push(crystalMat);
      const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
      const baseCrystalY = rec.isBreaking ? 3.15 : 2.15;
      crystalMesh.position.y = baseCrystalY;
      if (rec.isBreaking) {
        crystalMesh.scale.setScalar(1.28);
      }
      root.add(crystalMesh);

      // Outer wireframe halo diamond (breaking news or video story or hover)
      const cageMat = new THREE.MeshBasicMaterial({
        color: rec.hasVideo ? 0xffffff : color,
        wireframe: true,
        transparent: true,
        opacity: rec.isBreaking ? 0.65 : 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(cageMat);
      const cageMesh = new THREE.Mesh(cageGeo, cageMat);
      cageMesh.position.y = baseCrystalY;
      root.add(cageMesh);

      // Bright core halo sprite inside crystal
      const haloMat = new THREE.SpriteMaterial({
        map: glowDiscTex,
        color,
        transparent: true,
        opacity: rec.isBreaking ? 0.88 : 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(haloMat);
      const haloSprite = new THREE.Sprite(haloMat);
      const baseHaloScale = rec.isBreaking ? 3.4 : 2.3;
      haloSprite.scale.set(baseHaloScale, baseHaloScale, 1);
      haloSprite.position.y = baseCrystalY;
      root.add(haloSprite);

      // 5. Generous invisible hit capsule for effortless mouse/touch raycasting
      const hitMesh = new THREE.Mesh(hitCylinderGeo, hitInvisibleMat);
      root.add(hitMesh);

      const visible = matchesCategoryFilter(rec.article, categoryFilter);
      root.visible = visible;
      beaconsGroup.add(root);

      const entity = {
        ...rec,
        root,
        materials,
        crystalMesh,
        crystalMat,
        cageMesh,
        cageMat,
        beamMesh,
        beamMat,
        beamHeight,
        baseCrystalY,
        baseHaloScale,
        haloSprite,
        shockRing1,
        shockMat1,
        shockRing2,
        shockMat2,
        hitMesh,
        visible,
        hoverScale: 1.0,
        phase: idx * 0.73,
      };
      hitMesh.userData = { kind: 'beacon', entity };
      beaconEntities.push(entity);
      if (visible) {
        beaconHitMeshes.push(hitMesh);
      }
    });

    rebuildNeuralArcs(beaconEntities.filter((e) => e.visible));
  }

  // --------------------------------------------------------------------------
  // I. Smooth Interactive Camera Controls, Touch Pinch & Raycasting
  // --------------------------------------------------------------------------
  const state = {
    articles: [],
    categoryFilter: 'all',
    selectedArticleId: null,
    hoveredEntity: null,
    autoOrbit: true,
    disposed: false,
    hidden: document.hidden,
    rafId: 0,
    // Spherical camera coordinates framing Acapulco Bay + Guerrero + México horizon
    theta: 0.05,
    phi: 0.90,
    radius: 68,
    thetaGoal: 0.05,
    phiGoal: 0.90,
    radiusGoal: 68,
    target: new THREE.Vector3(0, 1.0, 0.5),
    targetGoal: new THREE.Vector3(0, 1.0, 0.5),
    // Pointer & multi-touch state
    activePointers: new Map(),
    isDragging: false,
    isRightPan: false,
    downX: 0,
    downY: 0,
    downTime: 0,
    movedDist: 0,
    lastPinchDist: 0,
  };

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function updateCameraTransform() {
    const sinPhi = Math.sin(state.phi);
    const cosPhi = Math.cos(state.phi);
    const sinTheta = Math.sin(state.theta);
    const cosTheta = Math.cos(state.theta);

    camera.position.set(
      state.target.x + state.radius * sinPhi * sinTheta,
      state.target.y + state.radius * cosPhi,
      state.target.z + state.radius * sinPhi * cosTheta
    );
    camera.lookAt(state.target);
    oceanUniforms.uCameraPos.value.copy(camera.position);
  }
  updateCameraTransform();

  function setPointerNdcFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    pointerNdc.x = (lx / Math.max(1, rect.width)) * 2 - 1;
    pointerNdc.y = -(ly / Math.max(1, rect.height)) * 2 + 1;
    return { lx, ly, width: rect.width, height: rect.height };
  }

  function updateTelemetryFromRay(entity) {
    if (entity) {
      const catLabel = CATEGORY_LABELS[entity.article.category] || 'NOTICIA';
      hudReadoutEl.textContent =
        `${entity.loc.lat.toFixed(4)}°N · ${Math.abs(entity.loc.lng).toFixed(4)}°W · ` +
        `${entity.loc.name.toUpperCase()} · ${catLabel}`;
      return;
    }
    const terrainHits = raycaster.intersectObject(terrainMesh, false);
    if (terrainHits.length > 0) {
      const pt = terrainHits[0].point;
      const { lat, lng } = worldToLatLng(pt.x, pt.z);
      const elevMeters = Math.max(0, Math.round(pt.y * 145));
      const surfaceTag = pt.y > 0.05 ? `ALT ${elevMeters}m` : 'PACÍFICO / BAHÍA';
      hudReadoutEl.textContent =
        `${lat.toFixed(4)}°N · ${Math.abs(lng).toFixed(4)}°W · ${surfaceTag} · BEST-IA RADAR`;
    }
  }

  function performHoverRaycast(e) {
    const { lx, ly } = setPointerNdcFromEvent(e);
    raycaster.setFromCamera(pointerNdc, camera);

    const hits = beaconHitMeshes.length > 0
      ? raycaster.intersectObjects(beaconHitMeshes, false)
      : [];

    const nextEntity = hits.length > 0 ? hits[0].object.userData.entity : null;

    if (nextEntity) {
      canvas.style.cursor = 'pointer';
    } else {
      const zoneHits = raycaster.intersectObjects(zoneHitTargets, false);
      canvas.style.cursor = zoneHits.length > 0 ? 'pointer' : 'grab';
    }

    updateTelemetryFromRay(nextEntity);

    if (nextEntity !== state.hoveredEntity) {
      state.hoveredEntity = nextEntity;
      if (typeof onHoverItem === 'function') {
        if (nextEntity) {
          onHoverItem(nextEntity.article, {
            x: lx,
            y: ly,
            clientX: e.clientX,
            clientY: e.clientY,
            categoryColor: nextEntity.colorHex,
            zoneName: nextEntity.loc.name,
          });
        } else {
          onHoverItem(null, null);
        }
      }
    } else if (nextEntity && typeof onHoverItem === 'function') {
      onHoverItem(nextEntity.article, {
        x: lx,
        y: ly,
        clientX: e.clientX,
        clientY: e.clientY,
        categoryColor: nextEntity.colorHex,
        zoneName: nextEntity.loc.name,
      });
    }
  }

  function performClickSelection(e) {
    setPointerNdcFromEvent(e);
    raycaster.setFromCamera(pointerNdc, camera);

    if (beaconHitMeshes.length > 0) {
      const hits = raycaster.intersectObjects(beaconHitMeshes, false);
      if (hits.length > 0) {
        const entity = hits[0].object.userData.entity;
        if (entity && entity.article) {
          state.selectedArticleId = entity.article.id;
          if (typeof onSelectArticle === 'function') {
            onSelectArticle(entity.article.id, entity.article);
          }
          return;
        }
      }
    }

    const zoneHits = raycaster.intersectObjects(zoneHitTargets, false);
    if (zoneHits.length > 0) {
      const z = zoneHits[0].object.userData.zone;
      if (z) {
        focusZone(z.slug);
        if (typeof onSelectZone === 'function') {
          onSelectZone(z.slug, z);
        }
      }
    }
  }

  const onPointerDown = (e) => {
    state.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without pointer capture support
    }

    if (state.activePointers.size === 1) {
      state.isDragging = true;
      state.isRightPan = e.button === 2 || e.shiftKey;
      state.downX = e.clientX;
      state.downY = e.clientY;
      state.downTime = performance.now();
      state.movedDist = 0;
      canvas.style.cursor = 'grabbing';
    } else if (state.activePointers.size === 2) {
      const pts = [...state.activePointers.values()];
      state.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  const onPointerMove = (e) => {
    if (state.activePointers.has(e.pointerId)) {
      const prev = state.activePointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      state.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (state.activePointers.size === 2) {
        const pts = [...state.activePointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (state.lastPinchDist > 0) {
          const delta = state.lastPinchDist - dist;
          state.radiusGoal = clamp(state.radiusGoal + delta * 0.18, 16, 118);
        }
        state.lastPinchDist = dist;
        state.movedDist += 12;
        return;
      }

      if (state.isDragging && state.activePointers.size === 1) {
        state.movedDist += Math.hypot(dx, dy);
        if (state.isRightPan) {
          const panScale = state.radius * 0.0014;
          const cosT = Math.cos(state.theta);
          const sinT = Math.sin(state.theta);
          state.targetGoal.x = clamp(
            state.targetGoal.x - (dx * cosT - dy * sinT) * panScale,
            -46,
            46
          );
          state.targetGoal.z = clamp(
            state.targetGoal.z - (-dx * sinT - dy * cosT) * panScale,
            -36,
            36
          );
        } else {
          state.thetaGoal -= dx * 0.0062;
          state.phiGoal = clamp(state.phiGoal - dy * 0.0052, 0.28, 1.36);
        }
        return;
      }
    }

    if (!state.isDragging) {
      performHoverRaycast(e);
    }
  };

  const onPointerUp = (e) => {
    state.activePointers.delete(e.pointerId);
    try {
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Safe no-op
    }

    if (state.activePointers.size === 1) {
      // Prevent camera jump when transitioning from 2-finger pinch back to 1-finger orbit
      state.lastPinchDist = 0;
      state.movedDist = 12;
      return;
    }

    if (state.activePointers.size === 0) {
      const wasClick =
        state.isDragging &&
        state.movedDist < 6.5 &&
        performance.now() - state.downTime < 500 &&
        e.button !== 2;
      state.isDragging = false;
      state.lastPinchDist = 0;
      canvas.style.cursor = state.hoveredEntity ? 'pointer' : 'grab';

      if (wasClick) {
        performClickSelection(e);
      }
    }
  };

  const onPointerLeave = () => {
    if (!state.isDragging && state.hoveredEntity) {
      state.hoveredEntity = null;
      canvas.style.cursor = 'grab';
      if (typeof onHoverItem === 'function') {
        onHoverItem(null, null);
      }
    }
  };

  const onWheel = (e) => {
    e.preventDefault();
    const zoomStep = clamp(e.deltaY, -140, 140) * 0.048;
    state.radiusGoal = clamp(state.radiusGoal + zoomStep, 16, 118);
  };

  const onContextMenu = (e) => {
    e.preventDefault();
  };

  const onVisibilityChange = () => {
    state.hidden = document.hidden;
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);
  document.addEventListener('visibilitychange', onVisibilityChange);

  // --------------------------------------------------------------------------
  // J. Seasonal Festivity Theme Controller, Responsive Sizing & Render Loop
  // --------------------------------------------------------------------------
  const baseObsidianBg = new THREE.Color(0x030814);
  const themeState = {
    current: DEFAULT_FESTIVITY_THEME,
    primaryGoal: new THREE.Color(DEFAULT_FESTIVITY_THEME.primary),
    secondaryGoal: new THREE.Color(DEFAULT_FESTIVITY_THEME.secondary),
    accentGoal: new THREE.Color(DEFAULT_FESTIVITY_THEME.accent),
    bgGoal: baseObsidianBg.clone(),
    colorsDirty: false,
  };

  function setFestivityTheme(festivity) {
    const next = normalizeFestivityTheme(festivity);
    themeState.current = next;
    themeState.primaryGoal.set(next.primary);
    themeState.secondaryGoal.set(next.secondary);
    themeState.accentGoal.set(next.accent);

    // Subtle atmospheric obsidian horizon tint (keeps dark readability 100% crisp)
    themeState.bgGoal.copy(baseObsidianBg);
    if (next.active) {
      themeState.bgGoal.lerp(themeState.primaryGoal, 0.07);
    }

    // Recompute target seasonal star/particle colors
    const c1 = themeState.primaryGoal;
    const c2 = themeState.secondaryGoal;
    const c3 = themeState.accentGoal;
    const white = new THREE.Color(0xf8fafc);
    for (let i = 0; i < starCount; i++) {
      let chosen;
      if (!next.active) {
        chosen = i % 5 === 0 ? c1 : i % 7 === 0 ? c3 : white;
      } else if (next.particleStyle === 'snow') {
        chosen = i % 4 === 0 ? c1 : white;
      } else if (next.particleStyle === 'tricolor') {
        chosen = i % 3 === 0 ? c1 : i % 3 === 1 ? white : c3;
      } else if (next.particleStyle === 'petals') {
        chosen = i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3;
      } else {
        chosen = i % 3 === 0 ? c1 : i % 5 === 0 ? c2 : i % 7 === 0 ? c3 : white;
      }
      starTargetColors[i * 3] = chosen.r;
      starTargetColors[i * 3 + 1] = chosen.g;
      starTargetColors[i * 3 + 2] = chosen.b;
    }
    themeState.colorsDirty = true;
  }

  function resize() {
    if (state.disposed) return;
    const rect = hostEl.getBoundingClientRect();
    const width = Math.max(280, Math.floor(rect.width || hostEl.clientWidth || 800));
    const height = Math.max(260, Math.floor(rect.height || hostEl.clientHeight || 460));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);

    // Mobile responsive label sizing & telemetry HUD polish on narrow viewports (< 500px)
    const isNarrow = width < 500;
    const isVeryNarrow = width < 390;
    const scaleFactor = isVeryNarrow ? 0.68 : isNarrow ? 0.78 : 1.0;
    for (const item of responsiveLabels) {
      const wScale = item.baseScale * scaleFactor;
      item.sprite.scale.set(wScale, wScale * 0.25, 1);
      item.sprite.visible = isNarrow ? item.primary : true;
    }
    orbitalBadgeSprite.scale.set(16.5 * scaleFactor, 2.9 * scaleFactor, 1);
    hudReadoutEl.style.fontSize = isNarrow ? '9.5px' : '10.5px';
    hudReadoutEl.style.padding = isNarrow ? '3px 8px' : '4px 10px';
  }

  const resizeObserver =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
  if (resizeObserver) {
    resizeObserver.observe(hostEl);
  }
  window.addEventListener('resize', resize);
  resize();

  function focusZone(zoneSlug) {
    if (!zoneSlug || zoneSlug === 'all' || zoneSlug === 'overview') {
      state.targetGoal.set(0, 1.0, -2.0);
      state.radiusGoal = 74;
      state.phiGoal = 0.90;
      state.thetaGoal = 0.05;
      return;
    }
    if (zoneSlug === 'acapulco') {
      state.targetGoal.set(0, 0.8, PROJ.bayOffsetZ);
      state.radiusGoal = 34;
      state.phiGoal = 0.84;
      state.thetaGoal = 0.06;
      return;
    }
    if (zoneSlug === 'guerrero') {
      state.targetGoal.set(-2.0, 1.4, -8.0);
      state.radiusGoal = 64;
      state.phiGoal = 0.86;
      state.thetaGoal = 0.04;
      return;
    }
    if (zoneSlug === 'mexico') {
      state.targetGoal.set(-4.0, 2.0, -24.0);
      state.radiusGoal = 78;
      state.phiGoal = 0.84;
      state.thetaGoal = 0.06;
      return;
    }
    const zone = ZONE_BY_SLUG.get(zoneSlug);
    if (!zone) return;
    const w = latLngToWorld(zone.lat, zone.lng);
    const y = getSurfaceBeaconY(zone.lat, zone.lng);
    state.targetGoal.set(w.x, y + 0.5, w.z);
    state.radiusGoal = zone.camRadius || 28;
    state.phiGoal = zone.camPhi || 0.82;
    if (typeof zone.camTheta === 'number') {
      state.thetaGoal = zone.camTheta;
    }
  }

  function focusArticle(articleOrId) {
    if (!articleOrId) return;
    const targetId = typeof articleOrId === 'string' ? articleOrId : articleOrId.id;
    const match = beaconEntities.find((b) => b.article && b.article.id === targetId);
    if (match) {
      state.selectedArticleId = targetId;
      state.targetGoal.set(match.x, match.y + 1.4, match.z);
      state.radiusGoal = 19.5;
      state.phiGoal = 0.78;
      return;
    }
    if (typeof articleOrId === 'object') {
      const loc = normalizeArticleLocation(articleOrId);
      const w = latLngToWorld(loc.lat, loc.lng);
      const y = getSurfaceBeaconY(loc.lat, loc.lng);
      state.targetGoal.set(w.x, y + 1.2, w.z);
      state.radiusGoal = 21;
      state.phiGoal = 0.80;
    }
  }

  const tempVec = new THREE.Vector3();
  let lastTimeMs = performance.now();

  function animate(nowMs) {
    if (state.disposed) return;
    state.rafId = requestAnimationFrame(animate);
    if (state.hidden) {
      lastTimeMs = nowMs;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) * 0.001));
    lastTimeMs = nowMs;
    const elapsed = nowMs * 0.001;

    // Cinematic auto-orbit (gently pauses while dragging or inspecting a hovered beacon)
    if (state.autoOrbit && !state.isDragging && !state.hoveredEntity) {
      state.thetaGoal += dt * 0.115;
    }

    // Exponentially damped spherical camera interpolation
    const damp = 1 - Math.exp(-dt * 6.5);
    state.theta += (state.thetaGoal - state.theta) * damp;
    state.phi += (state.phiGoal - state.phi) * damp;
    state.radius += (state.radiusGoal - state.radius) * damp;
    state.target.lerp(state.targetGoal, damp);
    updateCameraTransform();

    // Update custom terrain & Pacific Ocean shaders + radar sweep angle + seasonal festivity atmosphere
    const themeLerp = 1 - Math.exp(-dt * 3.2);
    terrainUniforms.uSweepTint.value.lerp(themeState.primaryGoal, themeLerp);
    oceanUniforms.uSweepTint.value.lerp(themeState.primaryGoal, themeLerp);
    outerOrbitMat.color.lerp(themeState.primaryGoal, themeLerp);
    innerOrbitMat.color.lerp(themeState.secondaryGoal, themeLerp);
    satNodeMat.color.lerp(themeState.accentGoal, themeLerp);
    sweepSectorMat.color.lerp(themeState.primaryGoal, themeLerp);
    laserMat.color.lerp(themeState.primaryGoal, themeLerp);
    bayGlowLight.color.lerp(themeState.primaryGoal, themeLerp);
    rimMat.color.lerp(themeState.primaryGoal, themeLerp);
    for (const rm of radarRingMats) {
      rm.color.lerp(themeState.primaryGoal, themeLerp);
    }
    scene.background.lerp(themeState.bgGoal, themeLerp);
    scene.fog.color.lerp(themeState.bgGoal, themeLerp);

    // Smoothly blend ambient 3D particle colors & seasonal drift motion
    if (themeState.colorsDirty) {
      const colArr = starGeo.attributes.color.array;
      let maxDiff = 0;
      for (let i = 0; i < colArr.length; i++) {
        const diff = starTargetColors[i] - colArr[i];
        colArr[i] += diff * themeLerp;
        if (Math.abs(diff) > maxDiff) maxDiff = Math.abs(diff);
      }
      starGeo.attributes.color.needsUpdate = true;
      if (maxDiff < 0.004) {
        themeState.colorsDirty = false;
      }
    }

    const pStyle = themeState.current.particleStyle;
    if (!prefersReducedMotion && (pStyle === 'snow' || pStyle === 'petals')) {
      const pArr = starGeo.attributes.position.array;
      const fallSpeed = pStyle === 'snow' ? 2.4 : 1.7;
      for (let i = 0; i < starCount; i++) {
        const idx3 = i * 3;
        pArr[idx3 + 1] -= dt * fallSpeed * (0.65 + (i % 5) * 0.14);
        if (pStyle === 'petals') {
          pArr[idx3] = starBasePositions[idx3] + Math.sin(elapsed * 0.9 + i) * 2.2;
        }
        if (pArr[idx3 + 1] < 2) {
          pArr[idx3 + 1] = 115 + (i % 55);
        }
      }
      starGeo.attributes.position.needsUpdate = true;
    }
    starMat.size = pStyle === 'sparkles' ? 1.15 + Math.sin(elapsed * 4.5) * 0.25 : pStyle === 'snow' ? 1.35 : 1.05;

    const radarAngle = (elapsed * 0.68) % (Math.PI * 2);
    terrainUniforms.uTime.value = elapsed;
    terrainUniforms.uRadarAngle.value = radarAngle;
    oceanUniforms.uTime.value = elapsed;
    oceanUniforms.uRadarAngle.value = radarAngle;

    sweepSectorMesh.rotation.y = -radarAngle;
    sweepLaserLine.rotation.y = -radarAngle;
    orbitalGroup.rotation.y = elapsed * 0.16;
    starField.rotation.y = elapsed * (pStyle === 'tricolor' ? 0.028 : 0.012);

    // Animate highway traffic photon streams
    for (const hwSpec of highwayTrafficSpecs) {
      const arr = hwSpec.pGeo.attributes.position.array;
      for (let i = 0; i < hwSpec.packetCount; i++) {
        const u = (elapsed * hwSpec.speed + i / hwSpec.packetCount) % 1;
        hwSpec.curve.getPoint(u, tempVec);
        arr[i * 3] = tempVec.x;
        arr[i * 3 + 1] = tempVec.y + 0.05;
        arr[i * 3 + 2] = tempVec.z;
      }
      hwSpec.pGeo.attributes.position.needsUpdate = true;
    }

    // Animate 3D Neural Satellite Bezier data packets descending to live beacons
    for (const arc of activeArcItems) {
      const arr = arc.packetGeo.attributes.position.array;
      for (let i = 0; i < arc.packetCount; i++) {
        const u = (elapsed * arc.speed + arc.phaseOffset + i / arc.packetCount) % 1;
        arc.curve.getPoint(u, tempVec);
        arr[i * 3] = tempVec.x;
        arr[i * 3 + 1] = tempVec.y;
        arr[i * 3 + 2] = tempVec.z;
      }
      arc.packetGeo.attributes.position.needsUpdate = true;
    }

    // Animate live volumetric news beacons (spinning crystal, pulsing beams & dual shockwaves)
    for (const b of beaconEntities) {
      if (!b.visible) continue;

      const isHovered = state.hoveredEntity === b;
      const isSelected = state.selectedArticleId && b.article && b.article.id === state.selectedArticleId;
      const targetScale = isHovered ? 1.52 : isSelected ? 1.32 : b.isBreaking ? 1.24 : 1.0;
      b.hoverScale += (targetScale - b.hoverScale) * Math.min(1, dt * 12);

      const bob = Math.sin(elapsed * 2.5 + b.phase) * 0.22;
      b.crystalMesh.position.y = b.baseCrystalY + bob;
      b.crystalMesh.rotation.y = elapsed * (b.isBreaking ? 1.85 : 1.1) + b.phase;
      b.crystalMesh.rotation.x = Math.sin(elapsed * 1.4 + b.phase) * 0.18;
      b.crystalMesh.scale.setScalar(b.hoverScale);

      b.cageMesh.position.y = b.baseCrystalY + bob;
      b.cageMesh.rotation.y = -elapsed * 1.25 - b.phase;
      b.cageMesh.scale.setScalar(b.hoverScale * 1.08);
      b.cageMat.opacity = isHovered ? 0.92 : b.isBreaking ? 0.65 : 0.26;

      b.haloSprite.position.y = b.baseCrystalY + bob;
      const pulseHalo = b.baseHaloScale * (0.92 + 0.14 * Math.sin(elapsed * 4.2 + b.phase));
      b.haloSprite.scale.set(pulseHalo * b.hoverScale, pulseHalo * b.hoverScale, 1);

      const beamPulse = 0.85 + 0.18 * Math.sin(elapsed * (b.isBreaking ? 5.2 : 2.8) + b.phase);
      b.beamMat.opacity = (isHovered ? 0.68 : b.isBreaking ? 0.46 : 0.28) * beamPulse;

      // Expanding primary shockwave ring
      const p1 = (elapsed * (b.isBreaking ? 1.15 : 0.72) + b.phase) % 1;
      const s1 = 0.7 + p1 * (b.isBreaking ? 4.4 : 2.8);
      b.shockRing1.scale.set(s1, s1, 1);
      b.shockMat1.opacity = (1 - p1) * (b.isBreaking ? 0.9 : 0.68);

      // Dual staggered shockwave ring for breaking news!
      if (b.shockRing2 && b.shockMat2) {
        const p2 = (elapsed * 1.15 + b.phase + 0.5) % 1;
        const s2 = 0.7 + p2 * 4.8;
        b.shockRing2.scale.set(s2, s2, 1);
        b.shockMat2.opacity = (1 - p2) * 0.75;
      }
    }

    renderer.render(scene, camera);
  }

  state.rafId = requestAnimationFrame(animate);

  // --------------------------------------------------------------------------
  // Public Stage Controller API
  // --------------------------------------------------------------------------
  return {
    setArticles(articles) {
      state.articles = Array.isArray(articles) ? articles : [];
      buildBeaconEntities(state.articles, state.categoryFilter);
    },

    setCategoryFilter(category) {
      state.categoryFilter = category || 'all';
      beaconHitMeshes = [];
      for (const entity of beaconEntities) {
        entity.visible = matchesCategoryFilter(entity.article, state.categoryFilter);
        entity.root.visible = entity.visible;
        if (entity.visible) {
          beaconHitMeshes.push(entity.hitMesh);
        }
      }
      if (state.hoveredEntity && !state.hoveredEntity.visible) {
        state.hoveredEntity = null;
        if (typeof onHoverItem === 'function') {
          onHoverItem(null, null);
        }
      }
      rebuildNeuralArcs(beaconEntities.filter((e) => e.visible));
      return beaconHitMeshes.length;
    },

    setFestivityTheme,

    focusZone,

    focusArticle,

    toggleAutoOrbit(force) {
      state.autoOrbit = typeof force === 'boolean' ? force : !state.autoOrbit;
      return state.autoOrbit;
    },

    resize,

    dispose() {
      if (state.disposed) return;
      state.disposed = true;
      cancelAnimationFrame(state.rafId);

      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('visibilitychange', onVisibilityChange);

      clearNeuralArcs();
      disposeBeaconEntities();

      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();

      renderer.dispose();
      if (stageLayer.parentNode) {
        stageLayer.parentNode.removeChild(stageLayer);
      }
    },
  };
}
