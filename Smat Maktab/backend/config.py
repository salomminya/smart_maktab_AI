import os
from pathlib import Path


def load_env(env_path: str = ".env") -> dict:
    """Load key=value pairs from .env into os.environ without external deps."""
    loaded = {}
    path = Path(env_path)
    if not path.exists():
        return loaded
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val
        loaded[key] = val
    return loaded


load_env(str(Path(__file__).resolve().parent.parent / ".env"))

AI_PROVIDER = os.environ.get("AI_PROVIDER", "gemini")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
GEMINI_TTS_VOICE = os.environ.get("GEMINI_TTS_VOICE", "Charon")
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
PORT = int(os.environ.get("PORT", "8000"))

# Model ladder: starts with configured GEMINI_MODEL, then fast-falls back to active models
GEMINI_CHAT_MODELS = []
for m in [
    GEMINI_MODEL,
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3-flash-preview",
    "gemini-2.0-flash",
]:
    if m and m not in GEMINI_CHAT_MODELS:
        GEMINI_CHAT_MODELS.append(m)

GEMINI_TTS_MODELS = [
    "gemini-2.5-flash-preview-tts",
]

GROQ_CHAT_MODELS = [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
]
