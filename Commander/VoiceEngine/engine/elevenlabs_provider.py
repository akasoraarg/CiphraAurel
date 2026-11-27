import os
from elevenlabs.client import ElevenLabs


class ElevenLabsProvider:

    def __init__(self, voice_id, model_id="eleven_multilingual_v2"):

        api_key = os.getenv("ELEVENLABS_API_KEY")

        if not api_key:
            raise RuntimeError("No se encontró ELEVENLABS_API_KEY.")

        if not voice_id:
            raise ValueError("No se configuró un voice_id.")

        self.client = ElevenLabs(api_key=api_key)
        self.voice_id = voice_id
        self.model_id = model_id

    def generate(self, text):

        if not isinstance(text, str) or not text.strip():
            raise ValueError("El texto no es válido.")

        audio = self.client.text_to_speech.convert(
            voice_id=self.voice_id,
            model_id=self.model_id,
            text=text.strip()
        )

        return audio
