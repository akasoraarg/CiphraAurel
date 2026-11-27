/**
 * AUREL UI — Visualizer Module (LVGL)
 * Renders 25 rows × 6 dots per side with per-row vertical bounce
 * driven by real-time microphone FFT data + activation wave ripple.
 */

#ifndef UI_VISUALIZER_H
#define UI_VISUALIZER_H

#include "lvgl.h"
#include "ui_states.h"

#ifdef __cplusplus
extern "C" {
#endif

#define VIZ_ROWS        25
#define VIZ_MAX_DOTS    6
#define VIZ_DOT_DIAMETER 8
#define VIZ_COL_PITCH   14
#define VIZ_EDGE        15
#define VIZ_MARGIN_Y    20
#define VIZ_MAX_BOUNCE  6   /* Max vertical displacement in px */

/**
 * Create all dot LVGL objects (25 rows × 6 dots × 2 sides = 300 objects).
 */
void ui_visualizer_init(void);

/**
 * Trigger the 1.4s center-outward wave animation upon wake-word activation.
 */
void ui_visualizer_trigger_activation(void);

/**
 * Update dot visibility, horizontal count, and vertical position.
 * @param spectrum  Array of 50 floats (0.0–1.0): [0..24] left, [25..49] right
 * @param bounce    Array of 50 floats: vertical displacement per row in pixels
 * @param state     Current UI state (dots hidden in IDLE, visible in LISTENING)
 */
void ui_visualizer_update(const float *spectrum, const float *bounce, aurel_state_t state);

#ifdef __cplusplus
}
#endif

#endif /* UI_VISUALIZER_H */
