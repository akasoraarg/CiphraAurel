/**
 * CIPHRA AUREL — MAIN APPLICATION CONTROLLER
 * Bootstraps the desktop prototype, wires modular engines,
 * binds keyboard shortcuts, phrase randomizer, and dot activation animation.
 * No HUD bar — clean 800×480 stage only.
 */

(() => {
    let isAudioStarted = false;

    async function startAudioSystem() {
        if (isAudioStarted) return;
        isAudioStarted = true;

        console.info('[Aurel] Starting Audio and Speech systems…');

        // 1. Initialize Web Audio API capture (microphone)
        const captureResult = await AudioCapture.init();
        if (captureResult.success) {
            AudioAnalyzer.attach(captureResult.audioContext, captureResult.sourceNode);
        }

        // 2. Start continuous Wake-Word recognition
        WakeWordDetector.start();
    }

    /* ---------- Wake Word & Farewell Wiring ---------- */

    WakeWordDetector.on('wakeWord', (data) => {
        console.log('[Aurel] Wake-word activated:', data.phrase);

        // 1. State → listening
        StateManager.setState('listening', { trigger: 'wake-word', phrase: data.phrase });

        // 2. Dot wave animation
        UIRenderer.triggerActivationAnimation();

        // 3. Play randomized activation phrase
        VoiceEngine.playRandomActivation();
    });

    WakeWordDetector.on('farewell', (data) => {
        console.log('[Aurel] Farewell detected:', data.phrase);

        // 1. State → idle
        StateManager.setState('idle', { trigger: 'farewell', phrase: data.phrase });

        // 2. Play randomized farewell phrase
        VoiceEngine.playRandomFarewell();
    });

    // Reset session timeout on any recognized speech
    WakeWordDetector.on('transcript', (_text, _isFinal) => {
        if (StateManager.getState() === 'listening') {
            StateManager.resetSessionTimeout();
        }
    });

    // State transitions → update visual appearance
    StateManager.on('stateChanged', ({ from, to }) => {
        const isListening = (to === 'listening');
        UIRenderer.setVisualState(isListening);

        if (isListening) {
            startAudioSystem();
            UIRenderer.triggerActivationAnimation();
        }
    });

    // Session timeout → play farewell
    StateManager.on('sessionTimeout', () => {
        VoiceEngine.playRandomFarewell();
    });

    /* ---------- Visualizer Animation Loop ---------- */

    function animationLoop(timestamp) {
        const isListening = (StateManager.getState() === 'listening');

        let spectrumValues = null;
        if (AudioCapture.isActive() && AudioAnalyzer.isAvailable()) {
            spectrumValues = AudioAnalyzer.getVisualizerSpectrum(25);
        }

        UIRenderer.renderVisualizerFrame(timestamp, isListening, spectrumValues);
        requestAnimationFrame(animationLoop);
    }

    /* ---------- Keyboard Shortcuts ---------- */

    window.addEventListener('keydown', (e) => {
        if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

        switch (e.code) {
            case 'Space': // Toggle listening/idle
                e.preventDefault();
                startAudioSystem();
                if (StateManager.getState() === 'listening') {
                    StateManager.setState('idle');
                    VoiceEngine.playRandomFarewell();
                } else {
                    StateManager.setState('listening');
                    VoiceEngine.playRandomActivation();
                    UIRenderer.triggerActivationAnimation();
                }
                break;

            case 'KeyW': // Simulate wake word
                e.preventDefault();
                startAudioSystem();
                WakeWordDetector.simulateWakeWord();
                break;

            case 'KeyG': // Simulate goodbye
                e.preventDefault();
                WakeWordDetector.simulateFarewell();
                break;

            case 'KeyM': // Toggle microphone mute
                e.preventDefault();
                startAudioSystem();
                AudioCapture.toggleMute();
                break;

            case 'KeyL': // Force listening
                e.preventDefault();
                startAudioSystem();
                StateManager.setState('listening');
                VoiceEngine.playRandomActivation();
                UIRenderer.triggerActivationAnimation();
                break;

            case 'KeyI': // Force idle
                e.preventDefault();
                StateManager.setState('idle');
                VoiceEngine.playRandomFarewell();
                break;
        }
    });

    // Auto-start audio on first click anywhere
    document.addEventListener('click', () => {
        if (!isAudioStarted) startAudioSystem();
    }, { once: true });

    /* ---------- Boot ---------- */
    UIRenderer.init();
    StateManager.setState('idle');
    requestAnimationFrame(animationLoop);

    console.log('[Aurel] Ready. Click or press [SPACE] to start. Say "Hay Commander" to activate.');
})();
