import hashlib
import os
from pathlib import Path

from engine.audio_player import AudioPlayer
from engine.elevenlabs_provider import ElevenLabsProvider


class DynamicVoiceEngine:

    def __init__(self, provider=None):
        self.player = AudioPlayer()

        self.root = Path(__file__).resolve().parents[1]
        self.cache_dir = self.root / "cache"
        self.cache_dir.mkdir(parents=True, exist_ok=True)

        if provider is not None:
            self.provider = provider
        else:
            voice_id = os.getenv("ELEVENLABS_VOICE_ID")

            self.provider = (
                ElevenLabsProvider(voice_id)
                if voice_id
                else None
            )

    def generate(self, text):

        if not isinstance(text, str) or not text.strip():
            raise ValueError("El texto para generar audio no es válido.")

        if self.provider is None:
            raise RuntimeError("No hay un proveedor de voz configurado.")

        return self.provider.generate(text.strip())

    def get_cache_path(self, text):

        text_hash = hashlib.sha256(
            text.strip().encode("utf-8")
        ).hexdigest()

        return self.cache_dir / f"{text_hash}.mp3"

    def save_audio(self, audio, audio_path):

        with open(audio_path, "wb") as file:

            if isinstance(audio, bytes):
                file.write(audio)

            else:
                for chunk in audio:
                    if chunk:
                        file.write(chunk)

        if not audio_path.is_file() or audio_path.stat().st_size == 0:
            raise RuntimeError("El audio generado está vacío.")

        return audio_path

    def speak(self, text):

        if not isinstance(text, str) or not text.strip():
            raise ValueError("El texto no es válido.")

        audio_path = self.get_cache_path(text)
        cached = audio_path.is_file() and audio_path.stat().st_size > 0

        if not cached:
            audio = self.generate(text)
            self.save_audio(audio, audio_path)

        self.player.play(audio_path)

        return {
            "status": "played",
            "audio": str(audio_path),
            "cached": cached
        }
