class ResponseHandler:

    def __init__(self):
        self.last_response = None

    def handle(self, response):

        if not isinstance(response, dict):
            raise TypeError("La respuesta debe ser un diccionario.")

        required_fields = {"channel", "content", "status"}

        if not required_fields.issubset(response):
            raise ValueError("La respuesta tiene campos incompletos.")

        if response["status"] != "ready":
            return None

        channel = response["channel"]
        content = response["content"]

        if channel not in {"dynamic_voice", "screen"}:
            raise ValueError(f"Canal desconocido: {channel}")

        if not isinstance(content, str) or not content.strip():
            raise ValueError("El contenido de la respuesta no es válido.")

        self.last_response = {
            "channel": channel,
            "content": content.strip()
        }

        return self.last_response
