/**
 * AUREL Audio — FFT Spectrum Analyzer Implementation
 *
 * Uses 256-point real FFT to extract speech frequencies (150 Hz – 4 kHz).
 * Per-band adaptive noise floor subtraction matches the web prototype's
 * spectral noise gate algorithm.
 *
 * NOTE: For production, use esp-dsp's dsps_fft2r_fc32() for hardware-
 * accelerated FFT on ESP32-S3. This reference uses a simplified DFT.
 */

#include "audio_analyzer.h"
#include "ui/ui_visualizer.h"
#include <math.h>
#include <string.h>
#include "esp_log.h"

static const char *TAG = "ANALYZER";

#define FFT_SIZE        256
#define MAX_BOUNCE_PX   VIZ_MAX_BOUNCE  /* 6 px, matches web prototype */

/* Per-band adaptive noise floors */
static float noise_floor[ANALYZER_BANDS];
static const float NOISE_RISE_RATE = 0.005f;
static const float NOISE_FALL_RATE = 0.04f;
static const float SNR_MARGIN = 0.04f;
static const float SPEECH_EXPAND = 2.4f;

/* FFT magnitude buffer */
static float fft_mag[FFT_SIZE / 2];

/* Simple timer for bounce phase */
static uint32_t frame_counter = 0;

void audio_analyzer_init(void)
{
    for (int i = 0; i < ANALYZER_BANDS; i++) {
        noise_floor[i] = 0.06f;
    }
    frame_counter = 0;
    ESP_LOGI(TAG, "Analyzer initialized (256-pt FFT, %d bands)", ANALYZER_BANDS);
}

/**
 * Simplified magnitude spectrum extraction.
 * Production code should use esp-dsp for SIMD-accelerated FFT.
 */
static void compute_magnitudes(const int16_t *samples, size_t count)
{
    /* Zero-pad or truncate to FFT_SIZE */
    float real[FFT_SIZE], imag[FFT_SIZE];
    memset(real, 0, sizeof(real));
    memset(imag, 0, sizeof(imag));

    size_t n = (count > FFT_SIZE) ? FFT_SIZE : count;
    for (size_t i = 0; i < n; i++) {
        real[i] = (float)samples[i] / 32768.0f;
    }

    /* Apply Hanning window */
    for (int i = 0; i < FFT_SIZE; i++) {
        float w = 0.5f * (1.0f - cosf(2.0f * M_PI * i / (FFT_SIZE - 1)));
        real[i] *= w;
    }

    /* Naive DFT for reference — replace with dsps_fft2r_fc32 in production */
    for (int k = 0; k < FFT_SIZE / 2; k++) {
        float re = 0, im = 0;
        for (int n2 = 0; n2 < FFT_SIZE; n2++) {
            float angle = -2.0f * M_PI * k * n2 / FFT_SIZE;
            re += real[n2] * cosf(angle);
            im += real[n2] * sinf(angle);
        }
        fft_mag[k] = sqrtf(re * re + im * im) / (FFT_SIZE / 2);
    }
}

void audio_analyzer_process(const int16_t *samples, size_t count,
                            float *spectrum, float *bounce)
{
    frame_counter++;

    compute_magnitudes(samples, count);

    for (int r = 0; r < ANALYZER_ROWS; r++) {
        /* Map rows to speech-relevant FFT bins */
        int left_bin  = 1 + (int)(r * 1.15f);
        int right_bin = 1 + (int)((ANALYZER_ROWS - 1 - r) * 1.15f);

        if (left_bin >= FFT_SIZE / 2) left_bin = FFT_SIZE / 2 - 1;
        if (right_bin >= FFT_SIZE / 2) right_bin = FFT_SIZE / 2 - 1;

        float raw_l = fft_mag[left_bin];
        float raw_r = fft_mag[right_bin];

        int li = r;
        int ri = ANALYZER_ROWS + r;

        /* Adaptive per-band noise floor tracking */
        if (raw_l < noise_floor[li])
            noise_floor[li] = noise_floor[li] * (1 - NOISE_FALL_RATE) + raw_l * NOISE_FALL_RATE;
        else
            noise_floor[li] = noise_floor[li] * (1 - NOISE_RISE_RATE) + raw_l * NOISE_RISE_RATE;

        if (raw_r < noise_floor[ri])
            noise_floor[ri] = noise_floor[ri] * (1 - NOISE_FALL_RATE) + raw_r * NOISE_FALL_RATE;
        else
            noise_floor[ri] = noise_floor[ri] * (1 - NOISE_RISE_RATE) + raw_r * NOISE_RISE_RATE;

        /* Noise-gated, expanded spectrum values */
        float net_l = fmaxf(0, raw_l - (noise_floor[li] + SNR_MARGIN));
        float net_r = fmaxf(0, raw_r - (noise_floor[ri] + SNR_MARGIN));

        spectrum[li] = fminf(1.0f, net_l * SPEECH_EXPAND);
        spectrum[ri] = fminf(1.0f, net_r * SPEECH_EXPAND);

        /* Vertical bounce with organic sinusoidal variation */
        float phase = (float)frame_counter * 0.008f;
        bounce[li] = spectrum[li] * MAX_BOUNCE_PX *
                     (sinf(phase + r * 0.3f) * 0.3f + 0.7f);
        bounce[ri] = spectrum[ri] * MAX_BOUNCE_PX *
                     (sinf(phase + r * 0.4f + 1.5f) * 0.3f + 0.7f);
    }
}
