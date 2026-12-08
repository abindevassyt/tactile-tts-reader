from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "Multipurpose TTS Reader API"
    app_version: str = "1.0.0"
    backend_cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Supabase (optional)
    supabase_url: str = ""
    supabase_service_role_key: str = ""

    # TTS providers (optional)
    openai_api_key: str = ""
    elevenlabs_api_key: str = ""
    azure_speech_key: str = ""
    azure_speech_region: str = "eastus"
    deepgram_api_key: str = ""

    # AI Study Companion (optional)
    gemini_api_key: str = ""

    # OCR (optional)
    google_cloud_vision_api_key: str = ""
    tesseract_cmd: str = ""

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.backend_cors_origins.split(",") if o.strip()]

    class Config:
        env_file = ".env"
        extra = "ignore"


@lru_cache
def get_settings() -> Settings:
    return Settings()
