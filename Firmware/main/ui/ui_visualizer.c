/**
 * AUREL UI — Visualizer Implementation (LVGL)
 *
 * Pre-creates 300 circle objects (25 rows × 6 dots × 2 sides).
 * Each frame: set count visible per row from spectrum, offset Y from bounce,
 * and overlay the 1.4s center-outward Gaussian wave ripple on wake-word activation.
 * Color: #FFD84A (visualizer yellow).
 */

#include "ui_visualizer.h"
#include <math.h>
#include <string.h>
#include "esp_log.h"
#include "esp_timer.h"

static const char *TAG = "UI_VIZ";

#define SCREEN_W            800
#define SCREEN_H            480
#define ACTIVATION_MS       1400.0f

static const float ROW_PITCH = (float)(SCREEN_H - 2 * VIZ_MARGIN_Y) / (VIZ_ROWS - 1);

/* Pre-allocated dot objects: [side][row][dot] */
static lv_obj_t *dots[2][VIZ_ROWS][VIZ_MAX_DOTS];

/* Current global alpha & smoothed bounce */
static float viz_alpha = 0.0f;
static float smoothed_bounce[2 * VIZ_ROWS];
static int64_t activation_start_us = -10000000LL;

void ui_visualizer_init(void)
{
    lv_color_t dot_color = lv_color_hex(0xFFD84A);
    memset(smoothed_bounce, 0, sizeof(smoothed_bounce));

    for (int side = 0; side < 2; side++) {
        for (int r = 0; r < VIZ_ROWS; r++) {
            for (int k = 0; k < VIZ_MAX_DOTS; k++) {
                lv_obj_t *dot = lv_obj_create(lv_scr_act());
                lv_obj_set_size(dot, VIZ_DOT_DIAMETER, VIZ_DOT_DIAMETER);
                lv_obj_set_style_radius(dot, LV_RADIUS_CIRCLE, 0);
                lv_obj_set_style_bg_color(dot, dot_color, 0);
                lv_obj_set_style_border_width(dot, 0, 0);
                lv_obj_add_flag(dot, LV_OBJ_FLAG_HIDDEN);
                lv_obj_clear_flag(dot, LV_OBJ_FLAG_CLICKABLE);

                dots[side][r][k] = dot;
            }
        }
    }

    ESP_LOGI(TAG, "Visualizer initialized: %d dot objects created",
             2 * VIZ_ROWS * VIZ_MAX_DOTS);
}

void ui_visualizer_trigger_activation(void)
{
    activation_start_us = esp_timer_get_time();
}

void ui_visualizer_update(const float *spectrum, const float *bounce, aurel_state_t state)
{
    /* Smooth alpha transition (matches web prototype's 0.12 lerp) */
    float target_alpha = (state == AUREL_STATE_LISTENING) ? 1.0f : 0.0f;
    viz_alpha += (target_alpha - viz_alpha) * 0.12f;

    if (viz_alpha < 0.01f) {
        for (int s = 0; s < 2; s++)
            for (int r = 0; r < VIZ_ROWS; r++)
                for (int k = 0; k < VIZ_MAX_DOTS; k++)
                    lv_obj_add_flag(dots[s][r][k], LV_OBJ_FLAG_HIDDEN);
        return;
    }

    /* Check activation wave progress */
    float elapsed_ms = (float)(esp_timer_get_time() - activation_start_us) / 1000.0f;
    int wave_active = (elapsed_ms >= 0.0f && elapsed_ms < ACTIVATION_MS);
    float progress = wave_active ? (elapsed_ms / ACTIVATION_MS) : 0.0f;
    float center = (VIZ_ROWS - 1) / 2.0f;

    lv_opa_t opa = (lv_opa_t)(viz_alpha * 255.0f);

    for (int r = 0; r < VIZ_ROWS; r++) {
        float base_y = VIZ_MARGIN_Y + r * ROW_PITCH;
        float dir = (r % 2 == 0) ? -1.0f : 1.0f;

        float wave_boost = 0.0f;
        if (wave_active) {
            float dist = fabsf((float)r - center) / center;
            float phase = dist - progress * 1.5f;
            float intensity = expf(-phase * phase * 18.0f);
            wave_boost = intensity * (1.0f - progress * 0.4f);
        }

        for (int side = 0; side < 2; side++) {
            int idx = side * VIZ_ROWS + r;
            float val = spectrum ? spectrum[idx] : 0.0f;
            float target_bounce = bounce ? bounce[idx] : 0.0f;

            /* Smooth bounce interpolation matching web prototype */
            smoothed_bounce[idx] += (target_bounce - smoothed_bounce[idx]) * 0.18f;

            if (wave_active) {
                val = fminf(1.0f, val * 0.5f + wave_boost * 0.95f);
                smoothed_bounce[idx] = fmaxf(smoothed_bounce[idx], wave_boost * VIZ_MAX_BOUNCE * 1.2f);
            }

            int n = (int)roundf(val * VIZ_MAX_DOTS);
            if (n < 0) n = 0;
            if (n > VIZ_MAX_DOTS) n = VIZ_MAX_DOTS;

            float y = base_y + dir * smoothed_bounce[idx];
            if (y < VIZ_DOT_DIAMETER / 2) y = VIZ_DOT_DIAMETER / 2;
            if (y > SCREEN_H - VIZ_DOT_DIAMETER / 2) y = SCREEN_H - VIZ_DOT_DIAMETER / 2;

            for (int k = 0; k < VIZ_MAX_DOTS; k++) {
                lv_obj_t *dot = dots[side][r][k];

                if (k < n) {
                    int x;
                    if (side == 0) {
                        x = VIZ_EDGE + k * VIZ_COL_PITCH;
                    } else {
                        x = SCREEN_W - VIZ_EDGE - VIZ_DOT_DIAMETER - k * VIZ_COL_PITCH;
                    }

                    lv_obj_set_pos(dot, x, (lv_coord_t)y - VIZ_DOT_DIAMETER / 2);
                    lv_obj_set_style_bg_opa(dot, opa, 0);
                    lv_obj_clear_flag(dot, LV_OBJ_FLAG_HIDDEN);
                } else {
                    lv_obj_add_flag(dot, LV_OBJ_FLAG_HIDDEN);
                }
            }
        }
    }
}
