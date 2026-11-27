class SpeechPolicy:

    RULES = {
        "activation": True,
        "task_started": True,
        "task_completed": True,
        "errors": True,
        "farewell": True,
        "confirmations": True,
        "briefing": True,

        "dashboard_opened": False,
        "touch_interaction": False,
        "screen_update": False,
        "idle": False
    }

    def should_speak(self, event):

        if event not in self.RULES:
            raise ValueError(f"Evento desconocido: {event}")

        return self.RULES[event]
