/**
 * CIPHRA AUREL — MAIN APPLICATION CONTROLLER
 * Bootstraps all services, UI renderer, dynamic WidgetManager,
 * Audio/WakeWord bridge, and AgentService.
 */

(() => {
    let isAudioStarted = false;

    async function startAudioSystem() {
        if (!isAudioStarted) {
            isAudioStarted = true;
            const captureResult = await AudioCapture.init();
            if (captureResult.success) {
                AudioAnalyzer.attach(captureResult.audioContext, captureResult.sourceNode);
            }
        }
        if (WakeWordDetector.hasSpeechConsent() && !WakeWordDetector.isRunning()) {
            WakeWordDetector.start();
        }
    }

    /* ---------- Voice → State → Agent Wiring ---------- */

    WakeWordDetector.on('wakeWord', (data) => {
        console.log('[Aurel] Wake-word:', data.phrase);
        StateManager.setState('listening', { trigger: 'wake-word', phrase: data.phrase });
        UIRenderer.triggerActivationAnimation();
        // Only play "Acá estoy" if there isn't an inline command executing right away
        if (!data.inlineCommand) {
            VoiceEngine.playRandomActivation();
        }
    });

    WakeWordDetector.on('command', async (data) => {
        if (!data?.text) return;
        console.log('[Aurel] Voice command:', data.text);
        StateManager.setState('processing', { command: data.text });
        UIRenderer.triggerActivationAnimation();
        if (AgentService.getStatus().llmConnected) {
            VoiceEngine.playRandomTaskStarted();
        }
        await AgentService.processCommand(data.text);
        StateManager.setState('listening', { trigger: 'post-command' });
    });

    WakeWordDetector.on('farewell', (data) => {
        console.log('[Aurel] Farewell:', data.phrase);
        StateManager.setState('idle', { trigger: 'farewell', phrase: data.phrase });
        VoiceEngine.playRandomFarewell();
    });

    WakeWordDetector.on('transcript', () => {
        if (StateManager.getState() === 'listening') {
            StateManager.resetSessionTimeout();
        }
    });

    StateManager.on('stateChanged', ({ to }) => {
        UIRenderer.setVisualState(to);
        if (to === 'listening') {
            startAudioSystem();
            UIRenderer.triggerActivationAnimation();
        }
    });

    StateManager.on('sessionTimeout', () => {
        VoiceEngine.playRandomFarewell();
    });

    /* ---------- Visualizer Loop ---------- */

    function animationLoop(timestamp) {
        const assistantState = StateManager.getState();
        const commanderSpeaking = VoiceEngine.isSpeaking();
        const isListening = assistantState === 'listening' || assistantState === 'processing' || assistantState === 'speaking' || commanderSpeaking;

        let spectrumValues = null;
        if (AudioCapture.isActive() && AudioAnalyzer.isAvailable()) {
            spectrumValues = AudioAnalyzer.getVisualizerSpectrum(25);
        }

        UIRenderer.renderVisualizerFrame(timestamp, isListening, spectrumValues);
        requestAnimationFrame(animationLoop);
    }

    /* ---------- Touch Initialization (ESP32-S3 Touch Simulation) ---------- */

    // Initialize local mic on first touch (without enabling external SpeechRecognition until user consents)
    document.addEventListener('click', () => {
        if (!isAudioStarted) startAudioSystem();
    }, { once: true });

    /* ---------- Boot ---------- */
    TimerService.init();
    AlarmService.init();
    PomodoroService.init();
    TaskService.init();
    WeatherService.init();
    CalendarService.init();
    AgentService.init();

    UIRenderer.init();
    WidgetManager.init();
    StateManager.setState('idle');
    StateManager.setView('clock');
    requestAnimationFrame(animationLoop);

    console.log('[Aurel] Commander Desktop Prototype ready.');
})();
