class ResponsePolicy:

    MODES = {
        "adaptive",
        "voice",
        "screen"
    }

    def __init__(self, preference="adaptive"):

        if preference not in self.MODES:
            raise ValueError(f"Preferencia desconocida: {preference}")

        self.preference = preference

    def decide(self, response_type):

        if self.preference == "voice":
            return "dynamic_voice"

        if self.preference == "screen":
            return "screen"

        if response_type == "conversation":
            return "dynamic_voice"

        if response_type == "long_content":
            return "screen"

        raise ValueError(
            f"Tipo de respuesta desconocido: {response_type}"
        )
