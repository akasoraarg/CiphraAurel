/**
 * AUREL Commander — Session Lifecycle Management
 */

#ifndef COMMANDER_SESSION_H
#define COMMANDER_SESSION_H

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Start an active Commander session.
 * Plays a randomized activation audio response and enters LISTENING state.
 */
void commander_session_start(void);

/**
 * End the active Commander session.
 * Plays a randomized farewell audio response and returns to IDLE state.
 */
void commander_session_end(void);

/**
 * Returns 1 if a Commander session is currently active, 0 otherwise.
 */
int commander_session_active(void);

#ifdef __cplusplus
}
#endif

#endif /* COMMANDER_SESSION_H */
