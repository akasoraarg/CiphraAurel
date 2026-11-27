/**
 * CIPHRA AUREL — WAKE WORD & COMMAND BRIDGE
 * Supports:
 *   1. Wake Word alone ("Hey/Hay Commander") -> enters LISTENING & waits for command.
 *   2. Wake Word + inline command in one breath ("Hey Commander abrí el temporizador") ->
 *      activates AND dispatches the command cleanly without cooldown swallowing it.
 *   3. Direct actionable commands from IDLE (e.g. "abrí el temporizador", "activá un pomodoro",
 *      "mostrame mis tareas") so the user can trigger actions immediately by voice.
 *   4. Farewell Detection ("Goodbye/Adiós/Chau Commander").
 *
 * PRIVACY: Explicit consent (`hasSpeechConsent()`) is required before starting Web Speech API.
 */

const WakeWordDetector = (() => {
    const CONSENT_KEY = 'speech_recognition_consent';
    let recognition = null;
    let isRunning = false;
    let shouldBeRunning = false;
    let isSupported = false;
    let cooldownUntil = 0;
    let commandDebounceTimer = null;
    let pendingCommandText = '';
    const COOLDOWN_MS = 1800;

    let currentLanguage = (typeof navigator !== 'undefined' && navigator.language && navigator.language.startsWith('es'))
        ? navigator.language
        : 'es-419';

    const WAKE_PATTERNS = [
        /\b(hey|hay|hi|high|ay|ey|ei|ai|che|ok|oye|hola|oe|el|al|ha)?\s*com+an?d[a-z]*\b/i,
        /\b(com+an?d[a-z]*|comandante)\b/i,
        /\b(con\s*mander|con\s*mandar|con\s*mar|com\s*mander)\b/i
    ];

    const FAREWELL_PATTERNS = [
        /\b(goodbye|bye|adi[oó]s|hasta luego|que descanses|nos vemos|terminar|cancelar|apagar|cerrar|chau|chao)\s*(com+an?d[a-z]*)?\b/i,
        /\b(chau|chao|adios|bye)\b/i
    ];

    // Direct commands recognized even from IDLE without repeating "Hey Commander"
    const DIRECT_IDLE_COMMAND_PATTERNS = [
        /\b(abri|abre|abrime|abreme|mostra|mostrame|mostrar|ver|ir\s+al|anda\s+al|volver\s+al|pone|pon|inicia|activa|empeza|arranca|crea|agrega|anota|completa|termina|pausa|reanuda|reinicia|salta)\b.*\b(temporizador|timer|pomodoro|alarma|tareas?|clima|dashboard|panel|agenda|reloj)\b/i,
        /\b(que hora|hora es|que tengo para hoy|cuanto falta.*pomodoro)\b/i,
        /^\s*(dashboard|panel|tareas|temporizador|pomodoro|alarmas|clima)\s*$/i
    ];

    const listeners = {
        wakeWord: [],
        command: [],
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
                try { cb(...args); } catch (e) { console.error(`[WakeWordDetector] ${event}:`, e); }
            });
        }
        if (window.EventBus) {
            window.EventBus.emit(`voice:${event}`, args[0]);
        }
    }

    function checkSupport() {
        if (typeof window === 'undefined') return false;
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        isSupported = !!SpeechRec;
        return isSupported;
    }

    function hasSpeechConsent() {
        if (typeof StorageService !== 'undefined') {
            return StorageService.get(CONSENT_KEY, false) === true;
        }
        return false;
    }

    function setSpeechConsent(granted) {
        if (typeof StorageService !== 'undefined') {
            StorageService.set(CONSENT_KEY, Boolean(granted));
        }
        if (!granted) {
            stop();
            emit('statusChange', 'consent-required');
        }
    }

    function levenshtein(s1, s2) {
        if (s1.length < s2.length) return levenshtein(s2, s1);
        if (s2.length === 0) return s1.length;
        let prev = [];
        for (let j = 0; j <= s2.length; j++) prev[j] = j;
        for (let i = 0; i < s1.length; i++) {
            const curr = [i + 1];
            for (let j = 0; j < s2.length; j++) {
                const cost = s1[i] === s2[j] ? 0 : 1;
                curr[j + 1] = Math.min(prev[j + 1] + 1, curr[j] + 1, prev[j] + cost);
            }
            prev = curr;
        }
        return prev[s2.length];
    }

    function testWakeCriteria(rawPhrase) {
        const clean = AurelUtils.normalizeText(rawPhrase);
        if (!clean) return false;
        for (const pat of WAKE_PATTERNS) {
            if (pat.test(clean)) return true;
        }
        const words = clean.split(' ');
        for (const w of words) {
            if (w.length >= 6 && (levenshtein(w, 'commander') <= 2 || levenshtein(w, 'comander') <= 2)) {
                return true;
            }
        }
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

    function testDirectIdleCommand(rawPhrase) {
        const clean = AurelUtils.normalizeText(rawPhrase);
        if (!clean) return false;
        return DIRECT_IDLE_COMMAND_PATTERNS.some(pat => pat.test(clean));
    }

    function stripWakePrefix(rawPhrase) {
        return String(rawPhrase || '')
            .replace(/^\s*(?:hey|hay|hi|ay|ey|ei|ok|oye|hola)?\s*com+an?d[a-z]*[,.:;\s]*/i, '')
            .trim();
    }

    function testFarewellCriteria(rawPhrase) {
        const clean = AurelUtils.normalizeText(rawPhrase);
        if (!clean) return false;
        return FAREWELL_PATTERNS.some(pat => pat.test(clean));
    }

    function dispatchPendingCommand(text, fromIdle = false) {
        if (commandDebounceTimer) {
            clearTimeout(commandDebounceTimer);
            commandDebounceTimer = null;
        }
        const cleaned = stripWakePrefix(text);
        pendingCommandText = '';
        if (!cleaned || cleaned.length < 2) return;
        if (testWakeCriteria(cleaned) && cleaned.split(/\s+/).length <= 2) return;
        cooldownUntil = Date.now() + 900;
        emit('command', { text: cleaned, fromIdle, timestamp: Date.now() });
    }

    function createRecognitionInstance() {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) return null;

        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 5;
        rec.lang = currentLanguage;

        rec.onstart = () => {
            isRunning = true;
            emit('statusChange', 'listening');
        };

        rec.onresult = (event) => {
            const now = Date.now();
            const assistantState = window.StateManager ? window.StateManager.getState() : 'idle';

            for (let i = event.resultIndex; i < event.results.length; i++) {
                const res = event.results[i];
                const primaryTranscript = res[0].transcript.trim();
                const isFinal = res.isFinal;

                emit('transcript', primaryTranscript, isFinal);

                // 1. Farewell when listening
                if (assistantState === 'listening' && now > cooldownUntil) {
                    for (let alt = 0; alt < res.length; alt++) {
                        const altText = res[alt].transcript.trim();
                        if (testFarewellCriteria(altText)) {
                            cooldownUntil = now + 1500;
                            emit('farewell', { phrase: altText, timestamp: now });
                            return;
                        }
                    }
                }

                // 2. IDLE state: Wake word OR direct actionable command
                if (assistantState === 'idle') {
                    let wakeMatchedText = null;
                    for (let alt = 0; alt < res.length; alt++) {
                        const altText = res[alt].transcript.trim();
                        if (testWakeCriteria(altText)) {
                            wakeMatchedText = altText;
                            break;
                        }
                    }

                    if (wakeMatchedText) {
                        const inlineCmd = stripWakePrefix(wakeMatchedText);
                        // If user is mid-sentence ("Hay commander..."), wait for final or debounce to capture full command
                        if (inlineCmd.length > 3) {
                            if (isFinal) {
                                cooldownUntil = now + COOLDOWN_MS;
                                emit('wakeWord', { phrase: wakeMatchedText, inlineCommand: inlineCmd, timestamp: now });
                                dispatchPendingCommand(inlineCmd, true);
                                return;
                            }
                            pendingCommandText = inlineCmd;
                            if (commandDebounceTimer) clearTimeout(commandDebounceTimer);
                            commandDebounceTimer = setTimeout(() => {
                                if (pendingCommandText) {
                                    emit('wakeWord', { phrase: wakeMatchedText, inlineCommand: pendingCommandText, timestamp: Date.now() });
                                    dispatchPendingCommand(pendingCommandText, true);
                                }
                            }, 950);
                            return;
                        }

                        if (now > cooldownUntil) {
                            cooldownUntil = now + COOLDOWN_MS;
                            emit('wakeWord', { phrase: wakeMatchedText, inlineCommand: '', timestamp: now });
                            return;
                        }
                    }

                    // Direct command from IDLE without repeating wake word (on final or clear phrase)
                    if (isFinal && now > cooldownUntil && testDirectIdleCommand(primaryTranscript)) {
                        cooldownUntil = now + 1200;
                        dispatchPendingCommand(primaryTranscript, true);
                        return;
                    }
                    continue;
                }

                // 3. LISTENING state: capture spoken command
                if (assistantState === 'listening') {
                    const candidate = stripWakePrefix(primaryTranscript);
                    if (!candidate) continue;

                    if (isFinal && now > cooldownUntil) {
                        dispatchPendingCommand(candidate, false);
                        return;
                    } else {
                        pendingCommandText = candidate;
                        if (commandDebounceTimer) clearTimeout(commandDebounceTimer);
                        commandDebounceTimer = setTimeout(() => {
                            if (pendingCommandText) {
                                dispatchPendingCommand(pendingCommandText, false);
                            }
                        }, 1100);
                    }
                }
            }
        };

        rec.onerror = (event) => {
            if (event.error === 'no-speech') return;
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
            if (shouldBeRunning && hasSpeechConsent()) {
                setTimeout(() => {
                    if (shouldBeRunning && !isRunning) {
                        try { rec.start(); } catch {}
                    }
                }, 120);
            }
        };

        return rec;
    }

    function start() {
        if (!checkSupport()) {
            emit('statusChange', 'unsupported');
            return false;
        }
        if (!hasSpeechConsent()) {
            emit('statusChange', 'consent-required');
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
            } catch {
                return false;
            }
        }
        return true;
    }

    function stop() {
        shouldBeRunning = false;
        if (commandDebounceTimer) {
            clearTimeout(commandDebounceTimer);
            commandDebounceTimer = null;
        }
        if (recognition && isRunning) {
            try { recognition.stop(); } catch {}
        }
        isRunning = false;
        emit('statusChange', hasSpeechConsent() ? 'stopped' : 'consent-required');
    }

    function setLanguage(newLang) {
        currentLanguage = newLang;
        if (recognition) {
            const wasRunning = shouldBeRunning;
            stop();
            recognition = null;
            if (wasRunning) start();
        }
    }

    function simulateWakeWord() {
        const now = Date.now();
        cooldownUntil = now + COOLDOWN_MS;
        emit('wakeWord', { phrase: 'hay commander (simulado)', inlineCommand: '', timestamp: now });
    }

    function simulateFarewell() {
        const now = Date.now();
        cooldownUntil = now + 1500;
        emit('farewell', { phrase: 'adiós commander (simulado)', timestamp: now });
    }

    function simulateCommand(text) {
        emit('command', { text: String(text || '').trim(), fromIdle: false, timestamp: Date.now(), simulated: true });
    }

    return {
        on,
        start,
        stop,
        setLanguage,
        getLanguage: () => currentLanguage,
        hasSpeechConsent,
        setSpeechConsent,
        simulateWakeWord,
        simulateFarewell,
        simulateCommand,
        testDirectIdleCommand,
        isSupported: checkSupport,
        isRunning: () => isRunning
    };
})();

window.WakeWordDetector = WakeWordDetector;
