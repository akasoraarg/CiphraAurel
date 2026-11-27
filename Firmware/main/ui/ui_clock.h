/**
 * AUREL UI — Clock Module (LVGL)
 * Renders the 7-segment SVG-style clock on the 800x480 display using
 * LVGL canvas polygon drawing to match the web prototype exactly.
 */

#ifndef UI_CLOCK_H
#define UI_CLOCK_H

#include "lvgl.h"

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Initialize the clock face: 4 seven-segment digit objects + 2 colon dots + date label.
 * Must be called after lv_init() and display driver setup.
 */
void ui_clock_init(void);

/**
 * Update clock digits and date string from RTC/system time.
 * Call once per second from the UI task.
 */
void ui_clock_update(void);

/**
 * Set clock color palette for state transitions.
 * @param digit_color  Fill color for lit segments (e.g. 0xFFFFFF idle, 0x858585 listening)
 * @param colon_color  Fill color for colon dots  (e.g. 0xCDBD4B idle, 0x7B6C24 listening)
 * @param date_color   Text color for date label   (e.g. 0xFFFFFF idle, 0x808080 listening)
 */
void ui_clock_set_colors(lv_color_t digit_color, lv_color_t colon_color, lv_color_t date_color);

#ifdef __cplusplus
}
#endif

#endif /* UI_CLOCK_H */
