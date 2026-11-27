/**
 * AUREL Audio — I2S Microphone Capture Implementation
 *
 * Captures 16kHz mono 16-bit PCM via I2S in standard mode.
 * DMA buffers sized for 512-sample chunks (~32ms at 16kHz).
 */

#include "audio_capture.h"
#include "driver/i2s_std.h"
#include "esp_log.h"
#include <string.h>

static const char *TAG = "AUDIO_CAP";

#define SAMPLE_RATE     16000
#define SAMPLE_BITS     I2S_DATA_BIT_WIDTH_16BIT
#define CHANNEL         I2S_SLOT_MODE_MONO
#define DMA_BUF_COUNT   4
#define DMA_BUF_LEN     512

/* I2S GPIO pins for Waveshare ESP32-S3-Touch-LCD-7 */
/* Adjust these to match your actual microphone wiring */
#define I2S_BCK_PIN     42
#define I2S_WS_PIN      41
#define I2S_DIN_PIN     2

static i2s_chan_handle_t rx_handle = NULL;
static int16_t sample_buffer[DMA_BUF_LEN];

void audio_capture_init(void)
{
    i2s_chan_config_t chan_cfg = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
    chan_cfg.dma_desc_num = DMA_BUF_COUNT;
    chan_cfg.dma_frame_num = DMA_BUF_LEN;

    ESP_ERROR_CHECK(i2s_new_channel(&chan_cfg, NULL, &rx_handle));

    i2s_std_config_t std_cfg = {
        .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(SAMPLE_RATE),
        .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(SAMPLE_BITS, CHANNEL),
        .gpio_cfg = {
            .mclk = I2S_GPIO_UNUSED,
            .bclk = (gpio_num_t)I2S_BCK_PIN,
            .ws   = (gpio_num_t)I2S_WS_PIN,
            .dout = I2S_GPIO_UNUSED,
            .din  = (gpio_num_t)I2S_DIN_PIN,
            .invert_flags = {
                .mclk_inv = false,
                .bclk_inv = false,
                .ws_inv   = false,
            },
        },
    };

    ESP_ERROR_CHECK(i2s_channel_init_std_mode(rx_handle, &std_cfg));
    ESP_ERROR_CHECK(i2s_channel_enable(rx_handle));

    ESP_LOGI(TAG, "I2S microphone capture started (16kHz, 16-bit mono)");
}

void audio_capture_read(int16_t **out_samples, size_t *out_count)
{
    size_t bytes_read = 0;
    esp_err_t ret = i2s_channel_read(rx_handle, sample_buffer,
                                      DMA_BUF_LEN * sizeof(int16_t),
                                      &bytes_read, portMAX_DELAY);

    if (ret == ESP_OK && bytes_read > 0) {
        *out_samples = sample_buffer;
        *out_count = bytes_read / sizeof(int16_t);
    } else {
        *out_samples = NULL;
        *out_count = 0;
    }
}

void audio_capture_deinit(void)
{
    if (rx_handle) {
        i2s_channel_disable(rx_handle);
        i2s_del_channel(rx_handle);
        rx_handle = NULL;
    }
}
