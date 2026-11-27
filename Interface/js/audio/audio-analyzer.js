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

    const ROWS = 25;
    const bandNoiseFloors = new Float32Array(ROWS * 2).fill(0.06);
    const NOISE_RISE_RATE = 0.005;
    const NOISE_FALL_RATE = 0.04;
    const SNR_MARGIN = 0.04;
    const SPEECH_EXPANDER = 2.4;

    function attach(audioContext, sourceNode) {
        if (!audioContext || !sourceNode) return false;

        analyserNode = audioContext.createAnalyser();
        analyserNode.fftSize = 256;
        analyserNode.smoothingTimeConstant = 0.70;

        sourceNode.connect(analyserNode);

        frequencyBuffer = new Uint8Array(analyserNode.frequencyBinCount);
        timeDomainBuffer = new Uint8Array(analyserNode.frequencyBinCount);
        isAttached = true;
        return true;
    }

    function detach() {
        if (analyserNode) {
            try { analyserNode.disconnect(); } catch {}
        }
        analyserNode = null;
        frequencyBuffer = null;
        timeDomainBuffer = null;
        isAttached = false;
    }

    function getVisualizerSpectrum(rowsCount = 25) {
        if (!isAttached || !analyserNode || !frequencyBuffer) return null;

        analyserNode.getByteFrequencyData(frequencyBuffer);
        const output = new Array(rowsCount * 2);

        for (let r = 0; r < rowsCount; r++) {
            const leftBin = Math.min(frequencyBuffer.length - 1, 1 + Math.floor(r * 1.15));
            const rawLeft = frequencyBuffer[leftBin] / 255.0;

            const rightBin = Math.min(frequencyBuffer.length - 1, 1 + Math.floor((rowsCount - 1 - r) * 1.15));
            const rawRight = frequencyBuffer[rightBin] / 255.0;

            const leftIdx = r;
            bandNoiseFloors[leftIdx] = rawLeft < bandNoiseFloors[leftIdx]
                ? bandNoiseFloors[leftIdx] * (1 - NOISE_FALL_RATE) + rawLeft * NOISE_FALL_RATE
                : bandNoiseFloors[leftIdx] * (1 - NOISE_RISE_RATE) + rawLeft * NOISE_RISE_RATE;
            bandNoiseFloors[leftIdx] = Math.max(0.02, Math.min(0.40, bandNoiseFloors[leftIdx]));

            const rightIdx = rowsCount + r;
            bandNoiseFloors[rightIdx] = rawRight < bandNoiseFloors[rightIdx]
                ? bandNoiseFloors[rightIdx] * (1 - NOISE_FALL_RATE) + rawRight * NOISE_FALL_RATE
                : bandNoiseFloors[rightIdx] * (1 - NOISE_RISE_RATE) + rawRight * NOISE_RISE_RATE;
            bandNoiseFloors[rightIdx] = Math.max(0.02, Math.min(0.40, bandNoiseFloors[rightIdx]));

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
