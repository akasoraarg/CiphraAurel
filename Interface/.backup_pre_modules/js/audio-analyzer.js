/**
 * CIPHRA AUREL — AUDIO ANALYZER MODULE (SPECTRAL NOISE GATE)
 * Employs per-band dynamic noise-floor tracking to isolate human speech
 * from ambient room noise, laptop fans, and typing clicks.
 */

const AudioAnalyzer = (() => {
    let analyserNode = null;
    let frequencyBuffer = null;
    let timeDomainBuffer = null;
    let isAttached = false;

    // Per-band adaptive noise gate (50 bins: 25 left + 25 right)
    const ROWS = 25;
    const bandNoiseFloors = new Float32Array(ROWS * 2).fill(0.06);
    const NOISE_RISE_RATE = 0.005; // Slow tracking of rising noise
    const NOISE_FALL_RATE = 0.04;  // Fast tracking when room gets quieter
    const SNR_MARGIN = 0.04;       // Signal must exceed noise floor by this margin
    const SPEECH_EXPANDER = 2.4;   // Dynamic expansion for vocal clarity

    function attach(audioContext, sourceNode) {
        if (!audioContext || !sourceNode) return false;

        analyserNode = audioContext.createAnalyser();
        analyserNode.fftSize = 256;
        analyserNode.smoothingTimeConstant = 0.70; // Fast response without jitter

        sourceNode.connect(analyserNode);

        frequencyBuffer = new Uint8Array(analyserNode.frequencyBinCount);
        timeDomainBuffer = new Uint8Array(analyserNode.frequencyBinCount);
        isAttached = true;

        console.info('[AudioAnalyzer] Connected with adaptive spectral noise suppression.');
        return true;
    }

    function detach() {
        if (analyserNode) {
            try { analyserNode.disconnect(); } catch (e) {}
        }
        analyserNode = null;
        frequencyBuffer = null;
        timeDomainBuffer = null;
        isAttached = false;
    }

    /**
     * Extracts 50 spectral bands with per-band noise-gate subtraction
     */
    function getVisualizerSpectrum(rowsCount = 25) {
        if (!isAttached || !analyserNode || !frequencyBuffer) {
            return null;
        }

        analyserNode.getByteFrequencyData(frequencyBuffer);
        const output = new Array(rowsCount * 2);

        for (let r = 0; r < rowsCount; r++) {
            // Map 25 rows across speech frequencies (200 Hz to ~3800 Hz)
            const leftBin = Math.min(frequencyBuffer.length - 1, 1 + Math.floor(r * 1.15));
            const rawLeft = frequencyBuffer[leftBin] / 255.0;

            const rightBin = Math.min(frequencyBuffer.length - 1, 1 + Math.floor((rowsCount - 1 - r) * 1.15));
            const rawRight = frequencyBuffer[rightBin] / 255.0;

            // Update adaptive noise floor for left
            const leftIdx = r;
            if (rawLeft < bandNoiseFloors[leftIdx]) {
                bandNoiseFloors[leftIdx] = bandNoiseFloors[leftIdx] * (1 - NOISE_FALL_RATE) + rawLeft * NOISE_FALL_RATE;
            } else {
                bandNoiseFloors[leftIdx] = bandNoiseFloors[leftIdx] * (1 - NOISE_RISE_RATE) + rawLeft * NOISE_RISE_RATE;
            }
            bandNoiseFloors[leftIdx] = Math.max(0.02, Math.min(0.40, bandNoiseFloors[leftIdx]));

            // Update adaptive noise floor for right
            const rightIdx = rowsCount + r;
            if (rawRight < bandNoiseFloors[rightIdx]) {
                bandNoiseFloors[rightIdx] = bandNoiseFloors[rightIdx] * (1 - NOISE_FALL_RATE) + rawRight * NOISE_FALL_RATE;
            } else {
                bandNoiseFloors[rightIdx] = bandNoiseFloors[rightIdx] * (1 - NOISE_RISE_RATE) + rawRight * NOISE_RISE_RATE;
            }
            bandNoiseFloors[rightIdx] = Math.max(0.02, Math.min(0.40, bandNoiseFloors[rightIdx]));

            // Subtract noise floor + threshold
            const netLeft = Math.max(0, rawLeft - (bandNoiseFloors[leftIdx] + SNR_MARGIN));
            const netRight = Math.max(0, rawRight - (bandNoiseFloors[rightIdx] + SNR_MARGIN));

            output[leftIdx] = Math.min(1.0, netLeft * SPEECH_EXPANDER);
            output[rightIdx] = Math.min(1.0, netRight * SPEECH_EXPANDER);
        }

        return output;
    }

    function getRmsLevel() {
        if (!isAttached || !analyserNode || !timeDomainBuffer) return 0;
        analyserNode.getByteTimeDomainData(timeDomainBuffer);
        let sum = 0;
        for (let i = 0; i < timeDomainBuffer.length; i++) {
            const norm = (timeDomainBuffer[i] - 128) / 128;
            sum += norm * norm;
        }
        return Math.sqrt(sum / timeDomainBuffer.length);
    }

    return {
        attach,
        detach,
        getVisualizerSpectrum,
        getRmsLevel,
        isAvailable: () => isAttached && analyserNode !== null
    };
})();

window.AudioAnalyzer = AudioAnalyzer;
