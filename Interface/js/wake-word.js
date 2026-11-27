/**
 * CIPHRA AUREL — WAKE WORD DETECTOR MODULE (NOISE-RESILIENT)
 * Advanced Wake Word engine engineered to detect "Hay Commander" / "Hey Commander"
 * reliably even under heavy background noise, ambient music, or mumbling.
 *
 * Strategies:
 * 1. Multi-Hypothesis Inspection: Scans all 5 SpeechRecognition alternatives.
 * 2. Instant Interim Evaluation: Triggers immediately without waiting for end-of-speech silence.
 * 3. Phonetic Normalization: Strips accents, punctuation, and collapsed letters.
 * 4. Broad Regex + Sliding Window Levenshtein Fuzzy Matching: Tolerates noise distortions.
 * 5. Fast-Reconnection Watchdog: Restarts recognition within 80ms if silence resets it.
 */

const WakeWordDetector = (() => {
    let recognition = null;
    let isRunning = false;
    let shouldBeRunning = false;
    let isSupported = false;
    let cooldownUntil = 0;
    const COOLDOWN_MS = 2500;

    // Default to Spanish (best matches "Hay", "Comander", "Che", etc.)
    let currentLanguage = (navigator.language && navigator.language.startsWith('es')) 
        ? navigator.language 
        : 'es-419';

    // Regex for exact / near-exact phonetic matches
    const WAKE_PATTERNS = [
        /\b(hey|hay|hi|high|ay|ey|ei|ai|che|ok|oye|hola|oe|el|al|ha)?\s*com+an?d[a-z]*\b/i,
        /\b(com+an?d[a-z]*|comandante)\b/i,
        /\b(con\s*mander|con\s*mandar|con\s*mar|com\s*mander)\b/i
    ];

    const FAREWELL_PATTERNS = [
        /\b(goodbye|bye|adi[oó]s|hasta luego|que descanses|nos vemos|terminar|cancelar|apagar|cerrar|chau|chao)\s*(com+an?d[a-z]*)?\b/i,
        /\b(chau|chao|adios|bye)\b/i
    ];

    const listeners = {
        wakeWord: [],
        farewell: [],
        transcript: [],
        statusChange: [],
        error: []
    };

    function on(event, callback) {
        if (listeners[event]) listeners[event].push(callback);
    }

    function emit(event, ...args) {
        if (listeners[event]) {
            listeners[event].forEach(cb => {
                try { cb(...args); } catch (e) { console.error(`[WakeWordDetector] ${event} error:`, e); }
            });
        }
    }

    function checkSupport() {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        isSupported = !!SpeechRec;
        return isSupported;
    }

    function normalizeText(text) {
        if (!text) return '';
        let s = text.toLowerCase().trim();
        const accents = { 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ñ': 'n' };
        for (const [k, v] of Object.entries(accents)) {
            s = s.replaceAll(k, v);
        }
        // Remove special punctuation but keep spaces
        s = s.replace(/[^a-z0-9\s]/g, ' ');
        // Collapse multiple spaces
        return s.replace(/\s+/g, ' ').trim();
    }

    /**
     * Levenshtein Distance for fuzzy matching noisy speech tokens
     */
    function levenshtein(s1, s2) {
        if (s1.length < s2.length) return levenshtein(s2, s1);
        if (s2.length === 0) return s1.length;
        let prev = [];
        for (let j = 0; j <= s2.length; j++) prev[j] = j;

        for (let i = 0; i < s1.length; i++) {
            const curr = [i + 1];
            for (let j = 0; j < s2.length; j++) {
                const cost = s1[i] === s2[j] ? 0 : 1;
                curr[j + 1] = Math.min(
                    prev[j + 1] + 1,       // deletion
                    curr[j] + 1,           // insertion
                    prev[j] + cost         // substitution
                );
            }
            prev = curr;
        }
        return prev[s2.length];
    }

    /**
     * Evaluates a phrase against Wake-Word criteria with fuzzy tolerance
     */
    function testWakeCriteria(rawPhrase) {
        const clean = normalizeText(rawPhrase);
        if (!clean) return false;

        // 1. Direct Regex check
        for (const pat of WAKE_PATTERNS) {
            if (pat.test(clean)) return true;
        }

        // 2. Token / Fuzzy check for distorted words
        const words = clean.split(' ');
        for (const w of words) {
            if (w.length >= 6) {
                if (levenshtein(w, 'commander') <= 2 || levenshtein(w, 'comander') <= 2) {
                    return true;
                }
            }
        }

        // 3. Sliding Bigram check (e.g. "ay comande", "ai coman")
        for (let i = 0; i < words.length - 1; i++) {
            const bigram = `${words[i]} ${words[i + 1]}`;
            if (levenshtein(bigram, 'hay commander') <= 3 || 
                levenshtein(bigram, 'hey commander') <= 3 ||
                levenshtein(bigram, 'hay comander') <= 3) {
                return true;
            }
        }

        return false;
    }

    function testFarewellCriteria(rawPhrase) {
        const clean = normalizeText(rawPhrase);
        if (!clean) return false;
        for (const pat of FAREWELL_PATTERNS) {
            if (pat.test(clean)) return true;
        }
        return false;
    }

    function createRecognitionInstance() {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) return null;

        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 5; // Scan all 5 alternative hypotheses
        rec.lang = currentLanguage;

        rec.onstart = () => {
            isRunning = true;
            emit('statusChange', 'listening');
            console.log(`[WakeWordDetector] Active with Noise Tolerance (Lang: ${currentLanguage})`);
        };

        rec.onresult = (event) => {
            const now = Date.now();
            let primaryTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; i++) {
                const res = event.results[i];
                primaryTranscript = res[0].transcript.trim().toLowerCase();
                const isFinal = res.isFinal;

                emit('transcript', primaryTranscript, isFinal);

                if (now <= cooldownUntil) continue;

                // Inspect ALL alternatives for wake-word or farewell
                for (let alt = 0; alt < res.length; alt++) {
                    const altText = res[alt].transcript.trim().toLowerCase();

                    // Check Wake Word
                    if (testWakeCriteria(altText)) {
                        cooldownUntil = now + COOLDOWN_MS;
                        console.info(`[WakeWordDetector] WAKE DETECTED in alt #${alt}: "${altText}"`);
                        emit('wakeWord', { phrase: altText, timestamp: now });
                        return;
                    }

                    // Check Farewell
                    if (testFarewellCriteria(altText)) {
                        cooldownUntil = now + 1500;
                        console.info(`[WakeWordDetector] FAREWELL DETECTED in alt #${alt}: "${altText}"`);
                        emit('farewell', { phrase: altText, timestamp: now });
                        return;
                    }
                }
            }
        };

        rec.onerror = (event) => {
            if (event.error === 'no-speech') return; // Silence between words is normal
            console.warn('[WakeWordDetector] Error:', event.error);
            emit('error', event.error);

            if (event.error === 'not-allowed') {
                shouldBeRunning = false;
                isRunning = false;
                emit('statusChange', 'denied');
            }
        };

        rec.onend = () => {
            isRunning = false;
            emit('statusChange', 'stopped');

            // Fast Watchdog auto-restart (80ms)
            if (shouldBeRunning) {
                setTimeout(() => {
                    if (shouldBeRunning && !isRunning) {
                        try {
                            rec.start();
                        } catch (err) {}
                    }
                }, 80);
            }
        };

        return rec;
    }

    function setLanguage(newLang) {
        currentLanguage = newLang;
        console.log('[WakeWordDetector] Language switched to:', newLang);
        if (recognition) {
            const wasRunning = isRunning;
            stop();
            recognition = null;
            if (wasRunning) start();
        }
    }

    function start() {
        if (!checkSupport()) {
            console.warn('[WakeWordDetector] SpeechRecognition not supported.');
            emit('statusChange', 'unsupported');
            return false;
        }

        shouldBeRunning = true;
        if (!recognition) {
            recognition = createRecognitionInstance();
        }

        if (!isRunning && recognition) {
            try {
                recognition.start();
                return true;
            } catch (e) {
                return false;
            }
        }
        return true;
    }

    function stop() {
        shouldBeRunning = false;
        if (recognition && isRunning) {
            try {
                recognition.stop();
            } catch (e) {}
        }
        isRunning = false;
        emit('statusChange', 'stopped');
    }

    function simulateWakeWord() {
        const now = Date.now();
        cooldownUntil = now + COOLDOWN_MS;
        console.log('[WakeWordDetector] Simulated "Hay Commander" wake word.');
        emit('wakeWord', { phrase: 'hay commander (simulado)', timestamp: now });
    }

    function simulateFarewell() {
        const now = Date.now();
        cooldownUntil = now + 1500;
        console.log('[WakeWordDetector] Simulated "Adiós Commander" farewell.');
        emit('farewell', { phrase: 'adiós commander (simulado)', timestamp: now });
    }

    return {
        on,
        start,
        stop,
        setLanguage,
        getLanguage: () => currentLanguage,
        simulateWakeWord,
        simulateFarewell,
        isSupported: checkSupport,
        isRunning: () => isRunning
    };
})();

window.WakeWordDetector = WakeWordDetector;
