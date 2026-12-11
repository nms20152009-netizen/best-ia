import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

function resolveDefaultDbPath() {
  if (process.env.VERCEL === '1') {
    const tmpBase = process.platform === 'win32' ? path.join(os.tmpdir(), 'best-ia') : '/tmp/best-ia';
    return path.join(tmpBase, 'best_ia.sqlite');
  }
  return path.join(PROJECT_ROOT, 'data', 'best_ia.sqlite');
}

const MANDATORY_CATEGORIES = [
  'politica',
  'deportes',
  'cultura',
  'turismo',
  'espectaculos',
  'policiaca',
];

const VALID_SCOPES = new Set(['acapulco', 'guerrero', 'mexico']);

function normalizeScope(rawScope) {
  if (typeof rawScope === 'string') {
    const clean = rawScope.trim().toLowerCase();
    if (VALID_SCOPES.has(clean)) return clean;
  }
  return 'acapulco';
}

function normalizeRealImageUrl(rawImg) {
  if (!rawImg || typeof rawImg !== 'string') return null;
  const trimmed = rawImg.trim();
  if (!trimmed || trimmed.includes('/assets/fallback-')) return null;
  return trimmed;
}

const DEFAULT_ZONE = {
  slug: 'zona-dorada',
  name: 'Costera / Zona Dorada, Acapulco',
  lat: 16.8565,
  lng: -99.863,
};

function safeJsonParse(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function escapeLikePattern(str) {
  return String(str).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function normalizeZone(zone) {
  if (!zone || typeof zone !== 'object') {
    return { ...DEFAULT_ZONE };
  }
  const slug = typeof zone.slug === 'string' && zone.slug.trim() ? zone.slug.trim() : DEFAULT_ZONE.slug;
  const name = typeof zone.name === 'string' && zone.name.trim() ? zone.name.trim() : DEFAULT_ZONE.name;
  const lat = Number.isFinite(Number(zone.lat)) ? Number(zone.lat) : DEFAULT_ZONE.lat;
  const lng = Number.isFinite(Number(zone.lng)) ? Number(zone.lng) : DEFAULT_ZONE.lng;
  return { slug, name, lat, lng };
}

function rowToArticle(row) {
  if (!row) return null;
  const zone = normalizeZone(safeJsonParse(row.zone_json, DEFAULT_ZONE));
  const keyFacts = safeJsonParse(row.key_facts_json, []);
  const sources = safeJsonParse(row.sources_json, []);

  const rawUrgency = row.urgency;
  const urgencyNum = Number(rawUrgency);
  const urgency =
    rawUrgency !== null && rawUrgency !== undefined && rawUrgency !== '' && Number.isFinite(urgencyNum)
      ? urgencyNum
      : String(rawUrgency || (row.is_breaking ? 'alta' : 'normal'));

  const cleanImageUrl = normalizeRealImageUrl(row.image_url);

  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle || '',
    summary: row.summary,
    body: row.body,
    keyFacts: Array.isArray(keyFacts) ? keyFacts : [],
    author: row.author || 'Best-IA',
    reporterAgent: row.reporter_agent || 'Editor en Jefe Best-IA',
    category: row.category,
    scope: normalizeScope(row.scope),
    zone,
    imageUrl: cleanImageUrl,
    originalImageUrl: row.original_image_url || null,
    videoUrl: row.video_url || null,
    isBreaking: Boolean(row.is_breaking),
    urgency,
    truthScore: Number(row.truth_score ?? 90),
    corroborationCount: Number(row.corroboration_count ?? 1),
    sources: Array.isArray(sources) ? sources : [],
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    contentHash: row.content_hash || '',
    signature: row.signature || '',
  };
}

export function createStore(dbPath) {
  const effectiveDbPath = dbPath || resolveDefaultDbPath();
  if (effectiveDbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(effectiveDbPath), { recursive: true });
  }

  const db = new DatabaseSync(effectiveDbPath);

  // Hardened SQLite WAL & concurrency configuration
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA temp_store = MEMORY;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL,
      body TEXT NOT NULL,
      key_facts_json TEXT NOT NULL DEFAULT '[]',
      author TEXT NOT NULL DEFAULT 'Best-IA',
      reporter_agent TEXT NOT NULL DEFAULT 'Editor en Jefe Best-IA',
      category TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'acapulco',
      zone_slug TEXT NOT NULL,
      zone_json TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      original_image_url TEXT,
      video_url TEXT,
      is_breaking INTEGER NOT NULL DEFAULT 0,
      urgency TEXT NOT NULL DEFAULT 'normal',
      truth_score REAL NOT NULL DEFAULT 90,
      corroboration_count INTEGER NOT NULL DEFAULT 1,
      sources_json TEXT NOT NULL DEFAULT '[]',
      published_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      signature TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_articles_published ON articles (published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_category ON articles (category, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_zone ON articles (zone_slug, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_breaking ON articles (is_breaking DESC, published_at DESC);

    CREATE TABLE IF NOT EXISTS agent_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      category TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_agent_events_created ON agent_events (id DESC);

    CREATE TABLE IF NOT EXISTS meta_counters (
      key TEXT PRIMARY KEY,
      value INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rejected_fakes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Safe schema migration for pre-existing SQLite databases lacking `scope`
  const existingCols = db.prepare('PRAGMA table_info(articles)').all();
  if (!existingCols.some((c) => c.name === 'scope')) {
    db.exec("ALTER TABLE articles ADD COLUMN scope TEXT NOT NULL DEFAULT 'acapulco';");
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_articles_scope ON articles (scope, published_at DESC);');

  // Pre-compile all SQL statements strictly (zero dynamic SQL construction at runtime)
  const stmtInitCounter = db.prepare(`
    INSERT INTO meta_counters (key, value, updated_at)
    VALUES (?, 0, ?)
    ON CONFLICT(key) DO NOTHING
  `);
  stmtInitCounter.run('rejected_fake_count', new Date().toISOString());

  const stmtGetById = db.prepare('SELECT * FROM articles WHERE id = ? LIMIT 1');

  const stmtInsertArticle = db.prepare(`
    INSERT INTO articles (
      id, title, subtitle, summary, body, key_facts_json, author, reporter_agent,
      category, scope, zone_slug, zone_json, image_url, original_image_url, video_url,
      is_breaking, urgency, truth_score, corroboration_count, sources_json,
      published_at, updated_at, content_hash, signature
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?
    )
  `);

  const stmtUpdateArticle = db.prepare(`
    UPDATE articles SET
      title = ?,
      subtitle = ?,
      summary = ?,
      body = ?,
      key_facts_json = ?,
      author = ?,
      reporter_agent = ?,
      category = ?,
      scope = ?,
      zone_slug = ?,
      zone_json = ?,
      image_url = ?,
      original_image_url = ?,
      video_url = ?,
      is_breaking = ?,
      urgency = ?,
      truth_score = ?,
      corroboration_count = ?,
      sources_json = ?,
      published_at = ?,
      updated_at = ?,
      content_hash = ?,
      signature = ?
    WHERE id = ?
  `);

  const stmtListArticles = db.prepare(`
    SELECT * FROM articles
    WHERE (? IS NULL OR scope = ?)
      AND (? IS NULL OR category = ?)
      AND (? IS NULL OR zone_slug = ?)
      AND (? = 0 OR (video_url IS NOT NULL AND video_url != ''))
      AND (? IS NULL OR (
        title LIKE ? ESCAPE '\\'
        OR subtitle LIKE ? ESCAPE '\\'
        OR summary LIKE ? ESCAPE '\\'
        OR body LIKE ? ESCAPE '\\'
        OR zone_json LIKE ? ESCAPE '\\'
      ))
    ORDER BY published_at DESC, is_breaking DESC, truth_score DESC
    LIMIT ? OFFSET ?
  `);

  const stmtStatsSummary = db.prepare(`
    SELECT
      COUNT(*) AS total_articles,
      ROUND(AVG(truth_score), 1) AS avg_truth_score,
      SUM(CASE WHEN video_url IS NOT NULL AND video_url != '' THEN 1 ELSE 0 END) AS videos_count,
      SUM(CASE WHEN is_breaking = 1 THEN 1 ELSE 0 END) AS breaking_count,
      SUM(CASE WHEN corroboration_count >= 2 THEN 1 ELSE 0 END) AS corroborated_count,
      MAX(updated_at) AS last_updated_at
    FROM articles
  `);

  const stmtByCategory = db.prepare(`
    SELECT category, COUNT(*) AS cnt
    FROM articles
    GROUP BY category
  `);

  const stmtByZone = db.prepare(`
    SELECT zone_slug, COUNT(*) AS cnt
    FROM articles
    GROUP BY zone_slug
  `);

  const stmtByScope = db.prepare(`
    SELECT scope, COUNT(*) AS cnt
    FROM articles
    GROUP BY scope
  `);

  const stmtGetCounter = db.prepare('SELECT value FROM meta_counters WHERE key = ?');

  const stmtIncCounter = db.prepare(`
    INSERT INTO meta_counters (key, value, updated_at)
    VALUES (?, 1, ?)
    ON CONFLICT(key) DO UPDATE SET
      value = meta_counters.value + 1,
      updated_at = excluded.updated_at
  `);

  const stmtInsertRejected = db.prepare(`
    INSERT INTO rejected_fakes (reason, created_at)
    VALUES (?, ?)
  `);

  const stmtInsertAgentEvent = db.prepare(`
    INSERT INTO agent_events (agent, action, detail, category, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  const stmtPruneAgentEvents = db.prepare(`
    DELETE FROM agent_events
    WHERE id NOT IN (
      SELECT id FROM agent_events ORDER BY id DESC LIMIT 400
    )
  `);

  const stmtGetAgentEvents = db.prepare(`
    SELECT id, agent, action, detail, category, created_at
    FROM agent_events
    ORDER BY id DESC
    LIMIT ?
  `);

  const stmtPruneStaleArticles = db.prepare(`
    DELETE FROM articles
    WHERE published_at < ?
  `);

  let eventWriteCounter = 0;

  function upsertArticle(rawArticle = {}) {
    if (!rawArticle || !rawArticle.id || !rawArticle.title) {
      throw new Error('upsertArticle requires at least { id, title }');
    }

    const nowIso = new Date().toISOString();
    const id = String(rawArticle.id);
    const title = String(rawArticle.title);
    const subtitle = String(rawArticle.subtitle ?? '');
    const summary = String(rawArticle.summary ?? '');
    const body = String(rawArticle.body ?? '');
    const keyFactsArr = Array.isArray(rawArticle.keyFacts) ? rawArticle.keyFacts.map(String) : [];
    const author = String(rawArticle.author || 'Best-IA');
    const reporterAgent = String(rawArticle.reporterAgent || 'Editor en Jefe Best-IA');
    const category = MANDATORY_CATEGORIES.includes(rawArticle.category)
      ? rawArticle.category
      : 'politica';
    const scope = normalizeScope(rawArticle.scope);
    const zoneObj = normalizeZone(rawArticle.zone);
    const cleanImg = normalizeRealImageUrl(rawArticle.imageUrl);
    const imageUrl = cleanImg || '';
    const originalImageUrl =
      rawArticle.originalImageUrl && typeof rawArticle.originalImageUrl === 'string'
        ? rawArticle.originalImageUrl
        : null;
    const videoUrl =
      rawArticle.videoUrl && typeof rawArticle.videoUrl === 'string'
        ? rawArticle.videoUrl
        : null;
    const isBreakingInt = rawArticle.isBreaking ? 1 : 0;
    const urgency =
      typeof rawArticle.urgency === 'number' && Number.isFinite(rawArticle.urgency)
        ? String(Math.max(0, Math.min(100, Math.round(rawArticle.urgency))))
        : String(rawArticle.urgency || (isBreakingInt ? 'alta' : 'normal')).slice(0, 32);
    const truthScore = Number.isFinite(Number(rawArticle.truthScore))
      ? Math.max(0, Math.min(100, Math.round(Number(rawArticle.truthScore) * 10) / 10))
      : 90;
    const sourcesArr = Array.isArray(rawArticle.sources) ? rawArticle.sources : [];
    const corroborationCount = Number.isFinite(Number(rawArticle.corroborationCount))
      ? Math.max(1, Math.round(Number(rawArticle.corroborationCount)))
      : Math.max(1, sourcesArr.length);
    const publishedAt = String(rawArticle.publishedAt || nowIso);
    const updatedAt = String(rawArticle.updatedAt || nowIso);
    const contentHash = String(rawArticle.contentHash || '');
    const signature = String(rawArticle.signature || '');

    const keyFactsJson = JSON.stringify(keyFactsArr);
    const zoneJson = JSON.stringify(zoneObj);
    const sourcesJson = JSON.stringify(sourcesArr);

    const existing = stmtGetById.get(id);

    if (!existing) {
      stmtInsertArticle.run(
        id,
        title,
        subtitle,
        summary,
        body,
        keyFactsJson,
        author,
        reporterAgent,
        category,
        scope,
        zoneObj.slug,
        zoneJson,
        imageUrl,
        originalImageUrl,
        videoUrl,
        isBreakingInt,
        urgency,
        truthScore,
        corroborationCount,
        sourcesJson,
        publishedAt,
        updatedAt,
        contentHash,
        signature
      );
      const insertedRow = stmtGetById.get(id);
      return {
        inserted: true,
        updated: false,
        article: rowToArticle(insertedRow),
      };
    }

    // Preserve a previously resolved real image/video if a subsequent poll lacked one
    const existingCleanImg = normalizeRealImageUrl(existing.image_url);
    const finalImageUrl = cleanImg || existingCleanImg || '';
    const finalOriginalImg =
      cleanImg
        ? originalImageUrl
        : existingCleanImg
          ? existing.original_image_url
          : null;
    const finalVideoUrl = videoUrl || existing.video_url || null;

    const meaningfullyChanged =
      existing.content_hash !== contentHash ||
      existing.scope !== scope ||
      Number(existing.corroboration_count) !== corroborationCount ||
      Number(existing.truth_score) !== truthScore ||
      existing.video_url !== finalVideoUrl ||
      (existing.image_url || '') !== finalImageUrl ||
      existing.sources_json !== sourcesJson;

    if (!meaningfullyChanged) {
      return {
        inserted: false,
        updated: false,
        article: rowToArticle(existing),
      };
    }

    stmtUpdateArticle.run(
      title,
      subtitle,
      summary,
      body,
      keyFactsJson,
      author,
      reporterAgent,
      category,
      scope,
      zoneObj.slug,
      zoneJson,
      finalImageUrl,
      finalOriginalImg,
      finalVideoUrl,
      isBreakingInt,
      urgency,
      truthScore,
      corroborationCount,
      sourcesJson,
      publishedAt,
      nowIso,
      contentHash,
      signature,
      id
    );

    const updatedRow = stmtGetById.get(id);
    return {
      inserted: false,
      updated: true,
      article: rowToArticle(updatedRow),
    };
  }

  function listArticles(filters = {}) {
    const scopeRaw =
      typeof filters.scope === 'string' && filters.scope.trim() && filters.scope !== 'all'
        ? filters.scope.trim().toLowerCase()
        : null;
    const scopeFilter = scopeRaw && VALID_SCOPES.has(scopeRaw) ? scopeRaw : null;

    let categoryFilter =
      typeof filters.category === 'string' && filters.category.trim() && filters.category !== 'all'
        ? filters.category.trim().toLowerCase()
        : null;

    let onlyVideosFlag =
      filters.onlyVideos === true ||
      filters.onlyVideos === 1 ||
      filters.onlyVideos === '1' ||
      filters.onlyVideos === 'true'
        ? 1
        : 0;

    if (categoryFilter === 'videos') {
      onlyVideosFlag = 1;
      categoryFilter = null;
    }

    const zoneFilter =
      typeof filters.zone === 'string' && filters.zone.trim() && filters.zone !== 'all'
        ? filters.zone.trim().toLowerCase()
        : null;

    const rawQ = typeof filters.q === 'string' ? filters.q.trim().slice(0, 140) : '';
    const likeParam = rawQ ? `%${escapeLikePattern(rawQ)}%` : null;

    const safeLimit = Math.max(1, Math.min(200, Math.trunc(Number(filters.limit) || 60)));
    const safeOffset = Math.max(0, Math.trunc(Number(filters.offset) || 0));

    const rows = stmtListArticles.all(
      scopeFilter,
      scopeFilter,
      categoryFilter,
      categoryFilter,
      zoneFilter,
      zoneFilter,
      onlyVideosFlag,
      likeParam,
      likeParam,
      likeParam,
      likeParam,
      likeParam,
      likeParam,
      safeLimit,
      safeOffset
    );

    return rows.map(rowToArticle);
  }

  function getArticleById(id) {
    if (!id || typeof id !== 'string') return null;
    const row = stmtGetById.get(id.trim());
    return rowToArticle(row);
  }

  function getStats() {
    const summary = stmtStatsSummary.get() || {};
    const catRows = stmtByCategory.all();
    const zoneRows = stmtByZone.all();
    const scopeRows = stmtByScope.all();
    const rejectedRow = stmtGetCounter.get('rejected_fake_count');

    const byCategory = {};
    for (const cat of MANDATORY_CATEGORIES) {
      byCategory[cat] = 0;
    }
    for (const row of catRows) {
      if (row.category) {
        byCategory[row.category] = Number(row.cnt || 0);
      }
    }

    const byScope = { acapulco: 0, guerrero: 0, mexico: 0 };
    for (const row of scopeRows) {
      if (row.scope && Object.prototype.hasOwnProperty.call(byScope, row.scope)) {
        byScope[row.scope] = Number(row.cnt || 0);
      }
    }

    const byZone = {};
    for (const row of zoneRows) {
      if (row.zone_slug) {
        byZone[row.zone_slug] = Number(row.cnt || 0);
      }
    }

    const rejectedFakeCount = Number(rejectedRow?.value || 0);
    const totalArticles = Number(summary.total_articles || 0);

    return {
      totalArticles,
      byCategory,
      byScope,
      byZone,
      avgTruthScore: totalArticles > 0 ? Number(summary.avg_truth_score || 92) : 0,
      videosCount: Number(summary.videos_count || 0),
      breakingCount: Number(summary.breaking_count || 0),
      corroboratedCount: Number(summary.corroborated_count || 0),
      rejectedFakeCount,
      fakesBlocked: rejectedFakeCount,
      lastUpdatedAt: summary.last_updated_at || null,
    };
  }

  function logAgentEvent(entry = {}) {
    const agent = String(entry.agent || 'Best-IA').slice(0, 80);
    const action = String(entry.action || 'status').slice(0, 80);
    const detail = String(entry.detail || '').slice(0, 500);
    const category = entry.category ? String(entry.category).slice(0, 40) : null;
    const createdAt = new Date().toISOString();

    const info = stmtInsertAgentEvent.run(agent, action, detail, category, createdAt);
    eventWriteCounter += 1;
    if (eventWriteCounter % 50 === 0) {
      stmtPruneAgentEvents.run();
    }

    return {
      id: Number(info.lastInsertRowid || 0),
      agent,
      action,
      detail,
      category,
      timestamp: createdAt,
      createdAt,
    };
  }

  function getAgentEvents(limit = 40) {
    const safeLimit = Math.max(1, Math.min(200, Math.trunc(Number(limit) || 40)));
    const rows = stmtGetAgentEvents.all(safeLimit);
    return rows.map((r) => ({
      id: Number(r.id),
      agent: r.agent,
      action: r.action,
      detail: r.detail,
      category: r.category || null,
      timestamp: r.created_at,
      createdAt: r.created_at,
    }));
  }

  function incrementRejectedFake(reason = 'unverified_or_irrelevant') {
    const nowIso = new Date().toISOString();
    const cleanReason = String(reason || 'unverified').slice(0, 260);
    stmtInsertRejected.run(cleanReason, nowIso);
    stmtIncCounter.run('rejected_fake_count', nowIso);
    const row = stmtGetCounter.get('rejected_fake_count');
    return Number(row?.value || 0);
  }

  function pruneStaleArticles(cutoffIso) {
    if (!cutoffIso) return 0;
    const parsedDate = cutoffIso instanceof Date ? cutoffIso : new Date(cutoffIso);
    if (Number.isNaN(parsedDate.getTime())) return 0;
    const iso = parsedDate.toISOString();
    const info = stmtPruneStaleArticles.run(iso);
    return Number(info?.changes || 0);
  }

  function close() {
    db.close();
  }

  return {
    upsertArticle,
    listArticles,
    getArticleById,
    getStats,
    logAgentEvent,
    getAgentEvents,
    incrementRejectedFake,
    pruneStaleArticles,
    close,
  };
}
