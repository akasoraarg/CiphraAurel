/**
 * AUREL Commander — Session Lifecycle Implementation
 *
 * Manages activation/farewell audio cue playback (via I2S DAC or PWM)
 * and session timeout. Maps 1:1 to web prototype's StateManager.
 */

#include "commander_session.h"
#include "esp_log.h"
#include "esp_timer.h"
#include <stdlib.h>

static const char *TAG = "CMD_SESSION";

#define SESSION_TIMEOUT_MS  18000  /* 18 seconds of silence returns to idle */

static int session_active = 0;
static esp_timer_handle_t timeout_timer = NULL;

/* Pre-recorded activation/farewell phrases stored in SPIFFS/LittleFS */
static const char *ACTIVATION_FILES[] = {
    "/spiffs/activation/audio01.mp3",
    "/spiffs/activation/audio02.mp3",
    "/spiffs/activation/audio03.mp3",
    "/spiffs/activation/audio04.mp3",
    "/spiffs/activation/audio05.mp3",
    "/spiffs/activation/audio06.mp3",
    "/spiffs/activation/audio07.mp3",
    "/spiffs/activation/audio08.mp3",
    "/spiffs/activation/audio09.mp3",
};
#define NUM_ACTIVATION  9

static const char *FAREWELL_FILES[] = {
    "/spiffs/farewell/audio01.mp3",
    "/spiffs/farewell/audio02.mp3",
    "/spiffs/farewell/audio03.mp3",
    "/spiffs/farewell/audio04.mp3",
    "/spiffs/farewell/audio05.mp3",
    "/spiffs/farewell/audio06.mp3",
    "/spiffs/farewell/audio07.mp3",
    "/spiffs/farewell/audio08.mp3",
    "/spiffs/farewell/audio09.mp3",
    "/spiffs/farewell/audio20.mp3",
};
#define NUM_FAREWELL    10

static int last_act_idx = -1;
static int last_fwl_idx = -1;

static int pick_random(int count, int *last_idx)
{
    int idx;
    do {
        idx = rand() % count;
    } while (idx == *last_idx && count > 1);
    *last_idx = idx;
    return idx;
}

static void session_timeout_cb(void *arg)
{
    (void)arg;
    ESP_LOGI(TAG, "Session timeout — returning to IDLE");
    commander_session_end();
}

void commander_session_start(void)
{
    if (session_active) return;
    session_active = 1;

    /* Pick and play a random activation audio cue */
    int idx = pick_random(NUM_ACTIVATION, &last_act_idx);
    ESP_LOGI(TAG, "Session started — playing activation cue: %s", ACTIVATION_FILES[idx]);

    /* TODO: Play MP3 via I2S DAC output or external codec
     * audio_player_play(ACTIVATION_FILES[idx]);
     */

    /* Start session timeout timer */
    if (!timeout_timer) {
        const esp_timer_create_args_t args = {
            .callback = session_timeout_cb,
            .name = "session_timeout"
        };
        esp_timer_create(&args, &timeout_timer);
    }
    esp_timer_start_once(timeout_timer, SESSION_TIMEOUT_MS * 1000);
}

void commander_session_end(void)
{
    if (!session_active) return;
    session_active = 0;

    /* Cancel timeout timer */
    if (timeout_timer) {
        esp_timer_stop(timeout_timer);
    }

    /* Pick and play a random farewell audio cue */
    int idx = pick_random(NUM_FAREWELL, &last_fwl_idx);
    ESP_LOGI(TAG, "Session ended — playing farewell cue: %s", FAREWELL_FILES[idx]);

    /* TODO: Play MP3 via I2S DAC output or external codec
     * audio_player_play(FAREWELL_FILES[idx]);
     */
}

int commander_session_active(void)
{
    return session_active;
}
