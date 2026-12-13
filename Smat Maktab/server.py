import base64
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from backend.ai_service import (
    generate_chat_reply,
    search_web_snippets,
    synthesize_uzbek_tts,
    transcribe_audio_groq,
)
from backend.config import (
    AI_PROVIDER,
    GEMINI_API_KEY,
    GEMINI_MODEL,
    GEMINI_TTS_VOICE,
    GROQ_API_KEY,
    PORT,
)

BASE_DIR = Path(__file__).resolve().parent


class SmartMaktabHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def log_message(self, format, *args):
        print(f"[SmartMaktab] {self.address_string()} - {format % args}")

    def _send_json(self, status_code: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self._send_json(
                200,
                {
                    "ok": True,
                    "provider": AI_PROVIDER,
                    "model": GEMINI_MODEL,
                    "ttsVoice": GEMINI_TTS_VOICE,
                    "geminiConfigured": bool(GEMINI_API_KEY),
                    "groqConfigured": bool(GROQ_API_KEY),
                },
            )
            return

        if parsed.path == "/api/search":
            q = parse_qs(parsed.query).get("q", [""])[0]
            results = search_web_snippets(q)
            self._send_json(200, {"query": q, "results": results})
            return

        if parsed.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)

        if parsed.path == "/api/chat":
            try:
                body = self._read_json_body()
                user_text = (body.get("text") or "").strip()
                history = body.get("history") or []
                teacher = body.get("teacher") or {}
                if not user_text:
                    self._send_json(400, {"error": "Bo‘sh xabar"})
                    return
                result = generate_chat_reply(history, teacher, user_text)
                self._send_json(200, result)
            except Exception as e:
                self._send_json(500, {"error": str(e)})
            return

        if parsed.path == "/api/tts":
            try:
                body = self._read_json_body()
                text = (body.get("text") or "").strip()
                if not text:
                    self.send_response(204)
                    self.end_headers()
                    return
                audio_bytes, mime = synthesize_uzbek_tts(text)
                if not audio_bytes:
                    self.send_response(204)
                    self.end_headers()
                    return
                self.send_response(200)
                self.send_header("Content-Type", mime or "audio/wav")
                self.send_header("Content-Length", str(len(audio_bytes)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(audio_bytes)
            except Exception:
                self.send_response(204)
                self.end_headers()
            return

        if parsed.path == "/api/stt":
            try:
                body = self._read_json_body()
                b64 = body.get("audioBase64") or ""
                mime = body.get("mimeType") or "audio/webm"
                filename = body.get("filename") or "audio.webm"
                if not b64:
                    self._send_json(400, {"error": "Audio topilmadi"})
                    return
                audio_bytes = base64.b64decode(b64)
                text = transcribe_audio_groq(audio_bytes, filename, mime)
                self._send_json(200, {"text": text or ""})
            except Exception as e:
                self._send_json(500, {"error": str(e)})
            return

        self._send_json(404, {"error": "Endpoint topilmadi"})


def run_server():
    os.chdir(BASE_DIR)
    server = ThreadingHTTPServer(("0.0.0.0", PORT), SmartMaktabHandler)
    print(f"Smart Maktab server ishga tushdi: http://localhost:{PORT}")
    print(f"AI Provider: {AI_PROVIDER} | Primary Model: {GEMINI_MODEL} | TTS Voice: {GEMINI_TTS_VOICE}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer to‘xtatildi.")
        server.server_close()


if __name__ == "__main__":
    run_server()
