import subprocess
from pathlib import Path


class AudioPlayer:

    def __init__(self):
        self.afplay = "/usr/bin/afplay"

        if not Path(self.afplay).exists():
            raise RuntimeError("afplay no está disponible en este sistema.")

    def play(self, audio_path):

        audio = Path(audio_path)

        if not audio.is_file():
            raise FileNotFoundError(f"No existe el audio: {audio}")

        try:
            subprocess.run(
                [self.afplay, str(audio)],
                check=True
            )

            return True

        except subprocess.CalledProcessError as error:
            raise RuntimeError(
                f"No se pudo reproducir el audio: {error}"
            ) from error

