/**
 * CIPHRA AUREL — AUDIO CAPTURE MODULE (LOCAL WEB AUDIO)
 * Captures MacBook microphone audio strictly in local RAM for FFT visualization.
 * Never records, saves, or transmits audio externally.
 */

const AudioCapture = (() => {
    let audioContext = null;
    let mediaStream = null;
    let rawSourceNode = null;
    let filteredOutputNode = null;
    let isMuted = false;
    let status = 'uninitialized'; // 'uninitialized' | 'requesting' | 'active' | 'muted' | 'denied' | 'error'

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
        if (window.EventBus) {
            window.EventBus.emit('audio:statusChanged', { status, detail, muted: isMuted });
        }
    }

    async function init() {
        if (status === 'active' || status === 'requesting') {
            return { success: true, audioContext, sourceNode: filteredOutputNode };
        }

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            const err = new Error('Web Audio / getUserMedia no soportado en este navegador');
            notifyStatus('error', err.message);
            return { success: false, error: err };
        }

        notifyStatus('requesting');

        try {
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

            const highpass = audioContext.createBiquadFilter();
            highpass.type = 'highpass';
            highpass.frequency.value = 150;
            highpass.Q.value = 0.707;

            const vocalPresence = audioContext.createBiquadFilter();
            vocalPresence.type = 'peaking';
            vocalPresence.frequency.value = 1800;
            vocalPresence.gain.value = 3.5;
            vocalPresence.Q.value = 1.0;

            rawSourceNode.connect(highpass);
            highpass.connect(vocalPresence);
            filteredOutputNode = vocalPresence;

            isMuted = false;
            notifyStatus('active');

            console.info('[AudioCapture] Mic connected locally (no recording, no upload).');
            return { success: true, audioContext, sourceNode: filteredOutputNode };
        } catch (error) {
            console.warn('[AudioCapture] Mic access failed:', error);
            if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
                notifyStatus('denied', 'Permiso de micrófono denegado por el navegador');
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
        mediaStream.getAudioTracks().forEach(t => { t.enabled = !isMuted; });
        notifyStatus(isMuted ? 'muted' : 'active');
        return isMuted;
    }

    function setMuted(mute) {
        if (!mediaStream) return;
        isMuted = Boolean(mute);
        mediaStream.getAudioTracks().forEach(t => { t.enabled = !isMuted; });
        notifyStatus(isMuted ? 'muted' : 'active');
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
        setMuted,
        getAudioContext: () => audioContext,
        getSourceNode: () => filteredOutputNode,
        getStatus: () => status,
        isMuted: () => isMuted,
        isActive: () => status === 'active' && !isMuted
    };
})();

window.AudioCapture = AudioCapture;
