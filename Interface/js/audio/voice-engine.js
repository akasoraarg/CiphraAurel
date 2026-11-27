/**
 * CIPHRA AUREL — VOICE ENGINE & ALERT AUDIO MODULE
 * Plays randomized pre-recorded Commander phrases across all 6 library categories
 * (activation, confirmations, task_started, task_completed, errors, farewell)
 * without consecutive repetitions, plus synthesized Web Audio API alert chimes
 * for timers, alarms, and Pomodoro phase transitions.
 */

const VoiceEngine = (() => {
    const PHRASES = {
        activation: [
            { id: 'ACT_001', text: 'Acá estoy', audio: 'assets/audio/activation/audio01.mp3' },
            { id: 'ACT_002', text: 'Te escucho', audio: 'assets/audio/activation/audio02.mp3' },
            { id: 'ACT_003', text: 'Decime', audio: 'assets/audio/activation/audio03.mp3' },
            { id: 'ACT_004', text: 'A tu disposición', audio: 'assets/audio/activation/audio04.mp3' },
            { id: 'ACT_005', text: 'Sí, ¿qué necesitás?', audio: 'assets/audio/activation/audio05.mp3' },
            { id: 'ACT_006', text: 'Adelante', audio: 'assets/audio/activation/audio06.mp3' },
            { id: 'ACT_007', text: 'Estoy escuchando', audio: 'assets/audio/activation/audio07.mp3' },
            { id: 'ACT_008', text: 'Te escucho, adelante', audio: 'assets/audio/activation/audio08.mp3' },
            { id: 'ACT_009', text: 'Presente', audio: 'assets/audio/activation/audio09.mp3' }
        ],
        confirmations: [
            { id: 'CON_001', text: 'Entendido', audio: 'assets/audio/confirmations/audio01.mp3' },
            { id: 'CON_002', text: 'Perfectamente', audio: 'assets/audio/confirmations/audio02.mp3' },
            { id: 'CON_003', text: 'De acuerdo', audio: 'assets/audio/confirmations/audio03.mp3' },
            { id: 'CON_004', text: 'Así lo haré', audio: 'assets/audio/confirmations/audio04.mp3' },
            { id: 'CON_005', text: 'Comprendido', audio: 'assets/audio/confirmations/audio05.mp3' },
            { id: 'CON_006', text: 'Queda anotado', audio: 'assets/audio/confirmations/audio06.mp3' },
            { id: 'CON_007', text: 'Lo tengo', audio: 'assets/audio/confirmations/audio07.mp3' },
            { id: 'CON_008', text: 'Bien, me encargo', audio: 'assets/audio/confirmations/audio08.mp3' },
            { id: 'CON_009', text: 'Recibido', audio: 'assets/audio/confirmations/audio09.mp3' },
            { id: 'CON_010', text: 'Procedo', audio: 'assets/audio/confirmations/audio10.mp3' },
            { id: 'CON_011', text: 'Por supuesto', audio: 'assets/audio/confirmations/audio11.mp3' },
            { id: 'CON_012', text: 'Sin problema', audio: 'assets/audio/confirmations/audio12.mp3' },
            { id: 'CON_013', text: 'Como prefieras', audio: 'assets/audio/confirmations/audio13.mp3' },
            { id: 'CON_014', text: 'Aprobado', audio: 'assets/audio/confirmations/audio14.mp3' },
            { id: 'CON_015', text: 'Confirmado', audio: 'assets/audio/confirmations/audio15.mp3' }
        ],
        task_started: [
            { id: 'TSK_001', text: 'Me pongo con eso', audio: 'assets/audio/task_started/audio01.mp3' },
            { id: 'TSK_002', text: 'Ya me ocupo', audio: 'assets/audio/task_started/audio02.mp3' },
            { id: 'TSK_003', text: 'Comenzando ahora', audio: 'assets/audio/task_started/audio03.mp3' },
            { id: 'TSK_005', text: 'Voy a encargarme', audio: 'assets/audio/task_started/audio05.mp3' },
            { id: 'TSK_006', text: 'Enseguida', audio: 'assets/audio/task_started/audio06.mp3' },
            { id: 'TSK_009', text: 'Manos a la obra', audio: 'assets/audio/task_started/audio09.mp3' },
            { id: 'TSK_010', text: 'Comienzo ahora', audio: 'assets/audio/task_started/audio10.mp3' }
        ],
        task_completed: [
            { id: 'TCD_001', text: 'Listo', audio: 'assets/audio/task_completed/audio01.mp3' },
            { id: 'TCD_002', text: 'Terminado', audio: 'assets/audio/task_completed/audio02.mp3' },
            { id: 'TCD_003', text: 'Ya está', audio: 'assets/audio/task_completed/audio03.mp3' },
            { id: 'TCD_004', text: 'Hecho', audio: 'assets/audio/task_completed/audio04.mp3' },
            { id: 'TCD_005', text: 'Trabajo completado', audio: 'assets/audio/task_completed/audio05.mp3' }
        ],
        errors: [
            { id: 'ERR_001', text: 'Tuve un inconveniente', audio: 'assets/audio/errors/audio01.mp3' },
            { id: 'ERR_002', text: 'No pude completar esa operación', audio: 'assets/audio/errors/audio02.mp3' },
            { id: 'ERR_003', text: 'Encontré un problema', audio: 'assets/audio/errors/audio03.mp3' },
            { id: 'ERR_004', text: 'Algo salió mal', audio: 'assets/audio/errors/audio04.mp3' },
            { id: 'ERR_005', text: 'Necesito revisar algo', audio: 'assets/audio/errors/audio05.mp3' }
        ],
        farewell: [
            { id: 'FWL_001', text: 'Hasta luego', audio: 'assets/audio/farewell/audio01.mp3' },
            { id: 'FWL_002', text: 'Que tengas un buen día', audio: 'assets/audio/farewell/audio02.mp3' },
            { id: 'FWL_003', text: 'Hasta la próxima', audio: 'assets/audio/farewell/audio03.mp3' },
            { id: 'FWL_004', text: 'Que descanses', audio: 'assets/audio/farewell/audio04.mp3' },
            { id: 'FWL_005', text: 'Nos vemos', audio: 'assets/audio/farewell/audio05.mp3' },
            { id: 'FWL_006', text: 'A tu disposición', audio: 'assets/audio/farewell/audio06.mp3' },
            { id: 'FWL_007', text: 'Fue todo por ahora', audio: 'assets/audio/farewell/audio07.mp3' },
            { id: 'FWL_008', text: 'Que te vaya bien', audio: 'assets/audio/farewell/audio08.mp3' },
            { id: 'FWL_009', text: 'Hasta entonces', audio: 'assets/audio/farewell/audio09.mp3' },
            { id: 'FWL_010', text: 'Nos hablamos', audio: 'assets/audio/farewell/audio20.mp3' }
        ]
    };

    const lastIdx = {};
    let currentAudio = null;
    let queuedCategory = null;
    let isSpeaking = false;
    let toneCtx = null;
    let alarmLoopTimer = null;

    const listeners = {
        phraseStart: [],
        phraseEnd: []
    };

    function on(event, callback) {
        if (listeners[event]) listeners[event].push(callback);
    }

    function emit(event, ...args) {
        if (listeners[event]) {
            listeners[event].forEach(cb => {
                try { cb(...args); } catch (e) { console.error(`[VoiceEngine] ${event}:`, e); }
            });
        }
    }

    function playCategory(category, opts = {}) {
        const list = PHRASES[category];
        if (!list || list.length === 0) return null;

        if (opts.queue && isSpeaking) {
            queuedCategory = category;
            return null;
        }

        let idx;
        const prev = lastIdx[category] ?? -1;
        do {
            idx = Math.floor(Math.random() * list.length);
        } while (idx === prev && list.length > 1);
        lastIdx[category] = idx;

        const phrase = list[idx];

        if (typeof Audio !== 'undefined') {
            if (currentAudio) {
                currentAudio.pause();
                currentAudio = null;
            }
            queuedCategory = null;
            const audio = new Audio(phrase.audio);
            audio.volume = 0.85;
            currentAudio = audio;
            isSpeaking = true;

            emit('phraseStart', { ...phrase, category });

            const finish = () => {
                isSpeaking = false;
                currentAudio = null;
                emit('phraseEnd', { ...phrase, category });
                if (queuedCategory) {
                    const nextCat = queuedCategory;
                    queuedCategory = null;
                    playCategory(nextCat);
                }
            };

            audio.onended = finish;
            audio.onerror = finish;
            audio.play().catch(finish);
        }

        return phrase;
    }

    function getToneContext() {
        if (typeof window === 'undefined') return null;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        if (!toneCtx || toneCtx.state === 'closed') {
            toneCtx = new Ctx();
        }
        if (toneCtx.state === 'suspended') {
            toneCtx.resume().catch(() => {});
        }
        return toneCtx;
    }

    function beep(freq, startOffset, duration, gainVal = 0.14, type = 'sine') {
        const ctx = getToneContext();
        if (!ctx) return;
        const now = ctx.currentTime + startOffset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.03);
    }

    function playAlert(kind = 'timer') {
        if (kind === 'alarm') {
            beep(880, 0.0, 0.18, 0.18, 'triangle');
            beep(1174.66, 0.22, 0.22, 0.18, 'triangle');
            beep(880, 0.48, 0.18, 0.18, 'triangle');
            return;
        }
        if (kind === 'pomodoro') {
            beep(587.33, 0.0, 0.22, 0.14, 'sine');
            beep(880, 0.18, 0.35, 0.14, 'sine');
            return;
        }
        if (kind === 'complete') {
            beep(659.25, 0.0, 0.14, 0.11, 'sine');
            beep(987.77, 0.12, 0.24, 0.11, 'sine');
            return;
        }
        // timer
        beep(784, 0.0, 0.2, 0.16, 'sine');
        beep(1046.5, 0.22, 0.28, 0.16, 'sine');
        beep(1318.5, 0.48, 0.38, 0.15, 'sine');
    }

    function startAlarmLoop() {
        stopAlarmLoop();
        playAlert('alarm');
        alarmLoopTimer = setInterval(() => playAlert('alarm'), 2200);
    }

    function stopAlarmLoop() {
        if (alarmLoopTimer) {
            clearInterval(alarmLoopTimer);
            alarmLoopTimer = null;
        }
    }

    return {
        on,
        playCategory,
        playRandomActivation: () => playCategory('activation'),
        playRandomFarewell: () => playCategory('farewell'),
        playRandomConfirmation: () => playCategory('confirmations'),
        playRandomTaskStarted: () => playCategory('task_started'),
        playRandomTaskCompleted: () => playCategory('task_completed'),
        playRandomError: () => playCategory('errors'),
        playAlert,
        startAlarmLoop,
        stopAlarmLoop,
        isSpeaking: () => isSpeaking,
        PHRASES
    };
})();

window.VoiceEngine = VoiceEngine;
