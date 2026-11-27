/**
 * CIPHRA AUREL — ESP32-S3 LVGL Firmware
 * Main entry point for Waveshare ESP32-S3-Touch-LCD-7 (800x480)
 *
 * Architecture:
 *   Task 1 (Core 0): LVGL UI rendering (visualizer, clock, states)
 *   Task 2 (Core 1): Audio capture + I2S + FFT analysis
 *   Task 3 (Core 1): ESP-SR WakeNet wake-word detection ("Hey Commander")
 */

#include <stdio.h>
#include <string.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/semphr.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "lvgl.h"

#include "ui/ui_clock.h"
#include "ui/ui_visualizer.h"
#include "ui/ui_states.h"
#include "audio/audio_capture.h"
#include "audio/audio_analyzer.h"
#include "commander/commander_wake.h"
#include "commander/commander_session.h"

static const char *TAG = "AUREL";

/* Display constants matching Waveshare ESP32-S3-Touch-LCD-7 */
#define AUREL_SCREEN_W      800
#define AUREL_SCREEN_H      480
#define AUREL_LVGL_TICK_MS  5

/* Shared state between audio and UI tasks */
static aurel_state_t g_state = AUREL_STATE_IDLE;
static float g_spectrum[50];         /* 25 left + 25 right bands */
static float g_row_bounce[50];       /* Vertical displacement per row */
static SemaphoreHandle_t g_mutex;

/* ===== LVGL Tick Timer ===== */
static void lvgl_tick_cb(void *arg)
{
    (void)arg;
    lv_tick_inc(AUREL_LVGL_TICK_MS);
}

/* ===== UI Task (Core 0) ===== */
static void ui_task(void *arg)
{
    (void)arg;
    ESP_LOGI(TAG, "UI task started on core %d", xPortGetCoreID());

    /* Initialize LVGL display driver for the 800x480 RGB panel */
    /* NOTE: Actual driver init depends on Waveshare BSP version */
    /* waveshare_lcd_init(); */

    /* Create LVGL screen objects (visualizer behind clock & state indicator) */
    ui_visualizer_init();
    ui_clock_init();
    ui_states_init();

    aurel_state_t prev_ui_state = AUREL_STATE_IDLE;

    while (1) {
        ui_clock_update();

        float local_spectrum[50] = {0};
        float local_bounce[50] = {0};
        aurel_state_t local_state = prev_ui_state;

        if (xSemaphoreTake(g_mutex, pdMS_TO_TICKS(5)) == pdTRUE) {
            memcpy(local_spectrum, g_spectrum, sizeof(g_spectrum));
            memcpy(local_bounce, g_row_bounce, sizeof(g_row_bounce));
            local_state = g_state;
            xSemaphoreGive(g_mutex);
        }

        if (local_state == AUREL_STATE_LISTENING && prev_ui_state != AUREL_STATE_LISTENING) {
            ui_visualizer_trigger_activation();
        }
        prev_ui_state = local_state;

        ui_visualizer_update(local_spectrum, local_bounce, local_state);
        ui_states_set(local_state);

        lv_timer_handler();
        vTaskDelay(pdMS_TO_TICKS(AUREL_LVGL_TICK_MS));
    }
}

/* ===== Audio Task (Core 1) ===== */
static void audio_task(void *arg)
{
    (void)arg;
    ESP_LOGI(TAG, "Audio task started on core %d", xPortGetCoreID());

    audio_capture_init();
    audio_analyzer_init();

    while (1) {
        int16_t *samples = NULL;
        size_t num_samples = 0;
        audio_capture_read(&samples, &num_samples);

        if (samples && num_samples > 0) {
            float spectrum[50];
            float bounce[50];
            audio_analyzer_process(samples, num_samples, spectrum, bounce);

            if (xSemaphoreTake(g_mutex, pdMS_TO_TICKS(2)) == pdTRUE) {
                memcpy(g_spectrum, spectrum, sizeof(g_spectrum));
                memcpy(g_row_bounce, bounce, sizeof(g_row_bounce));
                xSemaphoreGive(g_mutex);
            }
        }

        vTaskDelay(pdMS_TO_TICKS(16)); /* ~60 fps */
    }
}

/* ===== Wake-Word Task (Core 1) ===== */
static void wake_task(void *arg)
{
    (void)arg;
    ESP_LOGI(TAG, "Wake-word task started on core %d", xPortGetCoreID());

    commander_wake_init();

    while (1) {
        commander_event_t event = commander_wake_detect();

        if (event == COMMANDER_EVENT_WAKE) {
            ESP_LOGI(TAG, "Wake word detected! Switching to LISTENING");
            if (xSemaphoreTake(g_mutex, pdMS_TO_TICKS(10)) == pdTRUE) {
                g_state = AUREL_STATE_LISTENING;
                xSemaphoreGive(g_mutex);
            }
            commander_session_start();
        } else if (event == COMMANDER_EVENT_FAREWELL) {
            ESP_LOGI(TAG, "Farewell detected! Switching to IDLE");
            if (xSemaphoreTake(g_mutex, pdMS_TO_TICKS(10)) == pdTRUE) {
                g_state = AUREL_STATE_IDLE;
                xSemaphoreGive(g_mutex);
            }
            commander_session_end();
        } else if (!commander_session_active()) {
            /* Sync IDLE if 18s session timeout ended the session */
            if (xSemaphoreTake(g_mutex, pdMS_TO_TICKS(5)) == pdTRUE) {
                if (g_state == AUREL_STATE_LISTENING) {
                    g_state = AUREL_STATE_IDLE;
                }
                xSemaphoreGive(g_mutex);
            }
        }

        vTaskDelay(pdMS_TO_TICKS(30));
    }
}

/* ===== App Main ===== */
void app_main(void)
{
    ESP_LOGI(TAG, "Ciphra Aurel — Commander Firmware v1.0");
    ESP_LOGI(TAG, "Target: Waveshare ESP32-S3-Touch-LCD-7 (800x480)");

    g_mutex = xSemaphoreCreateMutex();

    lv_init();

    const esp_timer_create_args_t tick_args = {
        .callback = lvgl_tick_cb,
        .name = "lvgl_tick"
    };
    esp_timer_handle_t tick_timer;
    esp_timer_create(&tick_args, &tick_timer);
    esp_timer_start_periodic(tick_timer, AUREL_LVGL_TICK_MS * 1000);

    /* Pin UI task to Core 0, Audio/Wake tasks to Core 1 */
    xTaskCreatePinnedToCore(ui_task,    "ui",    8192, NULL, 5, NULL, 0);
    xTaskCreatePinnedToCore(audio_task, "audio", 4096, NULL, 4, NULL, 1);
    xTaskCreatePinnedToCore(wake_task,  "wake",  8192, NULL, 3, NULL, 1);
}
