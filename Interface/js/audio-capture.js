/**
 * CIPHRA AUREL — AUDIO CAPTURE MODULE (NOISE-RESILIENT)
 * Acquires microphone audio via Web Audio API with hardware Voice Isolation constraints
 * and high-pass filtering (cuts rumble, fan noise, and desk vibrations).
 */

const AudioCapture = (() => {
    let audioContext = null;
    let mediaStream = null;
    let rawSourceNode = null;
    let filteredOutputNode = null;
    let isMuted = false;
    let status = 'uninitialized';

    const listeners = {
        statusChange: [],
        error: []
    };

    function on(event, callback) {
        if (listeners[event]) listeners[event].push(callback);
    }

    function notifyStatus(newStatus, detail = null) {
        status = newStatus;
        listeners.statusChange.forEach(cb => {
            try { cb(status, detail); } catch (e) { console.error('[AudioCapture] Listener error:', e); }
        });
    }

    async function init() {
        if (status === 'active' || status === 'requesting') {
            return { success: true, audioContext, sourceNode: filteredOutputNode };
        }

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            const err = new Error('Web Audio / getUserMedia not supported in this browser');
            notifyStatus('error', err.message);
            return { success: false, error: err };
        }

        notifyStatus('requesting');

        try {
            // Request Studio/Voice Processing constraints for maximum noise isolation on macOS
            mediaStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: { ideal: true },
                    noiseSuppression: { ideal: true },
                    autoGainControl: { ideal: true },
                    channelCount: 1,
                    sampleRate: { ideal: 48000 }
                }
            });

            const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
            audioContext = new AudioCtxClass();

            if (audioContext.state === 'suspended') {
                await audioContext.resume();
            }

            rawSourceNode = audioContext.createMediaStreamSource(mediaStream);

            // High-pass filter at 150 Hz to cut room HVAC rumble, AC hum, and desk thumps
            const highpass = audioContext.createBiquadFilter();
            highpass.type = 'highpass';
            highpass.frequency.value = 150;
            highpass.Q.value = 0.707;

            // Vocal presence boost filter around 1.8 kHz to highlight speech formants
            const vocalPresence = audioContext.createBiquadFilter();
            vocalPresence.type = 'peaking';
            vocalPresence.frequency.value = 1800;
            vocalPresence.gain.value = 3.5; // +3.5 dB boost for vocal clarity
            vocalPresence.Q.value = 1.0;

            rawSourceNode.connect(highpass);
            highpass.connect(vocalPresence);
            filteredOutputNode = vocalPresence;

            isMuted = false;
            notifyStatus('active');

            console.info('[AudioCapture] Mic connected with Voice Isolation & DSP filters active.');
            return { success: true, audioContext, sourceNode: filteredOutputNode };

        } catch (error) {
            console.warn('[AudioCapture] Mic access failed:', error);
            if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
                notifyStatus('denied', 'Permiso denegado por el navegador');
            } else {
                notifyStatus('error', error.message || 'Error de micrófono');
            }
            cleanup();
            return { success: false, error };
        }
    }

    function toggleMute() {
        if (!mediaStream) return false;
        isMuted = !isMuted;
        mediaStream.getAudioTracks().forEach(t => t.enabled = !isMuted);
        notifyStatus(isMuted ? 'muted' : 'active');
        return isMuted;
    }

    function cleanup() {
        if (mediaStream) {
            mediaStream.getTracks().forEach(t => t.stop());
            mediaStream = null;
        }
        if (audioContext) {
            audioContext.close().catch(() => {});
            audioContext = null;
        }
        rawSourceNode = null;
        filteredOutputNode = null;
        isMuted = false;
    }

    function stop() {
        cleanup();
        notifyStatus('uninitialized');
    }

    return {
        on,
        init,
        stop,
        toggleMute,
        getAudioContext: () => audioContext,
        getSourceNode: () => filteredOutputNode,
        getStatus: () => status,
        isMuted: () => isMuted,
        isActive: () => status === 'active' && !isMuted
    };
})();

window.AudioCapture = AudioCapture;
