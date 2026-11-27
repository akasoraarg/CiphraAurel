/**
 * AUREL Audio — Microphone Capture via I2S (ESP32-S3)
 * Captures 16-bit mono PCM audio from an I2S MEMS microphone
 * (e.g., INMP441, SPH0645, MSM261S4030H0).
 */

#ifndef AUDIO_CAPTURE_H
#define AUDIO_CAPTURE_H

#include <stdint.h>
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Configure and start I2S peripheral for microphone capture.
 * Uses I2S_NUM_0 with the following default pins (configurable via menuconfig):
 *   BCK  = GPIO 42
 *   WS   = GPIO 41
 *   DIN  = GPIO 2
 */
void audio_capture_init(void);

/**
 * Read a block of audio samples (blocking, waits for DMA buffer fill).
 * @param out_samples  Pointer set to internal buffer of int16_t samples
 * @param out_count    Number of samples read
 */
void audio_capture_read(int16_t **out_samples, size_t *out_count);

/**
 * Stop and deinit the I2S peripheral.
 */
void audio_capture_deinit(void);

#ifdef __cplusplus
}
#endif

#endif /* AUDIO_CAPTURE_H */
