# Smart Maktab — O‘qituvchi va Sun’iy Intellekt Platformasi

Smart Maktab loyihasi modulli frontend (`index.html`, `css/`, `js/`) va Python backend (`server.py`, `backend/`) asosida ishlaydi. Smart AI chat va ovozli yordamchi Gemini va Groq API’lari orqali ravon o‘zbek tilida suhbatlashadi, saytlardan ma’lumot qidiradi hamda ilova ichidagi amallarni bajaradi.

## Loyiha tuzilishi

- `index.html` — asosiy sahifa tuzilmasi (dizayn o‘zgartirilmagan)
- `css/styles.css` — maxsus CSS stillar
- `js/` — modulli JavaScript fayllari:
  - `tailwind-config.js`, `state.js`, `utils.js`, `auth.js`, `voice.js`, `navigation.js`, `lessons.js`, `quiz.js`, `timer.js`
- `server.py` — Python HTTP server (statik fayllar + `/api/chat`, `/api/tts`, `/api/stt`, `/api/search`, `/api/health`)
- `backend/` — AI, veb-qidiruv va ovoz sintezi moduli:
  - `config.py` — `.env` sozlamalari va modellar zanjiri (`gemini-3.8-flash` → `gemini-3.5-flash` → `gemini-2.5-flash` va Groq zaxirasi)
  - `ai_service.py` — Gemini + Google Search grounding, DuckDuckGo/Wikipedia veb-qidiruv, Gemini TTS (`Charon`) / o‘zbekcha TTS proksi va Groq Whisper STT
- `.env` — API kalitlar va model sozlamalari

## Ishga tushirish

1. Terminalni loyiha papkasida oching:
   ```bash
   cd "/Users/macbookprom1/Downloads/untitled folder"
   ```

2. Python serverni ishga tushiring (qo‘shimcha kutubxona o‘rnatish shart emas, Python 3 standart kutubxonasi yetarli):
   ```bash
   python3 server.py
   ```

3. Brauzerda quyidagi manzilni oching:
   ```text
   http://localhost:8000
   ```

4. Tizimga kirish uchun **"Demo o‘qituvchi sifatida tez kirish"** tugmasini bosing. Shundan so‘ng o‘ng pastdagi **Smart AI** tugmasi orqali matnli yoki ovozli (`Gapirish` / `Jonli suhbat`) muloqot qilishingiz mumkin.

## API imkoniyatlari

- **Chat va veb-qidiruv (`POST /api/chat`)**: Har qanday savolga Gemini (`gemini-3.8-flash` va zaxira modellari) hamda Groq (`llama-3.3-70b-versatile`) orqali o‘zbek tilida javob beradi; yangilik, ma’lumot yoki saytlardan qidirish so‘ralganda Google Search / DuckDuckGo / Wikipedia natijalaridan foydalanib manbalarni ko‘rsatadi.
- **Ravon o‘zbekcha ovoz (`POST /api/tts`)**: Gemini Neural TTS (`Charon` ovozi) va o‘zbekcha TTS proksi orqali gapiradi; oflayn holatda brauzerning o‘zbekcha/fonetik `speechSynthesis` tizimiga avtomatik o‘tadi.
- **Ovozni matnga o‘girish (`POST /api/stt`)**: Groq `whisper-large-v3-turbo` (`language=uz`) orqali ovozni tanishni qo‘llab-quvvatlaydi.
