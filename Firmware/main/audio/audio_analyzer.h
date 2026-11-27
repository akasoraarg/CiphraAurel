/**
 * AUREL Audio — FFT Spectrum Analyzer
 * Processes raw I2S samples into 25-band spectrum + per-row bounce values
 * using ESP-DSP FFT acceleration.
 */

#ifndef AUDIO_ANALYZER_H
#define AUDIO_ANALYZER_H

#include <stdint.h>
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

#define ANALYZER_ROWS  25
#define ANALYZER_BANDS (ANALYZER_ROWS * 2)  /* 25 left + 25 right = 50 */

/**
 * Initialize FFT tables and noise floor tracking buffers.
 */
void audio_analyzer_init(void);

/**
 * Process a block of raw 16-bit PCM samples into spectrum + bounce arrays.
 * @param samples     Pointer to int16_t sample buffer
 * @param count       Number of samples
 * @param spectrum    Output: 50 floats (0.0–1.0) [left 0..24, right 25..49]
 * @param bounce      Output: 50 floats, vertical displacement per row in px
 */
void audio_analyzer_process(const int16_t *samples, size_t count,
                            float *spectrum, float *bounce);

#ifdef __cplusplus
}
#endif

#endif /* AUDIO_ANALYZER_H */
