import json
import random
from pathlib import Path


class PhraseSelector:

    def __init__(self):
        self.root = Path(__file__).resolve().parents[1]

        self.phrases_file = self.root / "library" / "phrases.json"
        self.categories_file = self.root / "library" / "categories.json"

        self.phrases = self._load_json(self.phrases_file)
        self.categories = self._load_json(self.categories_file)

        self.history = {}
        self.pools = {}

    def _load_json(self, path):
        with open(path, "r", encoding="utf-8") as file:
            return json.load(file)

    def select(self, category, use_dynamic=False):

        if category not in self.categories:
            raise ValueError(f"Categoría desconocida: {category}")

        mode = self.categories[category]["mode"]

        if mode == "dynamic":
            return None

        if mode == "hybrid" and use_dynamic:
            return None

        if category not in self.phrases:
            raise ValueError(f"No existe el catálogo: {category}")

        if not self.pools.get(category):

            available = [
                phrase
                for phrase in self.phrases[category]
                if phrase.get("enabled", False)
                and (self.root / phrase["audio"]).is_file()
            ]

            if not available:
                raise RuntimeError(
                    f"No hay audios disponibles para {category}"
                )

            random.shuffle(available)

            previous_id = self.history.get(category)

            if len(available) > 1 and available[-1]["id"] == previous_id:
                available[0], available[-1] = available[-1], available[0]

            self.pools[category] = available

        phrase = self.pools[category].pop()

        self.history[category] = phrase["id"]

        return {
            "id": phrase["id"],
            "text": phrase["text"],
            "audio": str(self.root / phrase["audio"]),
            "category": category,
            "type": phrase["type"]
        }
