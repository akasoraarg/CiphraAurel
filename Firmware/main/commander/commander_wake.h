/**
 * AUREL Commander — Wake Word Detection (ESP-SR / WakeNet)
 * Uses Espressif's on-chip neural wake-word engine for 100% offline
 * detection of "Hey Commander" on the ESP32-S3 Xtensa LX7 cores.
 */

#ifndef COMMANDER_WAKE_H
#define COMMANDER_WAKE_H

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
    COMMANDER_EVENT_NONE = 0,
    COMMANDER_EVENT_WAKE,       /* "Hey Commander" detected */
    COMMANDER_EVENT_FAREWELL,   /* "Goodbye Commander" detected */
} commander_event_t;

/**
 * Initialize ESP-SR WakeNet model.
 * Loads the neural network weights into PSRAM and configures the audio frontend.
 *
 * NOTE: Custom wake words require training a WakeNet model with Espressif's
 * tools or using the multinet command recognition for phrase detection.
 */
void commander_wake_init(void);

/**
 * Run one detection cycle. Blocks until a chunk of audio is processed.
 * Returns COMMANDER_EVENT_WAKE if the wake word is detected,
 * COMMANDER_EVENT_FAREWELL if a farewell phrase is detected,
 * or COMMANDER_EVENT_NONE otherwise.
 */
commander_event_t commander_wake_detect(void);

/**
 * Stop and free the wake-word engine resources.
 */
void commander_wake_deinit(void);

#ifdef __cplusplus
}
#endif

#endif /* COMMANDER_WAKE_H */
