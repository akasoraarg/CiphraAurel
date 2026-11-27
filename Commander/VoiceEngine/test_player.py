from engine.phrase_selector import PhraseSelector
from engine.audio_player import AudioPlayer

selector = PhraseSelector()
player = AudioPlayer()

phrase = selector.select("activation")

print(f"Commander: {phrase['text']}")

player.play(phrase["audio"])

print("Reproducción finalizada.")
