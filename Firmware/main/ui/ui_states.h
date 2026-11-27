/**
 * AUREL UI — State Machine Module
 * Manages idle/listening/processing visual state transitions.
 */

#ifndef UI_STATES_H
#define UI_STATES_H

#include "lvgl.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
    AUREL_STATE_IDLE = 0,
    AUREL_STATE_LISTENING,
    AUREL_STATE_PROCESSING,
    AUREL_STATE_DASHBOARD
} aurel_state_t;

/**
 * Initialize the state manager and default to IDLE colors.
 */
void ui_states_init(void);

/**
 * Transition to a new visual state. Animates clock/colon/date color transitions.
 */
void ui_states_set(aurel_state_t new_state);

/**
 * Returns the current visual state.
 */
aurel_state_t ui_states_get(void);

#ifdef __cplusplus
}
#endif

#endif /* UI_STATES_H */
