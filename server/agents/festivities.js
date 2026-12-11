// server/agents/festivities.js
// 15th Autonomous Cloud Agent — Agente de Temporada y Festividades (BEST-IA 24/7)
// Exact Mexico City (America/Mexico_City) calendar + algorithmic movable holidays (Semana Santa, Día del Padre).
// Zero external dependencies — Node.js v24 ESM.

const MEXICO_TZ = 'America/Mexico_City';

/**
 * Extracts exact { year, month, day } in America/Mexico_City timezone.
 */
function getMexicoCalendarDate(nowInput = new Date()) {
  const d = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const safeDate = Number.isFinite(d.getTime()) ? d : new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: MEXICO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const [y, m, day] = fmt.format(safeDate).split('-').map((n) => parseInt(n, 10));
  return { year: y, month: m, day, dateObj: safeDate };
}

function toDayNumber(year, month, day) {
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function fromDayNumber(dayNum) {
  const d = new Date(dayNum * 86_400_000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    iso: d.toISOString().slice(0, 10),
  };
}

function formatIsoDate(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Anonymous Gregorian Computus for Easter Sunday (Domingo de Resurrección).
 */
export function getEasterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

/**
 * Father's Day in Mexico: 3rd Sunday of June.
 */
export function getThirdSundayOfJune(year) {
  const juneFirstDow = new Date(Date.UTC(year, 5, 1)).getUTCDay(); // 0 = Sun
  const firstSunday = juneFirstDow === 0 ? 1 : 8 - juneFirstDow;
  return { year, month: 6, day: firstSunday + 14 };
}

const DEFAULT_THEME = {
  id: 'default',
  name: 'BEST-IA · Edición En Vivo',
  subtitle: 'Acapulco · Guerrero · México en tiempo real 24/7',
  icon: '⚡',
  badgeText: 'EN VIVO 24/7',
  ribbonGradient: 'linear-gradient(90deg, rgba(0,240,255,0.18), rgba(16,185,129,0.16), rgba(59,130,246,0.18))',
  palette: {
    primary: '#00F0FF',
    secondary: '#10B981',
    accent: '#3B82F6',
    glow: 'rgba(0,240,255,0.18)',
  },
  particleStyle: 'none',
};

/**
 * Catalog of all 17 Mexican, Guerrero & Acapulco seasonal festivity looks.
 */
const FESTIVITY_DEFINITIONS = [
  {
    id: 'guadalupe',
    name: 'Víspera del 12 de Diciembre · Día de la Virgen de Guadalupe',
    subtitle: 'Celebración guadalupana y peregrinaciones en Acapulco, Guerrero y todo México',
    icon: '✨',
    badgeText: '12 DE DICIEMBRE · GUADALUPE',
    ribbonGradient: 'linear-gradient(90deg, rgba(16,185,129,0.28), rgba(245,158,11,0.24), rgba(251,113,133,0.24))',
    palette: {
      primary: '#10B981',
      secondary: '#F59E0B',
      accent: '#FB7185',
      glow: 'rgba(16,185,129,0.22)',
    },
    particleStyle: 'stars',
    getWindow: (y) => ({ start: toDayNumber(y, 12, 8), end: toDayNumber(y, 12, 12) }),
  },
  {
    id: 'navidad',
    name: 'Temporada Navideña · Posadas y Navidad',
    subtitle: 'Espíritu navideño, posadas y temporada decembrina en Acapulco, Guerrero y México',
    icon: '🎄',
    badgeText: 'TEMPORADA NAVIDEÑA',
    ribbonGradient: 'linear-gradient(90deg, rgba(16,185,129,0.28), rgba(245,158,11,0.24), rgba(239,68,68,0.26))',
    palette: {
      primary: '#10B981',
      secondary: '#F59E0B',
      accent: '#EF4444',
      glow: 'rgba(16,185,129,0.24)',
    },
    particleStyle: 'snow',
    getWindow: (y) => ({ start: toDayNumber(y, 12, 13), end: toDayNumber(y, 12, 26) }),
  },
  {
    id: 'anio-nuevo',
    name: 'Año Nuevo · Gala Acapulco y México',
    subtitle: 'Gala de pirotecnia en la Bahía de Acapulco y celebración de Año Nuevo en México',
    icon: '🎆',
    badgeText: 'GALA DE AÑO NUEVO',
    ribbonGradient: 'linear-gradient(90deg, rgba(245,158,11,0.28), rgba(56,189,248,0.24), rgba(253,230,138,0.24))',
    palette: {
      primary: '#F59E0B',
      secondary: '#38BDF8',
      accent: '#FDE68A',
      glow: 'rgba(245,158,11,0.24)',
    },
    particleStyle: 'sparkles',
    // Spans Dec 27 (year) through Jan 3 (year + 1)
    getWindow: (y) => ({ start: toDayNumber(y, 12, 27), end: toDayNumber(y + 1, 1, 3) }),
  },
  {
    id: 'reyes',
    name: 'Día de Reyes · Tradición en Acapulco y México',
    subtitle: 'Rosca de Reyes y celebración familiar en todo el país',
    icon: '👑',
    badgeText: 'DÍA DE REYES',
    ribbonGradient: 'linear-gradient(90deg, rgba(245,158,11,0.26), rgba(99,102,241,0.26), rgba(251,191,36,0.22))',
    palette: {
      primary: '#F59E0B',
      secondary: '#6366F1',
      accent: '#FBBF24',
      glow: 'rgba(245,158,11,0.22)',
    },
    particleStyle: 'stars',
    getWindow: (y) => ({ start: toDayNumber(y, 1, 4), end: toDayNumber(y, 1, 7) }),
  },
  {
    id: 'candelaria',
    name: 'Día de la Candelaria · Tradición Mexicana',
    subtitle: 'Celebración tradicional del 2 de febrero en Guerrero y México',
    icon: '🕯️',
    badgeText: 'DÍA DE LA CANDELARIA',
    ribbonGradient: 'linear-gradient(90deg, rgba(245,158,11,0.26), rgba(251,146,60,0.24), rgba(253,224,71,0.22))',
    palette: {
      primary: '#F59E0B',
      secondary: '#FB923C',
      accent: '#FDE047',
      glow: 'rgba(245,158,11,0.20)',
    },
    particleStyle: 'sparkles',
    getWindow: (y) => ({ start: toDayNumber(y, 1, 30), end: toDayNumber(y, 2, 2) }),
  },
  {
    id: 'san-valentin',
    name: 'Día del Amor y la Amistad',
    subtitle: 'Celebración del 14 de febrero en Acapulco, Guerrero y México',
    icon: '💫',
    badgeText: '14 DE FEBRERO',
    ribbonGradient: 'linear-gradient(90deg, rgba(244,63,94,0.26), rgba(236,72,153,0.26), rgba(245,158,11,0.20))',
    palette: {
      primary: '#F43F5E',
      secondary: '#EC4899',
      accent: '#FBBF24',
      glow: 'rgba(244,63,94,0.22)',
    },
    particleStyle: 'sparkles',
    getWindow: (y) => ({ start: toDayNumber(y, 2, 10), end: toDayNumber(y, 2, 15) }),
  },
  {
    id: 'bandera',
    name: 'Día de la Bandera de México · 24 de Febrero',
    subtitle: 'Homenaje a nuestro lábaro patrio desde Iguala, cuna de la Bandera, y todo México',
    icon: '🇲🇽',
    badgeText: 'DÍA DE LA BANDERA',
    ribbonGradient: 'linear-gradient(90deg, rgba(0,139,85,0.30), rgba(248,250,252,0.16), rgba(206,17,38,0.30))',
    palette: {
      primary: '#008B55',
      secondary: '#F8FAFC',
      accent: '#CE1126',
      glow: 'rgba(0,139,85,0.22)',
    },
    particleStyle: 'tricolor',
    getWindow: (y) => ({ start: toDayNumber(y, 2, 21), end: toDayNumber(y, 2, 25) }),
  },
  {
    id: 'primavera',
    name: 'Equinoccio de Primavera · Sol del Pacífico',
    subtitle: 'Llegada de la primavera en las playas de Acapulco, Guerrero y todo México',
    icon: '☀️',
    badgeText: 'PRIMAVERA',
    ribbonGradient: 'linear-gradient(90deg, rgba(245,158,11,0.26), rgba(16,185,129,0.24), rgba(6,182,212,0.24))',
    palette: {
      primary: '#F59E0B',
      secondary: '#10B981',
      accent: '#06B6D4',
      glow: 'rgba(245,158,11,0.22)',
    },
    particleStyle: 'sparkles',
    getWindow: (y) => ({ start: toDayNumber(y, 3, 18), end: toDayNumber(y, 3, 24) }),
  },
  {
    id: 'semana-santa',
    name: 'Semana Santa · Temporada Turística Acapulco y México',
    subtitle: 'Cobertura especial de playas, vialidad y turismo en Acapulco, Guerrero y México',
    icon: '🌊',
    badgeText: 'SEMANA SANTA',
    ribbonGradient: 'linear-gradient(90deg, rgba(6,182,212,0.28), rgba(245,158,11,0.24), rgba(56,189,248,0.26))',
    palette: {
      primary: '#06B6D4',
      secondary: '#F59E0B',
      accent: '#38BDF8',
      glow: 'rgba(6,182,212,0.24)',
    },
    particleStyle: 'sparkles',
    // Palm Sunday (-7d from Easter) minus 4 days = Easter - 11d .. Easter
    getWindow: (y) => {
      const easter = getEasterSunday(y);
      const easterDay = toDayNumber(easter.year, easter.month, easter.day);
      return { start: easterDay - 11, end: easterDay };
    },
  },
  {
    id: 'dia-nino',
    name: 'Día de la Niñez · 30 de Abril',
    subtitle: 'Celebración para las niñas y niños de Acapulco, Guerrero y México',
    icon: '🎈',
    badgeText: 'DÍA DE LA NIÑEZ',
    ribbonGradient: 'linear-gradient(90deg, rgba(56,189,248,0.26), rgba(250,204,21,0.24), rgba(244,114,182,0.24))',
    palette: {
      primary: '#38BDF8',
      secondary: '#FACC15',
      accent: '#F472B6',
      glow: 'rgba(56,189,248,0.22)',
    },
    particleStyle: 'sparkles',
    getWindow: (y) => ({ start: toDayNumber(y, 4, 27), end: toDayNumber(y, 5, 1) }),
  },
  {
    id: 'cinco-mayo',
    name: 'Batalla de Puebla · 5 de Mayo',
    subtitle: 'Conmemoración histórica nacional en México',
    icon: '🇲🇽',
    badgeText: '5 DE MAYO',
    ribbonGradient: 'linear-gradient(90deg, rgba(0,139,85,0.28), rgba(245,158,11,0.22), rgba(206,17,38,0.28))',
    palette: {
      primary: '#008B55',
      secondary: '#F59E0B',
      accent: '#CE1126',
      glow: 'rgba(0,139,85,0.22)',
    },
    particleStyle: 'tricolor',
    getWindow: (y) => ({ start: toDayNumber(y, 5, 3), end: toDayNumber(y, 5, 6) }),
  },
  {
    id: 'dia-madres',
    name: 'Día de las Madres · 10 de Mayo',
    subtitle: 'Homenaje a las madres de Acapulco, Guerrero y todo México',
    icon: '🌸',
    badgeText: '10 DE MAYO · DÍA DE LAS MADRES',
    ribbonGradient: 'linear-gradient(90deg, rgba(236,72,153,0.26), rgba(168,85,247,0.24), rgba(245,158,11,0.22))',
    palette: {
      primary: '#EC4899',
      secondary: '#A855F7',
      accent: '#F59E0B',
      glow: 'rgba(236,72,153,0.22)',
    },
    particleStyle: 'petals',
    getWindow: (y) => ({ start: toDayNumber(y, 5, 7), end: toDayNumber(y, 5, 11) }),
  },
  {
    id: 'dia-padre',
    name: 'Día del Padre · Celebración en México',
    subtitle: 'Reconocimiento a los padres de Acapulco, Guerrero y México',
    icon: '⭐',
    badgeText: 'DÍA DEL PADRE',
    ribbonGradient: 'linear-gradient(90deg, rgba(59,130,246,0.28), rgba(6,182,212,0.24), rgba(245,158,11,0.22))',
    palette: {
      primary: '#3B82F6',
      secondary: '#06B6D4',
      accent: '#F59E0B',
      glow: 'rgba(59,130,246,0.22)',
    },
    particleStyle: 'stars',
    // 3rd Sunday of June -4d .. +1d
    getWindow: (y) => {
      const fd = getThirdSundayOfJune(y);
      const fdDay = toDayNumber(fd.year, fd.month, fd.day);
      return { start: fdDay - 4, end: fdDay + 1 };
    },
  },
  {
    id: 'verano',
    name: 'Temporada de Verano · Acapulco y Costas de México',
    subtitle: 'Vacaciones de verano, ocupación hotelera y agenda cultural en Guerrero y México',
    icon: '🌴',
    badgeText: 'TEMPORADA DE VERANO',
    ribbonGradient: 'linear-gradient(90deg, rgba(6,182,212,0.26), rgba(16,185,129,0.22), rgba(245,158,11,0.24))',
    palette: {
      primary: '#06B6D4',
      secondary: '#F59E0B',
      accent: '#10B981',
      glow: 'rgba(6,182,212,0.22)',
    },
    particleStyle: 'sparkles',
    getWindow: (y) => ({ start: toDayNumber(y, 7, 15), end: toDayNumber(y, 8, 15) }),
  },
  {
    id: 'independencia',
    name: 'Mes Patrio · Independencia de México',
    subtitle: 'Fiestas Patrias y Grito de Independencia en Acapulco, Chilpancingo y todo México',
    icon: '🇲🇽',
    badgeText: 'MES PATRIO · VIVA MÉXICO',
    ribbonGradient: 'linear-gradient(90deg, rgba(0,139,85,0.34), rgba(248,250,252,0.18), rgba(206,17,38,0.34))',
    palette: {
      primary: '#008B55',
      secondary: '#F8FAFC',
      accent: '#CE1126',
      glow: 'rgba(0,139,85,0.24)',
    },
    particleStyle: 'tricolor',
    getWindow: (y) => ({ start: toDayNumber(y, 9, 1), end: toDayNumber(y, 9, 17) }),
  },
  {
    id: 'dia-muertos',
    name: 'Día de Muertos · Tradición y Cempasúchil',
    subtitle: 'Ofrendas, desfiles y memoria viva en Acapulco, Guerrero y México',
    icon: '🌼',
    badgeText: 'DÍA DE MUERTOS',
    ribbonGradient: 'linear-gradient(90deg, rgba(255,140,0,0.32), rgba(139,92,246,0.28), rgba(236,72,153,0.28))',
    palette: {
      primary: '#FF8C00',
      secondary: '#8B5CF6',
      accent: '#EC4899',
      glow: 'rgba(255,140,0,0.24)',
    },
    particleStyle: 'petals',
    getWindow: (y) => ({ start: toDayNumber(y, 10, 24), end: toDayNumber(y, 11, 3) }),
  },
  {
    id: 'revolucion',
    name: 'Aniversario de la Revolución Mexicana · 20 de Noviembre',
    subtitle: 'Conmemoración del 20 de noviembre y puente revolucionario en Acapulco y México',
    icon: '🇲🇽',
    badgeText: '20 DE NOVIEMBRE · REVOLUCIÓN',
    ribbonGradient: 'linear-gradient(90deg, rgba(206,17,38,0.28), rgba(245,158,11,0.24), rgba(0,139,85,0.26))',
    palette: {
      primary: '#CE1126',
      secondary: '#F59E0B',
      accent: '#008B55',
      glow: 'rgba(206,17,38,0.22)',
    },
    particleStyle: 'tricolor',
    getWindow: (y) => ({ start: toDayNumber(y, 11, 17), end: toDayNumber(y, 11, 21) }),
  },
];

const FESTIVITY_BY_ID = new Map(FESTIVITY_DEFINITIONS.map((f) => [f.id, f]));

function computeNextHoliday(todayDayNum, year) {
  let best = null;
  for (const candidateYear of [year, year + 1]) {
    for (const def of FESTIVITY_DEFINITIONS) {
      const win = def.getWindow(candidateYear);
      const diff = win.start - todayDayNum;
      if (diff > 0 && (!best || diff < best.daysUntil)) {
        best = {
          id: def.id,
          name: def.name,
          startDate: fromDayNumber(win.start).iso,
          daysUntil: diff,
          icon: def.icon,
          _def: def,
          _window: win,
        };
      }
    }
  }
  return best;
}

/**
 * Lists all 17 configured seasonal festivities with their computed windows for the given year.
 */
export function listFestivities(year = getMexicoCalendarDate().year) {
  return FESTIVITY_DEFINITIONS.map((def) => {
    const win = def.getWindow(year);
    return {
      id: def.id,
      name: def.name,
      subtitle: def.subtitle,
      icon: def.icon,
      badgeText: def.badgeText,
      palette: { ...def.palette },
      particleStyle: def.particleStyle,
      activeWindow: {
        start: fromDayNumber(win.start).iso,
        end: fromDayNumber(win.end).iso,
      },
    };
  });
}

/**
 * Automatically detects the active (or upcoming <=5 days) Mexican/Guerrero/Acapulco festivity
 * using exact America/Mexico_City calendar dates and movable holiday algorithms.
 * Supports allowlisted previewId override for live theme previews.
 */
export function getActiveFestivity({ now = new Date(), previewId = null } = {}) {
  const { year, month, day, dateObj } = getMexicoCalendarDate(now);
  const todayDayNum = toDayNumber(year, month, day);
  const updatedAt = dateObj.toISOString();
  const nextRaw = computeNextHoliday(todayDayNum, year);
  const nextHoliday = nextRaw
    ? {
        id: nextRaw.id,
        name: nextRaw.name,
        startDate: nextRaw.startDate,
        daysUntil: nextRaw.daysUntil,
        icon: nextRaw.icon,
      }
    : null;

  // 1. Optional allowlisted previewId override
  if (previewId && typeof previewId === 'string') {
    const cleanId = previewId.trim().toLowerCase();
    if (cleanId === 'default' || cleanId === 'none') {
      return {
        active: false,
        ...DEFAULT_THEME,
        activeWindow: null,
        nextHoliday,
        updatedAt,
        mode: 'cloud-24-7',
        preview: true,
      };
    }
    const previewDef = FESTIVITY_BY_ID.get(cleanId);
    if (previewDef) {
      const win = previewDef.getWindow(year);
      return {
        active: true,
        id: previewDef.id,
        name: previewDef.name,
        subtitle: previewDef.subtitle,
        icon: previewDef.icon,
        badgeText: previewDef.badgeText,
        ribbonGradient: previewDef.ribbonGradient,
        palette: { ...previewDef.palette },
        particleStyle: previewDef.particleStyle,
        activeWindow: {
          start: fromDayNumber(win.start).iso,
          end: fromDayNumber(win.end).iso,
        },
        nextHoliday,
        updatedAt,
        mode: 'cloud-24-7',
        preview: true,
      };
    }
  }

  // 2. Check active window across (year - 1, year) so year-wrapping holidays like anio-nuevo work on Jan 1..3
  for (const checkYear of [year - 1, year]) {
    for (const def of FESTIVITY_DEFINITIONS) {
      const win = def.getWindow(checkYear);
      if (todayDayNum >= win.start && todayDayNum <= win.end) {
        return {
          active: true,
          id: def.id,
          name: def.name,
          subtitle: def.subtitle,
          icon: def.icon,
          badgeText: def.badgeText,
          ribbonGradient: def.ribbonGradient,
          palette: { ...def.palette },
          particleStyle: def.particleStyle,
          activeWindow: {
            start: fromDayNumber(win.start).iso,
            end: fromDayNumber(win.end).iso,
          },
          nextHoliday,
          updatedAt,
          mode: 'cloud-24-7',
        };
      }
    }
  }

  // 3. Auto-activate upcoming preview ribbon when a holiday is <= 5 days away
  if (nextRaw && nextRaw.daysUntil <= 5 && nextRaw._def) {
    const def = nextRaw._def;
    const daysLabel = nextRaw.daysUntil === 1 ? 'MAÑANA' : `EN ${nextRaw.daysUntil} DÍAS`;
    return {
      active: true,
      id: def.id,
      name: `Próximamente · ${def.name}`,
      subtitle: def.subtitle,
      icon: def.icon,
      badgeText: `PRÓXIMAMENTE · ${daysLabel}`,
      ribbonGradient: def.ribbonGradient,
      palette: { ...def.palette },
      particleStyle: def.particleStyle,
      activeWindow: {
        start: fromDayNumber(nextRaw._window.start).iso,
        end: fromDayNumber(nextRaw._window.end).iso,
      },
      nextHoliday,
      updatedAt,
      mode: 'cloud-24-7',
    };
  }

  // 4. Default Obsidian/Cyan Silicon Valley look between holiday windows
  return {
    active: false,
    ...DEFAULT_THEME,
    activeWindow: {
      start: formatIsoDate(year, month, day),
      end: formatIsoDate(year, month, day),
    },
    nextHoliday,
    updatedAt,
    mode: 'cloud-24-7',
  };
}
