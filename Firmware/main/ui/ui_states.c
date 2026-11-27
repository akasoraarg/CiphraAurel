/**
 * AUREL UI — State Machine Implementation
 * Transitions clock palette between IDLE (white/gold) and LISTENING (grey/dark gold),
 * and shows/hides the subtle "COMMANDER ACTIVE" indicator pill.
 */

#include "ui_states.h"
#include "ui_clock.h"
#include "esp_log.h"

static const char *TAG = "UI_STATE";

/* Color palette matching the CSS prototype exactly */
#define IDLE_DIGIT_COLOR    lv_color_hex(0xFFFFFF)
#define IDLE_COLON_COLOR    lv_color_hex(0xCDBD4B)
#define IDLE_DATE_COLOR     lv_color_hex(0xFFFFFF)

#define LISTEN_DIGIT_COLOR  lv_color_hex(0x858585)
#define LISTEN_COLON_COLOR  lv_color_hex(0x7B6C24)
#define LISTEN_DATE_COLOR   lv_color_hex(0x808080)

static aurel_state_t current_state = AUREL_STATE_IDLE;
static lv_obj_t *indicator_pill = NULL;

void ui_states_init(void)
{
    current_state = AUREL_STATE_IDLE;

    /* Set black screen background */
    lv_obj_set_style_bg_color(lv_scr_act(), lv_color_hex(0x000000), 0);
    lv_obj_set_style_bg_opa(lv_scr_act(), LV_OPA_COVER, 0);

    /* Subtle "COMMANDER ACTIVE" indicator pill at top center */
    indicator_pill = lv_obj_create(lv_scr_act());
    lv_obj_set_size(indicator_pill, LV_SIZE_CONTENT, LV_SIZE_CONTENT);
    lv_obj_align(indicator_pill, LV_ALIGN_TOP_MID, 0, 24);
    lv_obj_set_style_bg_color(indicator_pill, lv_color_hex(0x121212), 0);
    lv_obj_set_style_bg_opa(indicator_pill, LV_OPA_70, 0);
    lv_obj_set_style_border_color(indicator_pill, lv_color_hex(0xFFD84A), 0);
    lv_obj_set_style_border_opa(indicator_pill, LV_OPA_30, 0);
    lv_obj_set_style_border_width(indicator_pill, 1, 0);
    lv_obj_set_style_radius(indicator_pill, 20, 0);
    lv_obj_set_style_pad_hor(indicator_pill, 14, 0);
    lv_obj_set_style_pad_ver(indicator_pill, 6, 0);
    lv_obj_set_flex_flow(indicator_pill, LV_FLEX_FLOW_ROW);
    lv_obj_set_flex_align(indicator_pill, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_set_style_pad_column(indicator_pill, 8, 0);
    lv_obj_add_flag(indicator_pill, LV_OBJ_FLAG_HIDDEN);

    lv_obj_t *pip = lv_obj_create(indicator_pill);
    lv_obj_set_size(pip, 7, 7);
    lv_obj_set_style_radius(pip, LV_RADIUS_CIRCLE, 0);
    lv_obj_set_style_bg_color(pip, lv_color_hex(0xFFD84A), 0);
    lv_obj_set_style_border_width(pip, 0, 0);

    lv_obj_t *lbl = lv_label_create(indicator_pill);
    lv_label_set_text(lbl, "COMMANDER ACTIVE");
    lv_obj_set_style_text_color(lbl, lv_color_hex(0xFFD84A), 0);
    lv_obj_set_style_text_letter_space(lbl, 2, 0);

    ui_clock_set_colors(IDLE_DIGIT_COLOR, IDLE_COLON_COLOR, IDLE_DATE_COLOR);
    ESP_LOGI(TAG, "State manager initialized (IDLE)");
}

void ui_states_set(aurel_state_t new_state)
{
    if (new_state == current_state) return;

    aurel_state_t prev = current_state;
    current_state = new_state;

    switch (new_state) {
        case AUREL_STATE_IDLE:
            ui_clock_set_colors(IDLE_DIGIT_COLOR, IDLE_COLON_COLOR, IDLE_DATE_COLOR);
            if (indicator_pill) lv_obj_add_flag(indicator_pill, LV_OBJ_FLAG_HIDDEN);
            break;

        case AUREL_STATE_LISTENING:
            ui_clock_set_colors(LISTEN_DIGIT_COLOR, LISTEN_COLON_COLOR, LISTEN_DATE_COLOR);
            if (indicator_pill) lv_obj_clear_flag(indicator_pill, LV_OBJ_FLAG_HIDDEN);
            break;

        case AUREL_STATE_PROCESSING:
        case AUREL_STATE_DASHBOARD:
            /* Future states */
            break;
    }

    ESP_LOGI(TAG, "State transition: %d -> %d", prev, new_state);
}

aurel_state_t ui_states_get(void)
{
    return current_state;
}
