// server/agents/orchestrator.js
// BEST-IA 24/7 Autonomous Multi-Agent Newsroom Orchestrator
// Coordinates the 6 Beat Reporters, TruthShield™ Verifier, and Editor-in-Chief Best-IA in real time.

import { CATEGORIES, CATEGORY_LABELS, FEED_SOURCES, SCOPES, fetchFeedBatch } from './sources.js';
import {
  buildHeadlineFingerprint,
  computeTruthScore,
  normalizePlainSpanish,
  verifyAndClusterItems,
} from './truthshield.js';
import { AUTHOR_NAME, HOSTED_ON, NEWSROOM_AGENTS, REPORTER_BY_CATEGORY, enrichAndRedactClusters } from './reporters.js';
import { getActiveFestivity, listFestivities } from './festivities.js';

const POLL_INTERVAL_MS = 20 * 60 * 1000; // 20-minute continuous auto-refresh cadence
const MAX_ARTICLE_AGE_HOURS = 72;
const MAX_ARTICLES_PER_CATEGORY_PER_SWEEP = 14;
const MIN_ARTICLES_PER_SCOPE = 18;
const MAX_VIDEO_ARTICLES_PER_SWEEP = 10;

/**
 * Selects a strictly deduplicated, balanced batch of verified clusters across ALL 3 scopes
 * (Acapulco, Guerrero, México) and ALL 6 mandatory beats + YouTube videos.
 */
function selectBalancedClusters(clusters) {
  const selected = [];
  const selectedIds = new Set();
  const selectedFingerprints = new Set();

  function tryAdd(c) {
    if (!c || selectedIds.has(c.id)) return false;
    const fp = c.titleFingerprint || buildHeadlineFingerprint(c.title);
    if (fp && selectedFingerprints.has(fp)) return false;
    selected.push(c);
    selectedIds.add(c.id);
    if (fp) selectedFingerprints.add(fp);
    return true;
  }

  // 1. Prioritize verified playable news videos first
  let videoCount = 0;
  for (const c of clusters) {
    if (c.youtubeVideoId && tryAdd(c)) {
      videoCount++;
      if (videoCount >= MAX_VIDEO_ARTICLES_PER_SWEEP) break;
    }
  }

  // 2. Guarantee strong coverage across all 3 geographic scopes (acapulco, guerrero, mexico)
  const perScopeCount = Object.fromEntries(SCOPES.map((sc) => [sc, 0]));
  const perCategoryCount = Object.fromEntries(CATEGORIES.map((cat) => [cat, 0]));
  for (const s of selected) {
    if (perScopeCount[s.scope] !== undefined) perScopeCount[s.scope]++;
    if (perCategoryCount[s.category] !== undefined) perCategoryCount[s.category]++;
  }

  for (const sc of SCOPES) {
    for (const c of clusters) {
      if (c.scope !== sc) continue;
      if (perScopeCount[sc] >= MIN_ARTICLES_PER_SCOPE) break;
      if (tryAdd(c)) {
        perScopeCount[sc]++;
        if (perCategoryCount[c.category] !== undefined) perCategoryCount[c.category]++;
      }
    }
  }

  // 3. Guarantee balanced representation across all 6 mandatory categories
  for (const cat of CATEGORIES) {
    for (const c of clusters) {
      if (c.category !== cat) continue;
      if (perCategoryCount[cat] >= MAX_ARTICLES_PER_CATEGORY_PER_SWEEP) break;
      if (tryAdd(c)) {
        perCategoryCount[cat]++;
        if (perScopeCount[c.scope] !== undefined) perScopeCount[c.scope]++;
      }
    }
  }

  // Keep strict publishedAt DESC order across the selected batch
  selected.sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
  return selected;
}

/**
 * Merges a newly fetched Best-IA article with an already-stored article if new corroborating sources
 * or higher-quality media (direct photo / YouTube video) arrived during 24/7 live polling.
 */
function mergeWithExistingArticle(existing, incoming, aegis) {
  const existingSources = Array.isArray(existing.sources) ? existing.sources : [];
  const incomingSources = Array.isArray(incoming.sources) ? incoming.sources : [];

  const sourceMap = new Map();
  for (const s of existingSources) {
    const key = normalizePlainSpanish(s.name || s.url);
    if (key) sourceMap.set(key, s);
  }
  let addedNewSource = false;
  for (const s of incomingSources) {
    const key = normalizePlainSpanish(s.name || s.url);
    if (key && !sourceMap.has(key)) {
      sourceMap.set(key, s);
      addedNewSource = true;
    }
  }

  const upgradedImage = !existing.originalImageUrl && Boolean(incoming.originalImageUrl);
  const upgradedVideo = !existing.videoUrl && Boolean(incoming.videoUrl);

  if (!addedNewSource && !upgradedImage && !upgradedVideo) {
    return { changed: false, article: existing };
  }

  const mergedSources = [...sourceMap.values()];
  const corroborationCount = Math.max(1, mergedSources.length);
  const newTruthScore = Math.max(
    Number(existing.truthScore) || 84,
    computeTruthScore({
      corroborationCount,
      maxBaseScore: 89,
      hasDirectUrl: true,
      hasRichSnippet: Boolean(existing.summary && existing.summary.length >= 70),
      hasMedia: Boolean(incoming.originalImageUrl || existing.originalImageUrl || incoming.videoUrl || existing.videoUrl),
      seedKey: existing.id,
    })
  );

  const mergedCore = {
    ...existing,
    imageUrl: upgradedImage ? incoming.imageUrl : existing.imageUrl,
    originalImageUrl: upgradedImage ? incoming.originalImageUrl : existing.originalImageUrl,
    videoUrl: upgradedVideo ? incoming.videoUrl : existing.videoUrl,
    sources: mergedSources,
    corroborationCount,
    truthScore: newTruthScore,
    isBreaking: Boolean(existing.isBreaking || corroborationCount >= 2),
    urgency: corroborationCount >= 2 ? 'breaking' : existing.urgency,
    updatedAt: new Date().toISOString(),
  };

  if (addedNewSource) {
    const names = mergedSources.map((s) => s.name).join(', ');
    mergedCore.subtitle = `${CATEGORY_LABELS[mergedCore.category] || 'Noticias'} · ${mergedCore.zone?.name || 'Acapulco'} — Corroborado en ${corroborationCount} fuentes independientes (${names})`;
    mergedCore.keyFacts = [
      ...(Array.isArray(existing.keyFacts) ? existing.keyFacts.slice(0, 1) : []),
      `Corroboración cruzada actualizada: ${corroborationCount} medios verificados (${names})`,
      ...(Array.isArray(existing.keyFacts) ? existing.keyFacts.slice(2, 4) : []),
    ];
  }

  // Re-sign updated article with Aegis Ed25519 so GET /api/verify/:id always passes
  if (aegis && typeof aegis.signArticle === 'function') {
    const signed = aegis.signArticle(mergedCore);
    mergedCore.contentHash = signed?.contentHash || mergedCore.contentHash;
    mergedCore.signature = signed?.signature || mergedCore.signature;
  }

  return { changed: true, article: mergedCore };
}

/**
 * Creates the 24/7 Autonomous Multi-Agent Newsroom Orchestrator.
 * @param {{ store: object, aegis: object, broadcast: (type: string, data: any) => void }} deps
 */
export function createNewsroomOrchestrator({ store, aegis, broadcast } = {}) {
  const safeBroadcast = typeof broadcast === 'function' ? broadcast : () => {};

  let isRunning = false;
  let isScanning = false;
  let pollTimer = null;
  let activeScanPromise = null;
  let scanCount = 0;
  let beatCycleIndex = 0;
  let lastScanAt = null;
  let nextScanAt = null;
  let activeSourcesCount = FEED_SOURCES.length;
  let totalFakesBlocked = 0;
  let totalArticlesProcessed = 0;
  let recentEvents = [];

  const agentStates = new Map(
    NEWSROOM_AGENTS.map((a) => [
      a.id,
      {
        ...a,
        status: 'EN LÍNEA',
        state: 'EN LÍNEA',
        lastAction: 'En espera de despacho 24/7 en Acapulco',
        lastActiveAt: new Date().toISOString(),
        articlesPublished: 0,
        checksRun: 0,
      },
    ])
  );

  function findAgent(idOrNameOrCategory) {
    if (!idOrNameOrCategory) return null;
    if (agentStates.has(idOrNameOrCategory)) return agentStates.get(idOrNameOrCategory);
    const lower = String(idOrNameOrCategory).toLowerCase();
    for (const a of agentStates.values()) {
      if (a.name.toLowerCase() === lower || a.category.toLowerCase() === lower) return a;
    }
    return null;
  }

  function emitAgentActivity(agentKey, action, detail, status = 'EN LÍNEA') {
    const agent = findAgent(agentKey) || agentStates.get('agent-editor');
    const nowIso = new Date().toISOString();

    if (agent) {
      agent.status = status;
      agent.state = status;
      agent.lastAction = detail;
      agent.lastActiveAt = nowIso;
      agent.checksRun++;
    }

    const entry = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      agentId: agent?.id || 'agent-editor',
      agent: agent?.name || AUTHOR_NAME,
      name: agent?.name || AUTHOR_NAME,
      role: agent?.role || 'Redacción Autónoma 24/7',
      category: agent?.category || 'editor',
      status,
      state: status,
      action,
      detail,
      message: detail,
      timestamp: nowIso,
      createdAt: nowIso,
    };

    recentEvents.unshift(entry);
    if (recentEvents.length > 60) {
      recentEvents.length = 60;
    }

    if (store && typeof store.logAgentEvent === 'function') {
      try {
        store.logAgentEvent({ agent: entry.agent, action, detail });
      } catch {
        // Non-fatal
      }
    }

    safeBroadcast('agent_activity', entry);
    return entry;
  }

  function selectFeedsForCycle(fullSweep) {
    if (fullSweep || scanCount === 0 || scanCount % 4 === 0) {
      return FEED_SOURCES;
    }
    // Rotate 2 beats + regional direct feeds + YouTube feeds each 45s tick
    const catA = CATEGORIES[beatCycleIndex % CATEGORIES.length];
    const catB = CATEGORIES[(beatCycleIndex + 1) % CATEGORIES.length];
    beatCycleIndex = (beatCycleIndex + 2) % CATEGORIES.length;

    return FEED_SOURCES.filter(
      (f) =>
        f.category === catA ||
        f.category === catB ||
        f.kind === 'youtube_rss' ||
        f.kind === 'youtube_search' ||
        f.id === 'quadratin-acapulco-tag' ||
        f.id === 'elsur-acapulco-local'
    );
  }

  async function runScan({ fullSweep = false, reason = 'scheduled' } = {}) {
    if (activeScanPromise) {
      return activeScanPromise;
    }

    activeScanPromise = (async () => {
      const startedAt = Date.now();
      isScanning = true;
      const isInitialBootstrap = scanCount === 0;
      const feedsToPoll = selectFeedsForCycle(fullSweep || isInitialBootstrap);
      const polledCategories = [...new Set(feedsToPoll.map((f) => f.category))];

      try {
        // 1. Activate beat reporters & regional correspondents
        for (const cat of polledCategories) {
          emitAgentActivity(
            cat,
            'RADAR_SWEEP',
            `Escaneando fuentes en vivo de ${CATEGORY_LABELS[cat] || cat} en Acapulco, Guerrero y México…`,
            'ESCANEANDO'
          );
        }
        emitAgentActivity('agent-acapulco', 'SCOPE_SWEEP', 'Monitoreando prensa local de Acapulco y Bahía…', 'ESCANEANDO');
        emitAgentActivity('agent-guerrero', 'SCOPE_SWEEP', 'Monitoreando Chilpancingo, Zihuatanejo, Taxco, Iguala y Costas…', 'ESCANEANDO');
        emitAgentActivity('agent-mexico', 'SCOPE_SWEEP', 'Monitoreando CDMX, estados y agenda nacional de México…', 'ESCANEANDO');

        // 2. Parallel live RSS/Atom & YouTube fetch
        const batch = await fetchFeedBatch(feedsToPoll, {
          aegis,
          concurrency: 9,
          timeoutMs: 6000,
          maxItemsPerFeed: 16,
        });

        activeSourcesCount = Math.max(batch.activeFeeds, activeSourcesCount > 0 ? batch.activeFeeds : 0);
        const refNowMs = batch.referenceNowMs || Date.now();

        // 3. TruthShield™ Verification, Strict <=72h Freshness & Global Cross-Category Deduplication
        emitAgentActivity(
          'agent-dedup',
          'GLOBAL_DEDUP',
          `Ejecutando deduplicación semántica global sobre ${batch.items.length} despachos…`,
          'VERIFICANDO'
        );
        emitAgentActivity(
          'agent-truthshield',
          'TRUTHSHIELD_AUDIT',
          `Auditando ${batch.items.length} despachos en vivo (ventana estricta ≤${MAX_ARTICLE_AGE_HOURS}h) y cruce multi-fuente…`,
          'VERIFICANDO'
        );

        const sanitizeText = (text, maxLen) =>
          aegis && typeof aegis.sanitizeExternalText === 'function'
            ? aegis.sanitizeExternalText(text, maxLen)
            : String(text || '').slice(0, maxLen);

        const { clusters, telemetry } = verifyAndClusterItems(batch.items, {
          store,
          sanitizeText,
          referenceNowMs: refNowMs,
          maxAgeHours: MAX_ARTICLE_AGE_HOURS,
        });

        totalFakesBlocked += telemetry.fakesBlocked;

        // Prune stale articles older than 72h from SQLite store so outdated news never lingers
        let prunedCount = 0;
        const staleCutoffIso = new Date(refNowMs - MAX_ARTICLE_AGE_HOURS * 3_600_000).toISOString();
        if (store && typeof store.pruneStaleArticles === 'function') {
          try {
            const pruneRes = store.pruneStaleArticles(staleCutoffIso);
            prunedCount = typeof pruneRes === 'number' ? pruneRes : Number(pruneRes?.deleted || pruneRes?.pruned || 0);
          } catch {
            prunedCount = 0;
          }
        }

        emitAgentActivity(
          'agent-dedup',
          'DEDUP_COMPLETE',
          `Cero duplicados garantizado: ${clusters.length} eventos únicos fusionados entre Acapulco, Guerrero y México.`,
          'EN LÍNEA'
        );
        emitAgentActivity(
          'agent-truthshield',
          'TRUTHSHIELD_COMPLETE',
          `Verificados ${clusters.length} eventos vigentes (${telemetry.fresh24hCount} en últimas 24h; ${telemetry.staleRejected} desfasados >72h bloqueados).`,
          'EN LÍNEA'
        );

        // 4. Select balanced batch across all 3 scopes + all 6 mandatory beats + YouTube videos
        const targetClusters = selectBalancedClusters(clusters);

        emitAgentActivity(
          'agent-multimedia',
          'MEDIA_ENRICH',
          `Extrayendo fotografías reales (og:image) y video verificado para ${targetClusters.length} notas (cero imágenes falsas)…`,
          'VERIFICANDO'
        );
        emitAgentActivity(
          'agent-editor',
          'BEST_IA_REDACTION',
          `Redactando ${targetClusters.length} notas actuales con firma Ed25519…`,
          'REDACTANDO'
        );

        // 5. Enrich og:image / YouTube embeds & redact signed Best-IA articles
        const signedArticles = await enrichAndRedactClusters(targetClusters, {
          aegis,
          concurrency: 7,
          maxProbeCount: isInitialBootstrap ? 34 : 20,
          referenceNowMs: refNowMs,
        });

        // Build existing headline fingerprint index from store to prevent cross-scan duplicates under different IDs
        const existingFpToId = new Map();
        if (store && typeof store.listArticles === 'function') {
          try {
            const existingRows = store.listArticles({ limit: 200 }) || [];
            for (const row of existingRows) {
              const fp = buildHeadlineFingerprint(row.title);
              if (fp) existingFpToId.set(fp, row.id);
            }
          } catch {
            // Non-fatal
          }
        }

        let insertedCount = 0;
        let updatedCount = 0;
        let videosFound = 0;
        let realPhotosCount = 0;
        let broadcastBreakingCount = 0;
        const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
        const byScope = Object.fromEntries(SCOPES.map((s) => [s, 0]));

        for (const art of signedArticles) {
          const fp = buildHeadlineFingerprint(art.title);
          let existing = null;
          if (store && typeof store.getArticleById === 'function') {
            try {
              existing = store.getArticleById(art.id);
              if (!existing && fp && existingFpToId.has(fp)) {
                existing = store.getArticleById(existingFpToId.get(fp));
              }
            } catch {
              existing = null;
            }
          }

          if (byCategory[art.category] !== undefined) byCategory[art.category]++;
          if (byScope[art.scope] !== undefined) byScope[art.scope]++;
          if (art.videoUrl) videosFound++;
          if (art.imageUrl) realPhotosCount++;

          if (existing) {
            const merged = mergeWithExistingArticle(existing, art, aegis);
            if (merged.changed && store && typeof store.upsertArticle === 'function') {
              const res = store.upsertArticle(merged.article);
              const saved = res?.article || merged.article;
              updatedCount++;
              totalArticlesProcessed++;
              safeBroadcast('article_updated', { ...saved, article: saved });
            }
          } else if (store && typeof store.upsertArticle === 'function') {
            const res = store.upsertArticle(art);
            const saved = res?.article || art;
            const wasInserted = res?.inserted !== false;
            if (fp) existingFpToId.set(fp, saved.id);

            if (wasInserted) {
              insertedCount++;
              totalArticlesProcessed++;
              const beatAgent = findAgent(art.category);
              if (beatAgent) beatAgent.articlesPublished++;
              const scopeAgent = findAgent(art.scope);
              if (scopeAgent) scopeAgent.articlesPublished++;
              const editorAgent = findAgent('agent-editor');
              if (editorAgent) editorAgent.articlesPublished++;

              if (!isInitialBootstrap || broadcastBreakingCount < 6) {
                broadcastBreakingCount++;
                safeBroadcast('breaking_news', { ...saved, article: saved });
              }
            } else if (res?.updated) {
              updatedCount++;
              safeBroadcast('article_updated', { ...saved, article: saved });
            }
          }
        }

        // 6. Update all 14 agents back to EN LÍNEA
        for (const cat of polledCategories) {
          const count = byCategory[cat] || 0;
          const reporterName = REPORTER_BY_CATEGORY[cat];
          if (reporterName) {
            emitAgentActivity(
              cat,
              'BEAT_SYNCED',
              `Cobertura ${CATEGORY_LABELS[cat]} actualizada: ${count} notas verificadas.`,
              'EN LÍNEA'
            );
          }
        }
        emitAgentActivity('agent-acapulco', 'SCOPE_SYNCED', `Acapulco al día: ${byScope.acapulco} reportes verificados.`, 'EN LÍNEA');
        emitAgentActivity('agent-guerrero', 'SCOPE_SYNCED', `Guerrero al día: ${byScope.guerrero} reportes estatales verificados.`, 'EN LÍNEA');
        emitAgentActivity('agent-mexico', 'SCOPE_SYNCED', `México Nacional al día: ${byScope.mexico} reportes federales verificados.`, 'EN LÍNEA');
        emitAgentActivity('agent-multimedia', 'MEDIA_SYNCED', `${realPhotosCount} fotos reales y ${videosFound} videos verificados.`, 'EN LÍNEA');
        emitAgentActivity('agent-tendencias', 'TRENDS_SYNCED', `${telemetry.fresh24hCount} despachos en últimas 24h priorizados.`, 'EN LÍNEA');
        const activeTheme = getActiveFestivity({ now: new Date(refNowMs) });
        emitAgentActivity(
          'agent-festividades',
          'FESTIVITY_SYNCED',
          activeTheme.active
            ? `Temporada activa: ${activeTheme.name}`
            : `Modo estándar · Próxima festividad: ${activeTheme.nextHoliday?.name || 'Calendario MX'}`,
          'EN LÍNEA'
        );

        const durationMs = Date.now() - startedAt;
        scanCount++;
        lastScanAt = new Date().toISOString();
        nextScanAt = isRunning ? new Date(Date.now() + POLL_INTERVAL_MS).toISOString() : null;

        emitAgentActivity(
          'agent-editor',
          'PUBLISHED_BY_BEST_IA',
          `Barrido #${scanCount} en ${(durationMs / 1000).toFixed(1)}s: ${insertedCount} nuevas, ${updatedCount} actualizadas, ${realPhotosCount} fotos reales, ${videosFound} videos (${batch.activeFeeds}/${batch.totalFeeds} fuentes).`,
          'EN LÍNEA'
        );

        return {
          ok: true,
          reason,
          hostedOn: HOSTED_ON,
          scanCount,
          scannedFeeds: batch.totalFeeds,
          activeFeeds: batch.activeFeeds,
          inspectedItems: batch.items.length,
          verifiedClusters: clusters.length,
          publishedCount: signedArticles.length,
          insertedCount,
          updatedCount,
          realPhotosCount,
          videosFound,
          fakesBlocked: telemetry.fakesBlocked,
          staleRejected: telemetry.staleRejected,
          fresh24hCount: telemetry.fresh24hCount,
          prunedCount,
          referenceNowIso: new Date(refNowMs).toISOString(),
          byCategory,
          byScope,
          durationMs,
        };
      } catch (err) {
        emitAgentActivity(
          'agent-editor',
          'SCAN_RECOVERY',
          `Incidencia temporal de red superada automáticamente: ${err?.message || 'reintento programado'}`,
          'EN LÍNEA'
        );
        return {
          ok: false,
          error: err?.message || 'Error en barrido de redacción',
        };
      } finally {
        isScanning = false;
        activeScanPromise = null;
      }
    })();

    return activeScanPromise;
  }

  function start() {
    if (isRunning) return;
    isRunning = true;
    nextScanAt = new Date(Date.now() + POLL_INTERVAL_MS).toISOString();

    emitAgentActivity(
      'agent-editor',
      'NEWSROOM_ONLINE',
      'Redacción Autónoma BEST-IA 24/7 iniciada · Monitoreo en vivo de Acapulco y Guerrero activo.',
      'ESCANEANDO'
    );

    // Immediate parallel initial sweep across all 6 beats + YouTube feeds
    runScan({ fullSweep: true, reason: 'startup' }).catch(() => {});

    // Continuous 24/7 background polling every 20 minutes
    pollTimer = setInterval(() => {
      if (!isRunning) return;
      runScan({ fullSweep: true, reason: 'interval-20m' }).catch(() => {});
    }, POLL_INTERVAL_MS);

    if (typeof pollTimer.unref === 'function') {
      pollTimer.unref();
    }
  }

  function stop() {
    isRunning = false;
    nextScanAt = null;
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  async function scanNow() {
    return runScan({ fullSweep: true, reason: 'manual-scan-now' });
  }

  /**
   * On-demand 20-minute freshness guard for Vercel serverless & cold-start API invocations.
   * Deduplicates concurrent calls via activeScanPromise.
   */
  async function ensureFresh({ maxAgeMs = POLL_INTERVAL_MS } = {}) {
    const threshold = Math.max(10_000, Number(maxAgeMs) || POLL_INTERVAL_MS);
    const lastMs = lastScanAt ? Date.parse(lastScanAt) : NaN;
    const ageMs = Number.isFinite(lastMs) ? Math.max(0, Date.now() - lastMs) : Infinity;

    let storeEmpty = false;
    if (store && typeof store.getStats === 'function') {
      try {
        const st = store.getStats();
        if (!st || Number(st.totalArticles || 0) === 0) {
          storeEmpty = true;
        }
      } catch {
        storeEmpty = false;
      }
    }

    if (storeEmpty || !Number.isFinite(lastMs) || ageMs >= threshold) {
      const scanResult = await runScan({ fullSweep: true, reason: 'ensure-fresh' });
      return {
        ok: Boolean(scanResult?.ok),
        refreshed: true,
        lastScanAt,
        ageMs: 0,
        result: scanResult,
      };
    }

    return {
      ok: true,
      refreshed: false,
      lastScanAt,
      ageMs,
    };
  }

  function getFestivityTheme(previewId = null) {
    return getActiveFestivity({ now: new Date(), previewId });
  }

  function getStatus() {
    let dbEvents = [];
    if (store && typeof store.getAgentEvents === 'function') {
      try {
        dbEvents = store.getAgentEvents(35) || [];
      } catch {
        dbEvents = [];
      }
    }

    const mergedLogs = recentEvents.length > 0 ? recentEvents.slice(0, 40) : dbEvents;

    return {
      running: isRunning,
      scanning: isScanning,
      mode: '24/7 Autonomous Multi-Agent Newsroom',
      hostedOn: HOSTED_ON,
      author: AUTHOR_NAME,
      pollIntervalMs: POLL_INTERVAL_MS,
      scanCount,
      lastScanAt,
      nextScanAt,
      activeSources: activeSourcesCount,
      sourcesActive: activeSourcesCount,
      sourcesCount: activeSourcesCount,
      totalFeedsConfigured: FEED_SOURCES.length,
      fakesBlocked: totalFakesBlocked,
      rejectedFakeCount: totalFakesBlocked,
      totalArticlesProcessed,
      agentsCount: agentStates.size,
      agents: [...agentStates.values()],
      festivity: getActiveFestivity(),
      festivitiesCatalogCount: listFestivities().length,
      events: mergedLogs,
      recentEvents: mergedLogs,
      logs: mergedLogs,
    };
  }

  return {
    start,
    stop,
    scanNow,
    ensureFresh,
    getFestivityTheme,
    getStatus,
  };
}
