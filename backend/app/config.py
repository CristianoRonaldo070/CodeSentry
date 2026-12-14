"""Application configuration for CodeSentry API."""

from pathlib import Path
import sys
from typing import List, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "CodeSentry API"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    HOST: str = "127.0.0.1"
    PORT: int = 8000

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    CORS_ORIGIN_REGEX: Optional[str] = None

    # Input & execution safety limits
    MAX_REQUEST_SIZE_BYTES: int = 524288  # 512 KB
    MAX_SOURCE_CODE_BYTES: int = 262144  # 256 KB
    MAX_SOURCE_LINES: int = 5000
    ANALYZER_TIMEOUT_SECONDS: int = 15
    MAX_TOOL_OUTPUT_BYTES: int = 1048576  # 1 MB

    # In-memory transient cache limit (no database)
    MAX_EPHEMERAL_CACHE_ITEMS: int = 25

    # Optional local AI Mentor (Ollama)
    OLLAMA_ENABLED: bool = False
    OLLAMA_BASE_URL: str = "http://127.0.0.1:11434"
    OLLAMA_MODEL: str = "qwen3:4b"
    OLLAMA_TIMEOUT_SECONDS: int = 20

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def python_bin_dir(self) -> Path:
        return Path(sys.executable).resolve().parent

    @property
    def tools_js_dir(self) -> Path:
        return BACKEND_ROOT / "tools-js"


settings = Settings()
