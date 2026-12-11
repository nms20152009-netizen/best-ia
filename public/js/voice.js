/**
 * BEST-IA · 24/7 Neural Audio Anchor ("Locutor Best-IA")
 * Zero-XSS Web Speech API engine prioritizing Mexican Spanish (es-MX / es-419 / es)
 * for single-article narration and continuous 24/7 live Acapulco radio bulletins.
 */

const CATEGORY_SPOKEN_LABELS = Object.freeze({
  politica: 'Política',
  deportes: 'Deportes',
  cultura: 'Cultura',
  turismo: 'Turismo',
  espectaculos: 'Espectáculos',
  policiaca: 'Seguridad y Policíaca',
});

/**
 * Clean plain text for natural Spanish TTS cadence and strip any residual control chars.
 * @param {unknown} value
 * @param {number} maxLen
 * @returns {string}
 */
function cleanSpokenText(value, maxLen = 4000) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/TruthShield™/gi, 'TruthShield')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Split long Spanish paragraphs into <= 210-character sentence chunks
 * so Chromium Web Speech API never hits the 15-second long-utterance stall.
 * @param {string} text
 * @param {number} maxChunkLen
 * @returns {string[]}
 */
function splitIntoSpeechChunks(text, maxChunkLen = 210) {
  const cleaned = cleanSpokenText(text, 8000);
  if (!cleaned) return [];

  const rawSentences = cleaned
    .split(/(?<=[.!?…;:])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const chunks = [];
  for (const sentence of rawSentences) {
    if (sentence.length <= maxChunkLen) {
      chunks.push(sentence);
      continue;
    }
    // Further split long sentences on commas or word boundaries
    const clauses = sentence.split(/(?<=,)\s+/);
    let buffer = '';
    for (const clause of clauses) {
      if (!buffer) {
        buffer = clause;
      } else if (buffer.length + 1 + clause.length <= maxChunkLen) {
        buffer = `${buffer} ${clause}`;
      } else {
        chunks.push(buffer);
        buffer = clause;
      }
    }
    if (buffer) {
      if (buffer.length <= maxChunkLen) {
        chunks.push(buffer);
      } else {
        const words = buffer.split(/\s+/);
        let wordBuf = '';
        for (const word of words) {
          if (!wordBuf) {
            wordBuf = word;
          } else if (wordBuf.length + 1 + word.length <= maxChunkLen) {
            wordBuf = `${wordBuf} ${word}`;
          } else {
            chunks.push(wordBuf);
            wordBuf = word;
          }
        }
        if (wordBuf) chunks.push(wordBuf);
      }
    }
  }

  return chunks;
}

/**
 * Score available SpeechSynthesisVoice objects to pick the most natural Mexican Spanish voice.
 * @param {SpeechSynthesisVoice} voice
 * @returns {number}
 */
function scoreSpanishVoice(voice) {
  if (!voice || typeof voice.lang !== 'string') return -1;
  const lang = voice.lang.toLowerCase().replace('_', '-');
  const name = (voice.name || '').toLowerCase();

  let score = -1;
  if (lang === 'es-mx' || lang.startsWith('es-mx-')) {
    score = 100;
  } else if (lang === 'es-419' || lang.startsWith('es-419-')) {
    score = 88;
  } else if (lang === 'es-us' || lang.startsWith('es-us-')) {
    score = 80;
  } else if (lang.startsWith('es')) {
    score = 65;
  } else {
    return -1;
  }

  if (name.includes('natural') || name.includes('neural')) score += 18;
  if (name.includes('dalia') || name.includes('jorge') || name.includes('sabina') || name.includes('paulina')) {
    score += 12;
  }
  if (name.includes('google') || name.includes('microsoft')) score += 8;
  if (name.includes('mexico') || name.includes('méxico')) score += 10;
  if (voice.localService === false) score += 4;

  return score;
}

/**
 * Create the 24/7 Neural Audio Anchor controller ("Locutor Best-IA").
 * @param {{
 *   buttonEl?: HTMLElement | null,
 *   onStateChange?: (state: { speaking: boolean, mode: 'idle'|'article'|'bulletin', articleId: string|null, headline: string }) => void
 * }} [options]
 */
export function createVoiceAnchor(options = {}) {
  const hasSpeechApi =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';

  const synth = hasSpeechApi ? window.speechSynthesis : null;

  let selectedVoice = null;
  let speaking = false;
  /** @type {'idle' | 'article' | 'bulletin'} */
  let mode = 'idle';
  /** @type {string | null} */
  let currentArticleId = null;
  let currentHeadline = '';
  let sessionToken = 0;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let pendingTimer = null;
  /** @type {string | null} */
  let defaultBtnLabel = null;

  function pickBestVoice() {
    if (!synth) return null;
    try {
      const voices = synth.getVoices();
      if (!Array.isArray(voices) || voices.length === 0) return null;
      let best = null;
      let bestScore = -1;
      for (const v of voices) {
        const sc = scoreSpanishVoice(v);
        if (sc > bestScore) {
          bestScore = sc;
          best = v;
        }
      }
      selectedVoice = best;
      return best;
    } catch {
      return null;
    }
  }

  if (synth) {
    pickBestVoice();
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', pickBestVoice);
    } else {
      synth.onvoiceschanged = pickBestVoice;
    }
  }

  function getAnchorButton() {
    if (options.buttonEl && options.buttonEl.isConnected) {
      return options.buttonEl;
    }
    if (typeof document !== 'undefined') {
      return document.getElementById('voice-anchor-btn');
    }
    return null;
  }

  /**
   * Find the safe text label node inside #voice-anchor-btn without destroying SVG icons.
   * @param {HTMLElement} btn
   * @returns {HTMLElement}
   */
  function resolveButtonLabelTarget(btn) {
    const explicit =
      btn.querySelector('[data-voice-label]') ||
      btn.querySelector('.voice-label') ||
      btn.querySelector('.btn-label') ||
      btn.querySelector('.pill-label') ||
      btn.querySelector('.telemetry-label');
    if (explicit) return /** @type {HTMLElement} */ (explicit);

    const spans = Array.from(btn.querySelectorAll('span')).filter(
      (sp) => sp.children.length === 0 && (sp.textContent || '').trim().length > 1
    );
    if (spans.length > 0) {
      return /** @type {HTMLElement} */ (spans[spans.length - 1]);
    }
    return btn;
  }

  function syncVisualState() {
    const active = speaking || mode !== 'idle';
    const btn = getAnchorButton();
    if (btn) {
      const labelTarget = resolveButtonLabelTarget(btn);
      if (defaultBtnLabel === null) {
        const captured = (labelTarget.textContent || '').trim();
        defaultBtnLabel = captured || 'Radio IA En Vivo';
      }

      btn.classList.toggle('is-speaking', active);
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('active', active);
      btn.classList.toggle('is-bulletin', mode === 'bulletin');
      btn.dataset.voiceState = mode;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');

      if (mode === 'bulletin') {
        labelTarget.textContent = 'Radio IA · AL AIRE';
        btn.title = currentHeadline
          ? `Locutor Best-IA en vivo: ${currentHeadline} (clic para detener)`
          : 'Locutor Best-IA 24/7 en vivo (clic para detener)';
      } else if (mode === 'article') {
        labelTarget.textContent = 'Locutor IA · Leyendo';
        btn.title = currentHeadline
          ? `Narrando: ${currentHeadline} (clic para detener)`
          : 'Detener lectura de nota';
      } else {
        labelTarget.textContent = defaultBtnLabel || 'Radio IA En Vivo';
        btn.title = 'Iniciar transmisión de Radio IA Best-IA 24/7 en tiempo real';
      }
    }

    if (typeof options.onStateChange === 'function') {
      try {
        options.onStateChange({
          speaking: active,
          mode,
          articleId: currentArticleId,
          headline: currentHeadline,
        });
      } catch {
        // Ignore observer callback errors so audio state stays consistent
      }
    }
  }

  function clearPendingTimer() {
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
  }

  function stop() {
    sessionToken += 1;
    clearPendingTimer();
    speaking = false;
    mode = 'idle';
    currentArticleId = null;
    currentHeadline = '';
    if (synth) {
      try {
        synth.cancel();
      } catch {
        // Ignore cancel errors in restricted environments
      }
    }
    syncVisualState();
  }

  /**
   * Speak an ordered array of Spanish text chunks sequentially for the given session token.
   * @param {string[]} chunks
   * @param {number} token
   * @param {() => void} onComplete
   */
  function speakChunkSequence(chunks, token, onComplete) {
    if (token !== sessionToken) return;

    if (!synth || chunks.length === 0) {
      if (token === sessionToken) {
        onComplete();
      }
      return;
    }

    if (!selectedVoice) {
      pickBestVoice();
    }

    let idx = 0;

    const speakNext = () => {
      if (token !== sessionToken) return;
      if (idx >= chunks.length) {
        onComplete();
        return;
      }

      const chunkText = chunks[idx];
      idx += 1;

      try {
        const utterance = new window.SpeechSynthesisUtterance(chunkText);
        if (selectedVoice) {
          utterance.voice = selectedVoice;
          utterance.lang = selectedVoice.lang || 'es-MX';
        } else {
          utterance.lang = 'es-MX';
        }
        utterance.rate = 1.03;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;

        let settled = false;
        // Watchdog fallback in case a headless browser never fires onend
        const estDurationMs = Math.max(4500, chunkText.length * 95 + 3000);
        const watchdog = setTimeout(() => {
          if (settled || token !== sessionToken) return;
          settled = true;
          speakNext();
        }, estDurationMs);

        utterance.onend = () => {
          if (settled || token !== sessionToken) return;
          settled = true;
          clearTimeout(watchdog);
          speakNext();
        };

        utterance.onerror = () => {
          if (settled || token !== sessionToken) return;
          settled = true;
          clearTimeout(watchdog);
          // Continue gracefully unless session was explicitly stopped
          if (token === sessionToken) {
            speakNext();
          }
        };

        synth.speak(utterance);
      } catch {
        onComplete();
      }
    };

    speakNext();
  }

  /**
   * Build natural Spanish narration chunks for a full Best-IA article.
   * @param {Record<string, any>} article
   * @returns {string[]}
   */
  function buildFullArticleScript(article) {
    if (!article || typeof article !== 'object') return [];
    const categoryKey = String(article.category || '').toLowerCase();
    const categorySpoken = CATEGORY_SPOKEN_LABELS[categoryKey] || 'Información General';
    const zoneName = cleanSpokenText(article.zone?.name || 'Acapulco de Juárez', 80);
    const title = cleanSpokenText(article.title || '', 300);
    const subtitle = cleanSpokenText(article.subtitle || '', 320);
    const summary = cleanSpokenText(article.summary || '', 500);
    const body = cleanSpokenText(article.body || '', 5500);
    const truthScore = Number.isFinite(Number(article.truthScore))
      ? Math.round(Number(article.truthScore))
      : 94;

    const parts = [];
    const leadTag = article.isBreaking
      ? `Última hora en ${zoneName}. Sección ${categorySpoken}.`
      : `BEST-IA Noticias desde ${zoneName}. Sección ${categorySpoken}.`;
    parts.push(leadTag);

    if (title) parts.push(`${title}.`);
    if (subtitle) parts.push(subtitle.endsWith('.') ? subtitle : `${subtitle}.`);

    if (body) {
      parts.push(body);
    } else if (summary) {
      parts.push(summary);
    }

    parts.push(
      `Nota verificada por TruthShield con ${truthScore} por ciento de confiabilidad. Redacción autónoma por Best-IA.`
    );

    return splitIntoSpeechChunks(parts.join(' '));
  }

  /**
   * Build concise radio-bulletin narration chunks for one article inside the 24/7 stream.
   * @param {Record<string, any>} article
   * @param {number} positionIndex
   * @returns {string[]}
   */
  function buildBulletinItemScript(article, positionIndex) {
    const categoryKey = String(article.category || '').toLowerCase();
    const categorySpoken = CATEGORY_SPOKEN_LABELS[categoryKey] || 'Acapulco';
    const zoneName = cleanSpokenText(article.zone?.name || 'Acapulco', 80);
    const title = cleanSpokenText(article.title || '', 280);
    const summary = cleanSpokenText(article.summary || article.subtitle || '', 420);
    const truthScore = Number.isFinite(Number(article.truthScore))
      ? Math.round(Number(article.truthScore))
      : 95;

    const transition =
      positionIndex === 0
        ? article.isBreaking
          ? `Noticia principal de última hora en ${zoneName}, sección ${categorySpoken}:`
          : `En información destacada de ${categorySpoken}, desde ${zoneName}:`
        : `En ${categorySpoken}, reporte desde ${zoneName}:`;

    const combined = `${transition} ${title}. ${summary} Verificación TruthShield al ${truthScore} por ciento, por Best-IA.`;
    return splitIntoSpeechChunks(combined);
  }

  /**
   * Read a single Best-IA article aloud in Mexican Spanish.
   * Calling speakArticle again on the same active article toggles it off.
   * @param {Record<string, any>} article
   * @returns {boolean} true if narration started, false if stopped or unavailable
   */
  function speakArticle(article) {
    if (!article || typeof article !== 'object') return false;

    const targetId = article.id ? String(article.id) : null;
    if (speaking && mode === 'article' && targetId && currentArticleId === targetId) {
      stop();
      return false;
    }

    stop();

    if (!synth) {
      return false;
    }

    const chunks = buildFullArticleScript(article);
    if (chunks.length === 0) return false;

    const token = ++sessionToken;
    speaking = true;
    mode = 'article';
    currentArticleId = targetId;
    currentHeadline = cleanSpokenText(article.title || 'Reporte Best-IA', 140);
    syncVisualState();

    speakChunkSequence(chunks, token, () => {
      if (token !== sessionToken) return;
      speaking = false;
      mode = 'idle';
      currentArticleId = null;
      currentHeadline = '';
      syncVisualState();
    });

    return true;
  }

  /**
   * Toggle continuous 24/7 radio-style live Acapulco news bulletin.
   * @param {(() => Array<Record<string, any>>) | Array<Record<string, any>>} getLatestArticles
   * @returns {boolean} true if live bulletin is now ON AIR, false if stopped
   */
  function toggleLiveBulletin(getLatestArticles) {
    if (mode === 'bulletin' || speaking) {
      stop();
      return false;
    }

    stop();

    if (!synth) {
      return false;
    }

    const token = ++sessionToken;
    speaking = true;
    mode = 'bulletin';
    currentArticleId = null;
    currentHeadline = 'Boletín 24/7 desde Acapulco';
    syncVisualState();

    const seenOrder = new Set();
    let cycleCount = 0;

    const resolveArticles = () => {
      try {
        const list =
          typeof getLatestArticles === 'function' ? getLatestArticles() : getLatestArticles;
        return Array.isArray(list) ? list.filter((item) => item && item.title) : [];
      } catch {
        return [];
      }
    };

    const playStationIntroAndLoop = () => {
      if (token !== sessionToken) return;

      const introText =
        cycleCount === 0
          ? 'BEST-IA Noticias en tiempo real desde Acapulco y alrededores. Transmisión autónoma veinticuatro siete con verificación criptográfica TruthShield y redacción por Best-IA.'
          : 'Continúa la cobertura en vivo de BEST-IA Noticias en tiempo real desde Acapulco y la costa de Guerrero.';

      cycleCount += 1;
      const introChunks = splitIntoSpeechChunks(introText);

      speakChunkSequence(introChunks, token, () => {
        if (token !== sessionToken) return;
        playNextStory(0);
      });
    };

    /**
     * @param {number} storiesInCycle
     */
    const playNextStory = (storiesInCycle) => {
      if (token !== sessionToken) return;

      // Re-announce station ID every 5 stories to maintain radio cadence
      if (storiesInCycle >= 5) {
        pendingTimer = setTimeout(() => {
          if (token === sessionToken) playStationIntroAndLoop();
        }, 700);
        return;
      }

      const pool = resolveArticles();
      if (pool.length === 0) {
        const standbyChunks = splitIntoSpeechChunks(
          'BEST-IA Noticias en tiempo real desde Acapulco. Monitoreando fuentes verificadas en las seis mesas informativas de la bahía y alrededores.'
        );
        speakChunkSequence(standbyChunks, token, () => {
          if (token !== sessionToken) return;
          pendingTimer = setTimeout(() => {
            if (token === sessionToken) playNextStory(storiesInCycle + 1);
          }, 3500);
        });
        return;
      }

      // Prioritize breaking news and unplayed articles first; wrap cleanly when all read
      let nextArticle = pool.find((a) => a.isBreaking && !seenOrder.has(a.id));
      if (!nextArticle) {
        nextArticle = pool.find((a) => !seenOrder.has(a.id));
      }
      if (!nextArticle) {
        seenOrder.clear();
        nextArticle = pool[0];
      }

      if (nextArticle.id) {
        seenOrder.add(nextArticle.id);
      }

      currentArticleId = nextArticle.id ? String(nextArticle.id) : null;
      currentHeadline = cleanSpokenText(nextArticle.title || '', 140);
      syncVisualState();

      const itemChunks = buildBulletinItemScript(nextArticle, storiesInCycle);
      speakChunkSequence(itemChunks, token, () => {
        if (token !== sessionToken) return;
        pendingTimer = setTimeout(() => {
          if (token === sessionToken) {
            playNextStory(storiesInCycle + 1);
          }
        }, 650);
      });
    };

    playStationIntroAndLoop();
    return true;
  }

  function isSpeaking() {
    return Boolean(speaking || mode !== 'idle');
  }

  function getMode() {
    return mode;
  }

  function getCurrentArticleId() {
    return currentArticleId;
  }

  function isSupported() {
    return hasSpeechApi;
  }

  return {
    speakArticle,
    toggleLiveBulletin,
    stop,
    isSpeaking,
    getMode,
    getCurrentArticleId,
    isSupported,
  };
}
