import base64
import html
import json
import re
import ssl
import struct
import urllib.error
import urllib.parse
import urllib.request
import uuid

from backend.config import (
    GEMINI_API_KEY,
    GEMINI_CHAT_MODELS,
    GEMINI_TTS_MODELS,
    GEMINI_TTS_VOICE,
    GROQ_API_KEY,
    GROQ_CHAT_MODELS,
)

SSL_CONTEXT = ssl.create_default_context()


def _http_request(url: str, data: bytes = None, headers: dict = None, timeout: int = 12) -> tuple[int, bytes, dict]:
    req_headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    }
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, data=data, headers=req_headers, method="POST" if data is not None else "GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=SSL_CONTEXT) as resp:
            return resp.status, resp.read(), dict(resp.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read(), dict(e.headers)


def search_web_snippets(query: str, max_results: int = 4) -> list[dict]:
    """Lightweight web search (DuckDuckGo HTML + Wikipedia fallback) using stdlib only."""
    results = []
    q = (query or "").strip()
    if not q:
        return results

    # 1. DuckDuckGo HTML lite search
    try:
        ddg_url = f"https://html.duckduckgo.com/html/?q={urllib.parse.quote(q)}"
        status, raw, _ = _http_request(
            ddg_url,
            headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"},
            timeout=8,
        )
        if status == 200:
            text = raw.decode("utf-8", errors="ignore")
            blocks = re.findall(
                r'<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>(.*?)</a>.*?(?:<a[^>]+class="result__snippet"[^>]*>(.*?)</a>|<div[^>]+class="result__snippet"[^>]*>(.*?)</div>)',
                text,
                re.S,
            )
            for href, title_html, snip1, snip2 in blocks[:max_results]:
                clean_title = re.sub(r"<[^>]+>", "", html.unescape(title_html)).strip()
                clean_snip = re.sub(r"<[^>]+>", "", html.unescape(snip1 or snip2 or "")).strip()
                if "uddg=" in href:
                    parsed = urllib.parse.parse_qs(urllib.parse.urlparse(href).query)
                    href = parsed.get("uddg", [href])[0]
                if clean_title:
                    results.append({"title": clean_title, "url": href, "snippet": clean_snip})
    except Exception:
        pass

    # 2. Uzbek Wikipedia fallback if DDG returned nothing
    if not results:
        try:
            wiki_url = (
                "https://uz.wikipedia.org/w/api.php?action=query&list=search"
                f"&srsearch={urllib.parse.quote(q)}&format=json&utf8=1&srlimit={max_results}"
            )
            status, raw, _ = _http_request(wiki_url, timeout=6)
            if status == 200:
                data = json.loads(raw.decode("utf-8"))
                for item in data.get("query", {}).get("search", [])[:max_results]:
                    title = item.get("title", "")
                    snippet = re.sub(r"<[^>]+>", "", html.unescape(item.get("snippet", ""))).strip()
                    results.append({
                        "title": title,
                        "url": f"https://uz.wikipedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}",
                        "snippet": snippet,
                    })
        except Exception:
            pass

    return results


def should_search_web(text: str) -> bool:
    t = (text or "").lower()
    keywords = [
        "qidir", "izla", "sayt", "internet", "google", "yangilik", "xabar",
        "ob-havo", "havo", "kurs", "dollar", "narx", "kim", "nima", "qachon",
        "qayerda", "necha", "haqida", "ma'lumot", "malumot", "tarix", "qonun",
        "wikipedia", "lex.uz", "kun.uz", "daryo", "bugun", "hozir"
    ]
    return any(k in t for k in keywords)


def _extract_json_payload(raw_text: str) -> dict:
    cleaned = (raw_text or "").strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        obj = json.loads(cleaned)
        if isinstance(obj, dict) and "reply" in obj:
            return obj
    except Exception:
        pass

    match = re.search(r"\{.*\}", cleaned, re.S)
    if match:
        try:
            obj = json.loads(match.group(0))
            if isinstance(obj, dict) and "reply" in obj:
                return obj
        except Exception:
            pass

    reply_match = re.search(r'"reply"\s*:\s*"((?:[^"\\]|\\.)*)', cleaned, re.S)
    if reply_match:
        extracted = reply_match.group(1).replace('\\n', ' ').replace('\\"', '"').strip()
        if extracted:
            return {"action": "NONE", "params": {}, "reply": extracted}

    return {"action": "NONE", "params": {}, "reply": cleaned or "Kechirasiz, javobni qayta so‘rab ko‘ring."}


def _build_system_prompt(teacher: dict, web_context: str = "") -> str:
    name = teacher.get("name", "Ustoz")
    subject = teacher.get("subject", "Umumiy fan")
    extra = f"\n\nInternetdan topilgan dolzarb ma'lumotlar:\n{web_context}" if web_context else ""
    return (
        f'Sen "Smart Maktab" platformasining samimiy, aqlli va jonli insondek suhbatlashadigan ovozli yordamchisi Smart AI san. '
        f"O‘qituvchi ismi: {name}, fani: {subject}. "
        f"U bilan tabiiy, iliq, jonli va ravon o‘zbek tilida gaplash. Foydalanuvchi nimani so‘rasa (dars, fan, umumiy bilim, yangiliklar, saytlardan qidirish yoki kundalik savollar) — aniq, tushunarli va samimiy javob ber. "
        f"Javoblaring ovozda o‘qishga qulay, lo‘nda va ravon bo‘lsin (odatda 2-4 gap, kerak bo‘lsa biroz batafsilroq). "
        f"Agar foydalanuvchi ilova ichidagi biror amalni so‘rasa, tegishli action ni tanla, aks holda action='NONE' qilib suhbatni davom ettir. "
        f"Faqat sof JSON qaytar: "
        '{"action":"NONE"|"OPEN_ADMIN"|"NAVIGATE"|"GENERATE_TEST"|"QUIZ_CONTROL"|"OPEN_LESSON_MEDIA"|"ADD_LESSON"|"TRIGGER_REMINDER"|"TOGGLE_THEME"|"UPDATE_PROFILE"|"LOGOUT",'
        '"params":{"tab":"dashboard"|"lessons"|"ai-test"|"quiz"|"students"|"profile","topic":"","command":"START"|"ANSWER"|"NEXT"|"PREV"|"FINISH","optionIndex":0,"className":"","subject":"","name":"","mode":"dark"|"light"},'
        '"reply":"ravon o‘zbekcha javob"}'
        f"{extra}"
    )


def call_gemini_chat(messages: list, teacher: dict, user_text: str) -> dict | None:
    if not GEMINI_API_KEY:
        return None

    use_web = should_search_web(user_text)
    web_snippets = search_web_snippets(user_text) if use_web else []
    web_context = "\n".join(
        f"- {item['title']} ({item['url']}): {item['snippet']}" for item in web_snippets
    )
    sys_prompt = _build_system_prompt(teacher, web_context)

    for model in GEMINI_CHAT_MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={GEMINI_API_KEY}"
        # Try with Google Search grounding first when web search is relevant
        tool_modes = [True, False] if use_web else [False]
        for with_google_search in tool_modes:
            payload = {
                "contents": messages,
                "systemInstruction": {"parts": [{"text": sys_prompt}]},
                "generationConfig": {
                    "maxOutputTokens": 2048,
                    "temperature": 0.7,
                },
            }
            if with_google_search:
                payload["tools"] = [{"google_search": {}}]
            else:
                payload["generationConfig"]["responseMimeType"] = "application/json"

            try:
                status, raw, _ = _http_request(
                    url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    timeout=18,
                )
                if status != 200:
                    continue
                data = json.loads(raw.decode("utf-8"))
                cand = (data.get("candidates") or [{}])[0]
                parts = cand.get("content", {}).get("parts", [])
                text = "".join(p.get("text", "") for p in parts).strip()
                if not text:
                    continue
                parsed = _extract_json_payload(text)

                # Attach grounding or web search sources if available
                sources = []
                grounding = cand.get("groundingMetadata", {})
                for chunk in grounding.get("groundingChunks", [])[:3]:
                    web = chunk.get("web", {})
                    if web.get("uri"):
                        sources.append({"title": web.get("title", web["uri"]), "url": web["uri"]})
                if not sources and web_snippets:
                    sources = [{"title": s["title"], "url": s["url"]} for s in web_snippets[:3]]

                parsed["provider"] = "gemini"
                parsed["model"] = model
                if sources:
                    parsed["sources"] = sources
                return parsed
            except Exception:
                continue
    return None


def call_groq_chat(messages: list, teacher: dict, user_text: str) -> dict | None:
    if not GROQ_API_KEY:
        return None

    use_web = should_search_web(user_text)
    web_snippets = search_web_snippets(user_text) if use_web else []
    web_context = "\n".join(
        f"- {item['title']} ({item['url']}): {item['snippet']}" for item in web_snippets
    )
    sys_prompt = _build_system_prompt(teacher, web_context)

    openai_messages = [{"role": "system", "content": sys_prompt}]
    for m in messages:
        role = "assistant" if m.get("role") == "model" else "user"
        text = " ".join(p.get("text", "") for p in m.get("parts", [])).strip()
        if text:
            openai_messages.append({"role": role, "content": text})

    url = "https://api.groq.com/openai/v1/chat/completions"
    for model in GROQ_CHAT_MODELS:
        payload = {
            "model": model,
            "messages": openai_messages,
            "temperature": 0.7,
            "max_tokens": 450,
            "response_format": {"type": "json_object"},
        }
        try:
            status, raw, _ = _http_request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {GROQ_API_KEY}",
                },
                timeout=18,
            )
            if status != 200:
                continue
            data = json.loads(raw.decode("utf-8"))
            text = data["choices"][0]["message"]["content"]
            parsed = _extract_json_payload(text)
            parsed["provider"] = "groq"
            parsed["model"] = model
            if web_snippets:
                parsed["sources"] = [{"title": s["title"], "url": s["url"]} for s in web_snippets[:3]]
            return parsed
        except Exception:
            continue
    return None


def generate_chat_reply(messages: list, teacher: dict, user_text: str) -> dict:
    # Ensure contents is never empty (required by Gemini API)
    safe_messages = list(messages) if messages else []
    if not safe_messages and user_text:
        safe_messages = [{"role": "user", "parts": [{"text": user_text}]}]

    # 1. Primary: Gemini ladder (with Google Search grounding)
    res = call_gemini_chat(safe_messages, teacher, user_text)
    if res:
        return res

    # 2. Fallback: Groq ladder (with DuckDuckGo/Wiki web search)
    res = call_groq_chat(safe_messages, teacher, user_text)
    if res:
        return res

    # 3. Offline graceful fallback
    return {
        "action": "NONE",
        "params": {},
        "reply": f"Hozir internet yoki AI serveriga ulanishda qisqa uzilish bo‘ldi, {teacher.get('name', 'ustoz')}. Birozdan so‘ng qayta urinib ko‘ring.",
        "provider": "offline",
        "model": "local-fallback",
    }


def _pcm16_to_wav(pcm_bytes: bytes, sample_rate: int = 24000) -> bytes:
    num_channels = 1
    bits_per_sample = 16
    byte_rate = sample_rate * num_channels * bits_per_sample // 8
    block_align = num_channels * bits_per_sample // 8
    data_size = len(pcm_bytes)
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + data_size,
        b"WAVE",
        b"fmt ",
        16,
        1,
        num_channels,
        sample_rate,
        byte_rate,
        block_align,
        bits_per_sample,
        b"data",
        data_size,
    )
    return header + pcm_bytes


def synthesize_uzbek_tts(text: str) -> tuple[bytes | None, str | None]:
    clean = (text or "").strip()
    if not clean:
        return None, None

    # 1. Gemini Neural TTS (voice: Charon)
    if GEMINI_API_KEY:
        directive = "Quyidagi o‘zbekcha gapni samimiy, tabiiy, tutilmasdan va ravon o‘qib bering: "
        for model in GEMINI_TTS_MODELS:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={GEMINI_API_KEY}"
            payload = {
                "contents": [{"parts": [{"text": directive + clean}]}],
                "generationConfig": {
                    "responseModalities": ["AUDIO"],
                    "speechConfig": {
                        "voiceConfig": {
                            "prebuiltVoiceConfig": {"voiceName": GEMINI_TTS_VOICE or "Charon"}
                        }
                    },
                },
            }
            try:
                status, raw, _ = _http_request(
                    url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    timeout=14,
                )
                if status == 200:
                    data = json.loads(raw.decode("utf-8"))
                    part = data.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0]
                    inline = part.get("inlineData", {})
                    b64 = inline.get("data")
                    mime = inline.get("mimeType", "")
                    if b64 and mime.startswith("audio/"):
                        m = re.search(r"rate=(\d+)", mime)
                        rate = int(m.group(1)) if m else 24000
                        pcm_bytes = base64.b64decode(b64)
                        return _pcm16_to_wav(pcm_bytes, rate), "audio/wav"
            except Exception:
                continue

    # 2. Online Uzbek TTS via Google Translate (server-side proxy, chunked MP3)
    try:
        chunks = []
        words = clean.split()
        buf = ""
        for w in words:
            if len((buf + " " + w).strip()) <= 170:
                buf = (buf + " " + w).strip()
            else:
                if buf:
                    chunks.append(buf)
                buf = w
        if buf:
            chunks.append(buf)

        mp3_parts = []
        for chunk in chunks:
            tts_url = f"https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=uz&q={urllib.parse.quote(chunk)}"
            status, raw, _ = _http_request(
                tts_url,
                headers={"User-Agent": "Mozilla/5.0"},
                timeout=8,
            )
            if status == 200 and raw:
                mp3_parts.append(raw)
            else:
                mp3_parts = []
                break
        if mp3_parts:
            return b"".join(mp3_parts), "audio/mpeg"
    except Exception:
        pass

    return None, None


def transcribe_audio_groq(audio_bytes: bytes, filename: str = "audio.webm", mime_type: str = "audio/webm") -> str | None:
    if not GROQ_API_KEY or not audio_bytes:
        return None
    boundary = f"----SmartMaktabBoundary{uuid.uuid4().hex}"
    parts = [
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"model\"\r\n\r\nwhisper-large-v3-turbo\r\n".encode("utf-8"),
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"language\"\r\n\r\nuz\r\n".encode("utf-8"),
        (
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
            f"Content-Type: {mime_type}\r\n\r\n"
        ).encode("utf-8") + audio_bytes + b"\r\n",
        f"--{boundary}--\r\n".encode("utf-8"),
    ]
    body = b"".join(parts)
    status, raw, _ = _http_request(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        data=body,
        headers={
            "Authorization": f"Bearer {GROQ_API_KEY}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        timeout=20,
    )
    if status == 200:
        try:
            return json.loads(raw.decode("utf-8")).get("text", "").strip()
        except Exception:
            return None
    return None
