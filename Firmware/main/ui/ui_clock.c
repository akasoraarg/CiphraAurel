/**
 * AUREL UI — Clock Implementation (LVGL)
 *
 * Renders four 91x150 seven-segment digits as LVGL canvas polygons,
 * two 18px colon dots, and a centered date label.
 * All geometry matches the HTML/SVG prototype pixel-for-pixel.
 */

#include "ui_clock.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "esp_heap_caps.h"
#include "esp_log.h"

static const char *TAG = "UI_CLOCK";

/* Segment geometry constants (identical to web prototype) */
#define SEG_T     16
#define DIGIT_W   91
#define DIGIT_H   150
#define SEG_GAP   2
#define HL_LEN    (DIGIT_W - 2 * (SEG_T + SEG_GAP))

/* Segment-to-digit mapping: a=0,b=1,c=2,d=3,e=4,f=5,g=6 */
static const uint8_t DIGIT_MAP[10] = {
    0x3F, /* 0: abcdef  = 0b0111111 */
    0x06, /* 1: bc      = 0b0000110 */
    0x5B, /* 2: abdeg   = 0b1011011 */
    0x4F, /* 3: abcdg   = 0b1001111 */
    0x66, /* 4: bcfg    = 0b1100110 */
    0x6D, /* 5: acdfg   = 0b1101101 */
    0x7D, /* 6: acdefg  = 0b1111101 */
    0x07, /* 7: abc     = 0b0000111 */
    0x7F, /* 8: abcdefg = 0b1111111 */
    0x6F, /* 9: abcdfg  = 0b1101111 */
};

/* Layout positions on 800x480 screen (centered) */
#define CLOCK_CENTER_X  400
#define CLOCK_CENTER_Y  205
#define DIGIT_GAP       30
#define COLON_W         61
#define COLON_DOT_R     9
#define DATE_Y_OFFSET   41

/* LVGL objects & PSRAM canvas buffers */
static lv_obj_t *digit_canvas[4];
static lv_color_t *digit_buf[4];
static lv_obj_t *colon_dot_top;
static lv_obj_t *colon_dot_bottom;
static lv_obj_t *date_label;

/* Current colors */
static lv_color_t seg_color;
static lv_color_t colon_color;
static lv_color_t date_color_val;

/* Cached time values to minimize redraws */
static int last_hour = -1;
static int last_minute = -1;

/* Day/month names (Spanish) */
static const char *DAYS[] = {"DOM","LUN","MAR","MIÉ","JUE","VIE","SÁB"};
static const char *MONTHS[] = {
    "ENERO","FEBRERO","MARZO","ABRIL","MAYO","JUNIO",
    "JULIO","AGOSTO","SEPTIEMBRE","OCTUBRE","NOVIEMBRE","DICIEMBRE"
};

static void fill_hx_pts(lv_point_t pts[6], int x, int y, int l)
{
    int ht = SEG_T / 2;
    pts[0] = (lv_point_t){ (lv_coord_t)x,          (lv_coord_t)(y + ht) };
    pts[1] = (lv_point_t){ (lv_coord_t)(x + ht),   (lv_coord_t)y };
    pts[2] = (lv_point_t){ (lv_coord_t)(x + l - ht), (lv_coord_t)y };
    pts[3] = (lv_point_t){ (lv_coord_t)(x + l),    (lv_coord_t)(y + ht) };
    pts[4] = (lv_point_t){ (lv_coord_t)(x + l - ht), (lv_coord_t)(y + SEG_T) };
    pts[5] = (lv_point_t){ (lv_coord_t)(x + ht),   (lv_coord_t)(y + SEG_T) };
}

static void fill_vx_pts(lv_point_t pts[6], int x, int y, int l)
{
    int ht = SEG_T / 2;
    pts[0] = (lv_point_t){ (lv_coord_t)(x + ht),   (lv_coord_t)y };
    pts[1] = (lv_point_t){ (lv_coord_t)(x + SEG_T), (lv_coord_t)(y + ht) };
    pts[2] = (lv_point_t){ (lv_coord_t)(x + SEG_T), (lv_coord_t)(y + l - ht) };
    pts[3] = (lv_point_t){ (lv_coord_t)(x + ht),   (lv_coord_t)(y + l) };
    pts[4] = (lv_point_t){ (lv_coord_t)x,          (lv_coord_t)(y + l - ht) };
    pts[5] = (lv_point_t){ (lv_coord_t)x,          (lv_coord_t)(y + ht) };
}

static void draw_digit_canvas(int canvas_idx, int digit_val)
{
    if (!digit_canvas[canvas_idx] || !digit_buf[canvas_idx]) return;

    /* Clear digit canvas to black */
    lv_canvas_fill_bg(digit_canvas[canvas_idx], lv_color_hex(0x000000), LV_OPA_COVER);

    uint8_t mask = (digit_val >= 0 && digit_val <= 9) ? DIGIT_MAP[digit_val] : 0;

    lv_draw_rect_dsc_t poly_dsc;
    lv_draw_rect_dsc_init(&poly_dsc);
    poly_dsc.bg_color = seg_color;
    poly_dsc.bg_opa = LV_OPA_COVER;

    lv_point_t seg_pts[7][6];
    fill_hx_pts(seg_pts[0], SEG_T + SEG_GAP, 0, HL_LEN);                       /* a */
    fill_vx_pts(seg_pts[1], DIGIT_W - SEG_T, 2, 69);                           /* b */
    fill_vx_pts(seg_pts[2], DIGIT_W - SEG_T, 79, 69);                          /* c */
    fill_hx_pts(seg_pts[3], SEG_T + SEG_GAP, DIGIT_H - SEG_T, HL_LEN);         /* d */
    fill_vx_pts(seg_pts[4], 0, 79, 69);                                        /* e */
    fill_vx_pts(seg_pts[5], 0, 2, 69);                                         /* f */
    fill_hx_pts(seg_pts[6], SEG_T + SEG_GAP, DIGIT_H / 2 - SEG_T / 2, HL_LEN); /* g */

    for (int s = 0; s < 7; s++) {
        if (mask & (1 << s)) {
            lv_canvas_draw_polygon(digit_canvas[canvas_idx], seg_pts[s], 6, &poly_dsc);
        }
    }

    lv_obj_invalidate(digit_canvas[canvas_idx]);
}

void ui_clock_init(void)
{
    seg_color = lv_color_hex(0xFFFFFF);
    colon_color = lv_color_hex(0xCDBD4B);
    date_color_val = lv_color_hex(0xFFFFFF);

    int total_w = 4 * DIGIT_W + 2 * DIGIT_GAP + COLON_W;
    int start_x = CLOCK_CENTER_X - total_w / 2;
    int digit_y = CLOCK_CENTER_Y - DIGIT_H / 2;

    int positions[4];
    positions[0] = start_x;
    positions[1] = start_x + DIGIT_W + DIGIT_GAP;
    int colon_x = positions[1] + DIGIT_W;
    positions[2] = colon_x + COLON_W;
    positions[3] = positions[2] + DIGIT_W + DIGIT_GAP;

    /* Allocate PSRAM buffers & create 4 digit canvases */
    size_t buf_bytes = (size_t)DIGIT_W * DIGIT_H * sizeof(lv_color_t);
    for (int i = 0; i < 4; i++) {
        digit_buf[i] = (lv_color_t *)heap_caps_malloc(buf_bytes, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
        if (!digit_buf[i]) {
            digit_buf[i] = (lv_color_t *)malloc(buf_bytes);
        }

        digit_canvas[i] = lv_canvas_create(lv_scr_act());
        if (digit_buf[i]) {
            lv_canvas_set_buffer(digit_canvas[i], digit_buf[i], DIGIT_W, DIGIT_H, LV_IMG_CF_TRUE_COLOR);
        }
        lv_obj_set_pos(digit_canvas[i], positions[i], digit_y);
        lv_obj_set_size(digit_canvas[i], DIGIT_W, DIGIT_H);
    }

    /* Create colon dots */
    colon_dot_top = lv_obj_create(lv_scr_act());
    lv_obj_set_size(colon_dot_top, COLON_DOT_R * 2, COLON_DOT_R * 2);
    lv_obj_set_style_radius(colon_dot_top, LV_RADIUS_CIRCLE, 0);
    lv_obj_set_style_bg_color(colon_dot_top, colon_color, 0);
    lv_obj_set_style_border_width(colon_dot_top, 0, 0);
    lv_obj_set_pos(colon_dot_top, colon_x + COLON_W / 2 - COLON_DOT_R,
                   CLOCK_CENTER_Y - 38 - COLON_DOT_R);

    colon_dot_bottom = lv_obj_create(lv_scr_act());
    lv_obj_set_size(colon_dot_bottom, COLON_DOT_R * 2, COLON_DOT_R * 2);
    lv_obj_set_style_radius(colon_dot_bottom, LV_RADIUS_CIRCLE, 0);
    lv_obj_set_style_bg_color(colon_dot_bottom, colon_color, 0);
    lv_obj_set_style_border_width(colon_dot_bottom, 0, 0);
    lv_obj_set_pos(colon_dot_bottom, colon_x + COLON_W / 2 - COLON_DOT_R,
                   CLOCK_CENTER_Y + 20);

    /* Create date label */
    date_label = lv_label_create(lv_scr_act());
    lv_obj_set_style_text_color(date_label, date_color_val, 0);
    lv_obj_set_style_text_letter_space(date_label, 4, 0);
    lv_label_set_text(date_label, "");
    lv_obj_set_width(date_label, 800);
    lv_obj_set_style_text_align(date_label, LV_TEXT_ALIGN_CENTER, 0);
    lv_obj_set_pos(date_label, 0, CLOCK_CENTER_Y + DIGIT_H / 2 + DATE_Y_OFFSET);

    ESP_LOGI(TAG, "Clock UI initialized (4 polygon digit canvases + colon + date)");
}

void ui_clock_update(void)
{
    time_t now;
    struct tm timeinfo;
    time(&now);
    localtime_r(&now, &timeinfo);

    int hour = timeinfo.tm_hour;
    int minute = timeinfo.tm_min;

    if (hour != last_hour || minute != last_minute) {
        last_hour = hour;
        last_minute = minute;

        draw_digit_canvas(0, hour / 10);
        draw_digit_canvas(1, hour % 10);
        draw_digit_canvas(2, minute / 10);
        draw_digit_canvas(3, minute % 10);

        char date_str[64];
        snprintf(date_str, sizeof(date_str), "%s, %d DE %s DE %d",
                 DAYS[timeinfo.tm_wday],
                 timeinfo.tm_mday,
                 MONTHS[timeinfo.tm_mon],
                 timeinfo.tm_year + 1900);
        lv_label_set_text(date_label, date_str);
    }
}

void ui_clock_set_colors(lv_color_t digit_color, lv_color_t colon_col, lv_color_t date_col)
{
    seg_color = digit_color;
    colon_color = colon_col;
    date_color_val = date_col;

    lv_obj_set_style_bg_color(colon_dot_top, colon_color, 0);
    lv_obj_set_style_bg_color(colon_dot_bottom, colon_color, 0);
    lv_obj_set_style_text_color(date_label, date_color_val, 0);

    /* Force immediate digit redraw */
    last_hour = -1;
    last_minute = -1;
    ui_clock_update();
}
