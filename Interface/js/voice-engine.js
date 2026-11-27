/**
 * CIPHRA AUREL — VOICE ENGINE MODULE
 * Manages randomized pre-recorded voice responses from Commander:
 * - 9 Activation phrases ("Acá estoy", "Te escucho", "Decime", etc.)
 * - 10 Farewell phrases ("Hasta luego", "Que tengas un buen día", etc.)
 * Avoids consecutive repetitions and connects audio playback to visualizer.
 */

const VoiceEngine = (() => {
    const activationPhrases = [
        { id: "ACT_001", text: "Acá estoy", audio: "assets/audio/activation/audio01.mp3" },
        { id: "ACT_002", text: "Te escucho", audio: "assets/audio/activation/audio02.mp3" },
        { id: "ACT_003", text: "Decime", audio: "assets/audio/activation/audio03.mp3" },
        { id: "ACT_004", text: "A tu disposición", audio: "assets/audio/activation/audio04.mp3" },
        { id: "ACT_005", text: "Sí, ¿qué necesitás?", audio: "assets/audio/activation/audio05.mp3" },
        { id: "ACT_006", text: "Adelante", audio: "assets/audio/activation/audio06.mp3" },
        { id: "ACT_007", text: "Estoy escuchando", audio: "assets/audio/activation/audio07.mp3" },
        { id: "ACT_008", text: "Te escucho, adelante", audio: "assets/audio/activation/audio08.mp3" },
        { id: "ACT_009", text: "Presente", audio: "assets/audio/activation/audio09.mp3" }
    ];

    const farewellPhrases = [
        { id: "FWL_001", text: "Hasta luego", audio: "assets/audio/farewell/audio01.mp3" },
        { id: "FWL_002", text: "Que tengas un buen día", audio: "assets/audio/farewell/audio02.mp3" },
        { id: "FWL_003", text: "Hasta la próxima", audio: "assets/audio/farewell/audio03.mp3" },
        { id: "FWL_004", text: "Que descanses", audio: "assets/audio/farewell/audio04.mp3" },
        { id: "FWL_005", text: "Nos vemos", audio: "assets/audio/farewell/audio05.mp3" },
        { id: "FWL_006", text: "A tu disposición", audio: "assets/audio/farewell/audio06.mp3" },
        { id: "FWL_007", text: "Fue todo por ahora", audio: "assets/audio/farewell/audio07.mp3" },
        { id: "FWL_008", text: "Que te vaya bien", audio: "assets/audio/farewell/audio08.mp3" },
        { id: "FWL_009", text: "Hasta entonces", audio: "assets/audio/farewell/audio09.mp3" },
        { id: "FWL_010", text: "Nos hablamos", audio: "assets/audio/farewell/audio20.mp3" }
    ];

    let lastActivationIdx = -1;
    let lastFarewellIdx = -1;
    let currentAudio = null;
    let isSpeaking = false;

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
                try { cb(...args); } catch (e) { console.error(`[VoiceEngine] ${event} error:`, e); }
            });
        }
    }

    function getRandomItem(list, lastIdx) {
        if (list.length <= 1) return { item: list[0], index: 0 };
        let newIdx;
        do {
            newIdx = Math.floor(Math.random() * list.length);
        } while (newIdx === lastIdx);
        return { item: list[newIdx], index: newIdx };
    }

    function playPhrase(phrase) {
        if (currentAudio) {
            currentAudio.pause();
            currentAudio = null;
        }

        const audio = new Audio(phrase.audio);
        audio.volume = 0.85;
        currentAudio = audio;
        isSpeaking = true;

        console.info(`[VoiceEngine] Commander speaking: "${phrase.text}" (${phrase.audio})`);
        emit('phraseStart', phrase);

        audio.onended = () => {
            isSpeaking = false;
            currentAudio = null;
            emit('phraseEnd', phrase);
        };

        audio.onerror = (e) => {
            console.warn('[VoiceEngine] Audio playback error:', e);
            isSpeaking = false;
            currentAudio = null;
            emit('phraseEnd', phrase);
        };

        const playPromise = audio.play();
        if (playPromise !== undefined) {
            playPromise.catch(err => {
                console.warn('[VoiceEngine] Audio play blocked or failed:', err);
                isSpeaking = false;
                emit('phraseEnd', phrase);
            });
        }

        return phrase;
    }

    function playRandomActivation() {
        const { item, index } = getRandomItem(activationPhrases, lastActivationIdx);
        lastActivationIdx = index;
        return playPhrase(item);
    }

    function playRandomFarewell() {
        const { item, index } = getRandomItem(farewellPhrases, lastFarewellIdx);
        lastFarewellIdx = index;
        return playPhrase(item);
    }

    return {
        on,
        playRandomActivation,
        playRandomFarewell,
        isSpeaking: () => isSpeaking,
        getActivationPhrases: () => [...activationPhrases],
        getFarewellPhrases: () => [...farewellPhrases]
    };
})();

window.VoiceEngine = VoiceEngine;
