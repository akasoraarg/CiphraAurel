from engine.phrase_selector import PhraseSelector
from engine.audio_player import AudioPlayer
from engine.speech_policy import SpeechPolicy
from engine.response_policy import ResponsePolicy
from engine.response_handler import ResponseHandler


class VoiceEngine:

    def __init__(self, preference="adaptive"):
        self.selector = PhraseSelector()
        self.player = AudioPlayer()
        self.policy = SpeechPolicy()
        self.response_policy = ResponsePolicy(preference)
        self.response_handler = ResponseHandler()

    def speak(self, category, use_dynamic=False):

        phrase = self.selector.select(
            category,
            use_dynamic=use_dynamic
        )

        if phrase is None:
            return None

        print(f"Commander: {phrase['text']}")
        self.player.play(phrase["audio"])

        return phrase

    def handle_event(self, event):

        if not self.policy.should_speak(event):
            return None

        return self.speak(event)

    def deliver_response(self, response_type, content):

        if not isinstance(content, str) or not content.strip():
            raise ValueError(
                "El contenido de la respuesta está vacío o no es válido."
            )

        channel = self.response_policy.decide(response_type)

        response = {
            "channel": channel,
            "content": content.strip(),
            "status": "ready"
        }

        return self.response_handler.handle(response)
