/**
 * AUREL Commander — Wake Word Detection Implementation
 *
 * Uses ESP-SR (Speech Recognition) framework:
 * - WakeNet for the trigger phrase "Hi Alexa" (placeholder; retrain for "Hey Commander")
 * - MultiNet for farewell command detection
 *
 * On ESP32-S3 with PSRAM, WakeNet runs entirely on-chip with sub-100ms latency.
 * No audio leaves the device.
 *
 * TRAINING CUSTOM WAKE WORD:
 *   1. Use Espressif's esp-sr wake word training tool
 *   2. Record 200+ utterances of "Hey Commander" in various conditions
 *   3. Generate a custom WakeNet model (.bin)
 *   4. Place in components/esp-sr/model/ and reference in menuconfig
 *
 * Until the custom model is trained, this stub uses the default WakeNet
 * model and supplements with MultiNet command recognition for
 * "commander" as a voice command trigger.
 */

#include "commander_wake.h"
#include "esp_log.h"

static const char *TAG = "CMD_WAKE";

/* TODO: Include ESP-SR headers when esp-sr component is added
 * #include "esp_wn_iface.h"
 * #include "esp_wn_models.h"
 * #include "esp_mn_iface.h"
 * #include "esp_mn_models.h"
 */

void commander_wake_init(void)
{
    ESP_LOGI(TAG, "Commander wake-word engine initializing...");

    /*
     * Production implementation:
     *
     * // 1. Create WakeNet handle
     * const esp_wn_iface_t *wakenet = &WAKENET_MODEL;
     * model_iface_data_t *model = wakenet->create(det_mode);
     *
     * // 2. Configure audio frontend (AFE)
     * afe_config_t afe_config = AFE_CONFIG_DEFAULT();
     * afe_config.wakenet_model_name = "hey_commander";  // Custom model
     * afe_config.aec_init = true;      // Echo cancellation
     * afe_config.se_init = true;       // Speech enhancement
     * afe_config.vad_init = true;      // Voice Activity Detection
     * afe_config.wakenet_init = true;
     *
     * // 3. Create AFE handle
     * esp_afe_sr_data_t *afe_data = afe->create_from_config(&afe_config);
     */

    ESP_LOGI(TAG, "Wake-word engine ready (stub — waiting for ESP-SR integration)");
}

commander_event_t commander_wake_detect(void)
{
    /*
     * Production implementation:
     *
     * afe_fetch_result_t *result = afe->fetch(afe_data);
     *
     * if (result && result->wakeup_state == WAKENET_DETECTED) {
     *     ESP_LOGI(TAG, "Wake word detected! Channel: %d", result->trigger_channel_id);
     *     return COMMANDER_EVENT_WAKE;
     * }
     *
     * // For farewell, use MultiNet command recognition
     * if (multinet_result == FAREWELL_COMMAND_ID) {
     *     return COMMANDER_EVENT_FAREWELL;
     * }
     */

    return COMMANDER_EVENT_NONE;
}

void commander_wake_deinit(void)
{
    ESP_LOGI(TAG, "Wake-word engine stopped");
    /*
     * wakenet->destroy(model);
     * afe->destroy(afe_data);
     */
}
