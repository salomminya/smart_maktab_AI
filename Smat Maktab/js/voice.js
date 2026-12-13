// 4. FLUENT UZBEK VOICE ENGINE + AI ASSISTANT & INSTANT REQUEST CANCELLATION
let currentTtsAudio = null;
let currentTtsAudioUrl = null;
let currentTtsAbortController = null;
let currentAiAbortController = null;
let activeRequestId = 0;
let cachedSpeechVoices = [];
const ttsCache = new Map();

// --- Uzbek Number-to-Words & Phonetic Normalization ---
const UZ_ONES = ['', 'bir', 'ikki', 'uch', 'to‘rt', 'besh', 'olti', 'yetti', 'sakkiz', 'to‘qqiz'];
const UZ_TENS = ['', 'o‘n', 'yigirma', 'o‘ttiz', 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', 'to‘qson'];

function numberToUzbekWords(num) {
  const n = Math.floor(Math.abs(num));
  if (Number.isNaN(n)) return String(num);
  if (n === 0) return 'nol';
  if (n >= 1000000) return String(n);

  const convertBelow1000 = (val) => {
    const parts = [];
    const h = Math.floor(val / 100);
    const t = Math.floor((val % 100) / 10);
    const o = val % 10;
    if (h > 0) parts.push(h === 1 ? 'yuz' : `${UZ_ONES[h]} yuz`);
    if (t > 0) parts.push(UZ_TENS[t]);
    if (o > 0) parts.push(UZ_ONES[o]);
    return parts.join(' ');
  };

  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  const out = [];
  if (thousands > 0) {
    out.push(thousands === 1 ? 'ming' : `${convertBelow1000(thousands)} ming`);
  }
  if (rest > 0) {
    out.push(convertBelow1000(rest));
  }
  return out.join(' ');
}

function toUzbekOrdinal(num) {
  const word = numberToUzbekWords(num);
  if (!word) return String(num);
  const lastChar = word.slice(-1);
  const endsWithVowel = 'aeiouo‘'.includes(lastChar);
  return endsWithVowel ? `${word}nchi` : `${word}inchi`;
}

function normalizeUzbekForSpeech(rawText) {
  let s = String(rawText || '')
    .replace(/[*_`#<>•«»"✓]/g, ' ')
    .replace(/[—–]/g, ', ')
    .replace(/['’ʼ`ʻ]/g, '‘')
    .replace(/\be-maktab\b/gi, 'elektron maktab')
    .replace(/\bSmart\s*AI\b/gi, 'Smart Ey Ay')
    .replace(/\bAI\b/g, 'Ey Ay')
    .replace(/\bPDF\b/gi, 'Pe De Ef')
    .replace(/%/g, ' foiz');

  // Time like 09:00 or 11:15
  s = s.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, hh, mm) => {
    const hWord = numberToUzbekWords(parseInt(hh, 10));
    const mNum = parseInt(mm, 10);
    return mNum === 0 ? `${hWord} nol nol` : `${hWord} ${numberToUzbekWords(mNum)}`;
  });

  // Class codes like 8-B, 7-A, 10-A
  s = s.replace(/\b(\d{1,2})\s*-\s*([A-ZА-Я])\b/g, (_, num, letter) => {
    return `${toUzbekOrdinal(parseInt(num, 10))} ${letter}`;
  });

  // Ordinals like 1-qonuni, 14-maktab, 20-savol
  s = s.replace(/\b(\d{1,4})\s*-\s*([a-zA-Z‘]+)/g, (_, num, word) => {
    return `${toUzbekOrdinal(parseInt(num, 10))} ${word}`;
  });

  // Decimal numbers like 2.5 or 2,5
  s = s.replace(/\b(\d+)[.,](\d+)\b/g, (_, a, b) => {
    return `${numberToUzbekWords(parseInt(a, 10))} butun ${numberToUzbekWords(parseInt(b, 10))}`;
  });

  // Remaining integers
  s = s.replace(/\b\d{1,6}\b/g, (m) => numberToUzbekWords(parseInt(m, 10)));

  return s.replace(/\s+/g, ' ').trim();
}

function uzbekToTurkishPhonetics(uzText) {
  return uzText
    .replace(/o‘/gi, (m) => (m[0] === 'O' ? 'O' : 'o'))
    .replace(/g‘/gi, (m) => (m[0] === 'G' ? 'G' : 'ğ'))
    .replace(/sh/gi, (m) => (m[0] === 'S' ? 'Ş' : 'ş'))
    .replace(/ch/gi, (m) => (m[0] === 'C' ? 'Ç' : 'ç'))
    .replace(/x/gi, (m) => (m === 'X' ? 'H' : 'h'))
    .replace(/q/gi, (m) => (m === 'Q' ? 'K' : 'k'))
    .replace(/j/gi, (m) => (m === 'J' ? 'C' : 'c'))
    .replace(/‘/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitIntoSpeechChunks(text, maxLen = 160) {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(Boolean);

  const chunks = [];
  for (const sent of sentences) {
    if (sent.length <= maxLen) {
      chunks.push(sent);
      continue;
    }
    const parts = sent.split(/(?<=[,;:])\s+/);
    let current = '';
    for (const part of parts) {
      if ((current + ' ' + part).trim().length <= maxLen) {
        current = (current + ' ' + part).trim();
      } else {
        if (current) chunks.push(current);
        if (part.length <= maxLen) {
          current = part;
        } else {
          const words = part.split(/\s+/);
          let buf = '';
          for (const w of words) {
            if ((buf + ' ' + w).trim().length <= maxLen) {
              buf = (buf + ' ' + w).trim();
            } else {
              if (buf) chunks.push(buf);
              buf = w;
            }
          }
          current = buf;
        }
      }
    }
    if (current) chunks.push(current);
  }
  return chunks.length ? chunks : [text];
}

// --- Audio Playback & Cancellation ---
function stopActiveAudioPlayback() {
  if (currentTtsAbortController) {
    try { currentTtsAbortController.abort(); } catch (e) {}
    currentTtsAbortController = null;
  }
  if (currentTtsAudio) {
    try {
      currentTtsAudio.onended = null;
      currentTtsAudio.onerror = null;
      currentTtsAudio.pause();
      currentTtsAudio.currentTime = 0;
    } catch (e) {}
    currentTtsAudio = null;
  }
  if (currentTtsAudioUrl) {
    try { URL.revokeObjectURL(currentTtsAudioUrl); } catch (e) {}
    currentTtsAudioUrl = null;
  }
  if ('speechSynthesis' in window) {
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }
}

function toggleAiVoiceMute() {
  aiVoiceEnabled = !aiVoiceEnabled;
  const btn = document.getElementById('ai-mute-btn');
  btn.innerHTML = aiVoiceEnabled
    ? '<i class="fa-solid fa-volume-high"></i>'
    : '<i class="fa-solid fa-volume-xmark text-rose-400"></i>';
  if (!aiVoiceEnabled) stopActiveAudioPlayback();
  showToast(aiVoiceEnabled ? 'Smart AI ovozi yoqildi' : 'Smart AI ovozi o‘chirildi', 'info');
}

function base64ToArrayBuffer(base64) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);
  return bytes.buffer;
}

function pcmToWav(pcm16, sampleRate) {
  const numChannels = 1;
  const byteRate = sampleRate * numChannels * 2;
  const blockAlign = numChannels * 2;
  const dataSize = pcm16.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const target = new Int16Array(buffer, 44);
  target.set(pcm16);
  return new Blob([buffer], { type: 'audio/wav' });
}

function loadSpeechVoices() {
  if (!('speechSynthesis' in window)) return [];
  const list = window.speechSynthesis.getVoices();
  if (list && list.length) cachedSpeechVoices = list;
  return cachedSpeechVoices;
}

if ('speechSynthesis' in window) {
  loadSpeechVoices();
  window.speechSynthesis.onvoiceschanged = loadSpeechVoices;
}

// --- Multi-Tier Fluent Uzbek TTS ---
async function speakText(text, onFinishedCallback = null) {
  if (!text || !aiVoiceEnabled) {
    if (onFinishedCallback) onFinishedCallback();
    return;
  }
  stopActiveAudioPlayback();

  const cleanText = normalizeUzbekForSpeech(text);
  if (!cleanText) {
    if (onFinishedCallback) onFinishedCallback();
    return;
  }

  const myReqId = activeRequestId;

  // Tier 1: Cached audio blob
  if (ttsCache.has(cleanText)) {
    playWavBlobSmoothly(ttsCache.get(cleanText), myReqId, onFinishedCallback);
    return;
  }

  // Tier 1b: Python Backend TTS (Gemini Neural TTS Charon -> Uzbek TTS proxy)
  if (window.location.protocol.startsWith('http')) {
    const controller = new AbortController();
    currentTtsAbortController = controller;
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText })
      });
      if (myReqId !== activeRequestId) return;
      if (response.status === 200) {
        const audioBlob = await response.blob();
        if (myReqId !== activeRequestId) return;
        if (audioBlob && audioBlob.size > 0) {
          ttsCache.set(cleanText, audioBlob);
          playWavBlobSmoothly(audioBlob, myReqId, onFinishedCallback);
          return;
        }
      }
    } catch (e) {
      if (e.name === 'AbortError' || myReqId !== activeRequestId) return;
    }
  }

  // Tier 2: Chunked Uzbek Google TTS via <audio> (with automatic instant fallback to Tier 3)
  const playedOnline = await playUzbekOnlineTtsChunks(cleanText, myReqId, onFinishedCallback);
  if (playedOnline || myReqId !== activeRequestId || !aiVoiceEnabled) return;

  // Tier 3: Smart Browser SpeechSynthesis with Uzbek-to-Phonetic engine
  fallbackSmoothBrowserSpeech(cleanText, myReqId, onFinishedCallback);
}

function playSingleAudioUrl(url, reqId, timeoutMs = 2600) {
  return new Promise((resolve) => {
    if (!aiVoiceEnabled || reqId !== activeRequestId) {
      resolve('cancelled');
      return;
    }
    const audio = new Audio();
    audio.preload = 'auto';
    audio.playbackRate = 1.04;
    currentTtsAudio = audio;

    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { audio.pause(); } catch (e) {}
        resolve('error');
      }
    }, timeoutMs);

    audio.onplaying = () => clearTimeout(timer);
    audio.onended = () => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve(reqId === activeRequestId ? 'ok' : 'cancelled');
      }
    };
    audio.onerror = () => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve('error');
      }
    };

    audio.src = url;
    audio.play().catch(() => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve('error');
      }
    });
  });
}

async function playUzbekOnlineTtsChunks(cleanText, reqId, onFinishedCallback) {
  const chunks = splitIntoSpeechChunks(cleanText, 160);
  for (let i = 0; i < chunks.length; i++) {
    if (!aiVoiceEnabled || reqId !== activeRequestId) return true;
    const url = `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=uz&q=${encodeURIComponent(chunks[i])}`;
    const status = await playSingleAudioUrl(url, reqId);
    if (status === 'cancelled') return true;
    if (status === 'error') {
      // If first chunk fails, fall back cleanly to Tier 3 for the whole text
      return i > 0;
    }
  }
  if (reqId === activeRequestId && onFinishedCallback) onFinishedCallback();
  return true;
}

function playWavBlobSmoothly(wavBlob, reqId, onFinishedCallback = null) {
  if (!aiVoiceEnabled || reqId !== activeRequestId) return;
  if (currentTtsAudio) {
    try { currentTtsAudio.pause(); } catch (e) {}
  }
  if (currentTtsAudioUrl) URL.revokeObjectURL(currentTtsAudioUrl);
  currentTtsAudioUrl = URL.createObjectURL(wavBlob);
  currentTtsAudio = new Audio(currentTtsAudioUrl);
  currentTtsAudio.playbackRate = 1.02;
  currentTtsAudio.onended = () => {
    if (reqId === activeRequestId && onFinishedCallback) onFinishedCallback();
  };
  currentTtsAudio.onerror = () => {
    if (reqId === activeRequestId && onFinishedCallback) onFinishedCallback();
  };
  currentTtsAudio.play().catch(() => {
    if (reqId === activeRequestId && onFinishedCallback) onFinishedCallback();
  });
}

function fallbackSmoothBrowserSpeech(cleanText, reqId = activeRequestId, onFinishedCallback = null) {
  if (!('speechSynthesis' in window) || !aiVoiceEnabled) {
    if (onFinishedCallback) onFinishedCallback();
    return;
  }
  window.speechSynthesis.cancel();

  const voices = loadSpeechVoices();
  const uzVoice = voices.find(v => v.lang.toLowerCase().startsWith('uz') || /uzbek|o‘zbek|ozbek/i.test(v.name));
  const trVoice = voices.find(v => v.lang.toLowerCase().startsWith('tr'));

  let spokenText = cleanText;
  let targetLang = 'uz-UZ';
  let chosenVoice = uzVoice || null;

  if (!uzVoice && trVoice) {
    spokenText = uzbekToTurkishPhonetics(cleanText);
    targetLang = trVoice.lang || 'tr-TR';
    chosenVoice = trVoice;
  } else if (!uzVoice) {
    spokenText = cleanText.replace(/‘/g, '');
  }

  const chunks = splitIntoSpeechChunks(spokenText, 150);
  let idx = 0;

  const speakNextChunk = () => {
    if (!aiVoiceEnabled || reqId !== activeRequestId) return;
    if (idx >= chunks.length) {
      if (onFinishedCallback) onFinishedCallback();
      return;
    }

    const utter = new SpeechSynthesisUtterance(chunks[idx++]);
    if (chosenVoice) utter.voice = chosenVoice;
    utter.lang = targetLang;
    utter.rate = 0.98;
    utter.pitch = 1.02;
    utter.onend = () => speakNextChunk();
    utter.onerror = () => {
      if (reqId === activeRequestId && onFinishedCallback) onFinishedCallback();
    };
    window.speechSynthesis.speak(utter);
  };

  speakNextChunk();
}

// --- Local Smart Intent Parser & AI Command Handler ---
function parseLocalSmartIntent(rawText) {
  const text = (rawText || '').trim();
  const cmd = text.toLowerCase();
  if (!cmd) return null;

  if (cmd.includes('admin') || cmd.includes('boshqaruv panel')) {
    return {
      action: 'OPEN_ADMIN',
      params: {},
      reply: 'Maxfiy Admin Panelga kirish oynasini ochdim.'
    };
  }

  const testMatch = text.match(/(.+?)\s+(?:mavzusida|bo‘yicha|boyicha|haqida|mavzusidan)\s+(?:\d+\s*ta\s*)?test/i)
    || text.match(/(?:test\s+(?:tuz|yarat|qil)[:\s]+)(.+)/i);
  if (testMatch && testMatch[1]) {
    const topic = testMatch[1].replace(/^(?:20\s*ta\s*)+/i, '').trim();
    if (topic.length >= 2) {
      return {
        action: 'GENERATE_TEST',
        params: { topic },
        reply: `${topic} mavzusi bo‘yicha 20 ta test savoli yaratildi va viktorina boshlandi.`
      };
    }
  }

  if (/\b(a|1|birinchi)\b.*\b(variant|javob)\b/i.test(cmd) || cmd === 'a' || cmd === 'a javob') {
    return { action: 'QUIZ_CONTROL', params: { command: 'ANSWER', optionIndex: 0 }, reply: 'A variant belgilandi.' };
  }
  if (/\b(b|2|ikkinchi)\b.*\b(variant|javob)\b/i.test(cmd) || cmd === 'b' || cmd === 'b javob') {
    return { action: 'QUIZ_CONTROL', params: { command: 'ANSWER', optionIndex: 1 }, reply: 'B variant belgilandi.' };
  }
  if (/\b(c|s|3|uchinchi)\b.*\b(variant|javob)\b/i.test(cmd) || cmd === 'c' || cmd === 'c javob') {
    return { action: 'QUIZ_CONTROL', params: { command: 'ANSWER', optionIndex: 2 }, reply: 'C variant belgilandi.' };
  }
  if (/\b(d|4|to‘rtinchi|tortinchi)\b.*\b(variant|javob)\b/i.test(cmd) || cmd === 'd' || cmd === 'd javob') {
    return { action: 'QUIZ_CONTROL', params: { command: 'ANSWER', optionIndex: 3 }, reply: 'D variant belgilandi.' };
  }
  if (cmd.includes('keyingi')) {
    return { action: 'QUIZ_CONTROL', params: { command: 'NEXT' }, reply: 'Keyingi savolga o‘tdik.' };
  }
  if (cmd.includes('oldingi')) {
    return { action: 'QUIZ_CONTROL', params: { command: 'PREV' }, reply: 'Oldingi savolga qaytdik.' };
  }
  if (cmd.includes('yakunla') || cmd.includes('tugat')) {
    return { action: 'QUIZ_CONTROL', params: { command: 'FINISH' }, reply: 'Viktorina yakunlandi va natijalar chiqarildi.' };
  }
  if (cmd.includes('viktorina') && (cmd.includes('boshla') || cmd.includes('och'))) {
    return { action: 'QUIZ_CONTROL', params: { command: 'START' }, reply: '20 talik interaktiv viktorina boshlandi.' };
  }

  const classMatch = text.match(/\b(\d{1,2}-[a-zA-Zа-яА-Я])\b/);
  if (classMatch && (cmd.includes('dars') || cmd.includes('och') || cmd.includes('video'))) {
    const clsCode = classMatch[1].toUpperCase();
    return {
      action: 'OPEN_LESSON_MEDIA',
      params: { className: clsCode },
      reply: `${clsCode} sinfining darsi va video laboratoriyasi ochildi.`
    };
  }
  if (cmd.includes('video') || cmd.includes('pdf')) {
    return {
      action: 'OPEN_LESSON_MEDIA',
      params: { index: 0 },
      reply: 'Dars video laboratoriyasi ochildi.'
    };
  }

  if (cmd.includes('eslatma') || cmd.includes('qo‘ng‘iroq') || cmd.includes('qongiroq')) {
    return {
      action: 'TRIGGER_REMINDER',
      params: {},
      reply: 'Darsdan 5 daqiqa oldingi eslatma ishga tushirildi.'
    };
  }

  if (cmd.includes('tungi') || cmd.includes('qorong‘i') || cmd.includes('qoronggi')) {
    return { action: 'TOGGLE_THEME', params: { mode: 'dark' }, reply: 'Tungi rejim yoqildi.' };
  }
  if (cmd.includes('kunduz') || cmd.includes('yorug‘') || cmd.includes('yorug')) {
    return { action: 'TOGGLE_THEME', params: { mode: 'light' }, reply: 'Kunduzgi rejim yoqildi.' };
  }

  const nameMatch = text.match(/(?:ismimni|ismim)\s+(.+?)\s+(?:qilib\s+)?o‘zgartir/i)
    || text.match(/(?:ismimni|ismim)\s+(.+?)\s+(?:qilib\s+)?ozgartir/i);
  if (nameMatch && nameMatch[1] && nameMatch[1].trim().length >= 2) {
    const newName = nameMatch[1].trim();
    return {
      action: 'UPDATE_PROFILE',
      params: { name: newName },
      reply: `Ism-sharifingiz ${newName} qilib yangilandi.`
    };
  }

  if (cmd.includes('chiqish') || cmd.includes('tizimdan chiq')) {
    return { action: 'LOGOUT', params: {}, reply: 'Tizimdan chiqilmoqda. Xayr, salomat bo‘ling.' };
  }

  if (cmd.includes('darslar')) {
    return { action: 'NAVIGATE', params: { tab: 'lessons' }, reply: 'Mening darslarim bo‘limiga o‘tdik.' };
  }
  if (cmd.includes('natija') || cmd.includes('diagramma') || cmd.includes('o‘quvchi') || cmd.includes('oquvchi')) {
    return { action: 'NAVIGATE', params: { tab: 'students' }, reply: 'O‘quvchilar va natijalar diagrammasiga o‘tdik.' };
  }
  if (cmd.includes('profil')) {
    return { action: 'NAVIGATE', params: { tab: 'profile' }, reply: 'O‘qituvchi profili ochildi.' };
  }
  if (cmd.includes('asosiy') || cmd.includes('bosh sahifa')) {
    return { action: 'NAVIGATE', params: { tab: 'dashboard' }, reply: 'Asosiy panelga qaytdik.' };
  }

  return null;
}

async function handleSmartAiCommand(rawText) {
  const cleanInput = (rawText || '').trim();
  if (!cleanInput) return;

  activeRequestId++;
  const myReqId = activeRequestId;

  if (currentAiAbortController) {
    try { currentAiAbortController.abort(); } catch (e) {}
    currentAiAbortController = null;
  }
  stopActiveAudioPlayback();
  document.getElementById('ai-thinking-bubble')?.remove();

  toggleAiAssistantDrawer(true);
  appendAiChatBubble('user', cleanInput);
  aiConversationMemory.push({ role: 'user', parts: [{ text: cleanInput }] });
  if (aiConversationMemory.length > 12) aiConversationMemory = aiConversationMemory.slice(-12);

  document.getElementById('voice-status-text').textContent = "Javob tayyorlanmoqda...";

  const localIntent = parseLocalSmartIntent(cleanInput);
  if (localIntent) {
    aiConversationMemory.push({ role: 'model', parts: [{ text: JSON.stringify(localIntent) }] });
    await executeAiIntent(localIntent, myReqId);
    return;
  }

  appendAiChatBubble('thinking', '');
  const controller = new AbortController();
  currentAiAbortController = controller;

  try {
    const fetchPromise = fetch('/api/chat', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanInput,
        history: aiConversationMemory,
        teacher: {
          name: currentTeacher.name,
          subject: currentTeacher.subject,
          school: currentTeacher.school
        }
      })
    });

    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('FastTimeout')), 18000)
    );

    const res = await Promise.race([fetchPromise, timeoutPromise]);
    if (myReqId !== activeRequestId) return;
    document.getElementById('ai-thinking-bubble')?.remove();

    if (!res.ok) throw new Error('API fallback');
    const parsed = await res.json();
    if (myReqId !== activeRequestId) return;

    aiConversationMemory.push({ role: 'model', parts: [{ text: parsed.reply || '' }] });
    await executeAiIntent(parsed, myReqId);
  } catch (err) {
    if (err.name === 'AbortError' || myReqId !== activeRequestId) return;
    document.getElementById('ai-thinking-bubble')?.remove();
    const naturalFallback = generateNaturalConversationalReply(cleanInput);
    aiConversationMemory.push({ role: 'model', parts: [{ text: naturalFallback }] });
    await executeAiIntent({
      action: 'NONE',
      params: {},
      reply: naturalFallback
    }, myReqId);
  } finally {
    if (currentAiAbortController === controller) {
      currentAiAbortController = null;
    }
  }
}

function generateNaturalConversationalReply(userText) {
  const q = userText.toLowerCase();
  if (q.includes('salom') || q.includes('assalom')) {
    return `Va alaykum assalom, ${currentTeacher.name}! Kayfiyatlaringiz yaxshimi? Bugungi darslaringizga bajonidil yordam beraman.`;
  }
  if (q.includes('qalaysan') || q.includes('yaxshimisan') || q.includes('ahvol')) {
    return `Rahmat, ustoz! Men doim tayyorman va siz bilan suhbatlashishdan juda xursandman. O‘zingizning ishlaringiz qanday ketyapti?`;
  }
  if (q.includes('kim') && (q.includes('san') || q.includes('siz'))) {
    return `Men Smart Maktabning aqlli ovozli yordamchisiman. Siz bilan xuddi jonli suhbatdoshdek gaplashaman, testlar tuzaman va darslaringizni boshqaraman.`;
  }
  if (q.includes('rahmat')) {
    return `Arzimaydi, ${currentTeacher.name}! Har doim xizmatingizdaman, yana qanday savolingiz bor?`;
  }
  if (q.includes('charchadim') || q.includes('qiyin')) {
    return `Tushunaman, ustoz, dars o‘tish katta mehnat talab qiladi. Keling, test va tayyorgarlik ishlarini menga topshiring, siz biroz dam oling.`;
  }
  return `Juda yaxshi mavzu ko‘tardingiz, ${currentTeacher.name}! Xohlasangiz, shu haqda batafsil gaplashamiz yoki hozirning o‘zida 20 talik test tuzib beraman.`;
}

function updateAiGreetingBanner() {
  document.getElementById('ai-greeting-headline').textContent = `Assalomu alaykum, ${currentTeacher.name}! Smart Maktabga xush kelibsiz!`;
  document.getElementById('ai-greeting-subtext').textContent = `Menga istalgan vazifani ayting: «Admin panelga kir», «Algebra bo‘yicha 20 ta test tuz», «8-B darsini och» yoki «Tungi rejim».`;
}

function speakWelcomeGreeting() {
  const msg = `Assalomu alaykum, ${currentTeacher.name}! Smart Maktab tizimiga xush kelibsiz. Bugungi darsda sizga qanday yordam beray?`;
  speakText(msg);
}

function resetAiChatHistory() {
  aiConversationMemory = [];
  const box = document.getElementById('ai-chat-messages');
  if (!box) return;
  box.innerHTML = `
    <div id="ai-initial-bubble" class="p-3 rounded-2xl bg-navy-800 border border-slate-700 text-slate-200 leading-relaxed">
      <strong class="text-teal-300">Smart AI:</strong> Assalomu alaykum! Yangi suhbat boshlandi. Istalgan mavzuda bemalol gaplashing yoki buyruq bering!
    </div>
  `;
  document.getElementById('voice-status-text').textContent = "Ravon ovoz bilan gapirishga tayyor";
}

function setVoiceListeningVisuals(listening, captionText = "") {
  isListeningNow = listening;
  const micBtn = document.getElementById('mic-pulse-btn');
  const mainVoiceBtn = document.getElementById('voice-chat-main-btn');
  const btnText = document.getElementById('voice-chat-btn-text');
  const dot = document.getElementById('voice-wave-dot');
  const cap = document.getElementById('voice-live-caption');

  if (micBtn) {
    micBtn.className = listening
      ? 'w-10 h-10 rounded-2xl bg-rose-600 animate-pulse text-white flex items-center justify-center shrink-0 transition'
      : 'w-10 h-10 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white flex items-center justify-center shrink-0 transition';
  }
  if (mainVoiceBtn) {
    mainVoiceBtn.className = listening
      ? 'px-3 py-1.5 rounded-xl bg-rose-600 animate-pulse text-white text-[11px] font-extrabold flex items-center gap-1.5 shadow transition shrink-0'
      : 'px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-extrabold flex items-center gap-1.5 shadow transition shrink-0';
  }
  if (btnText) btnText.textContent = listening ? 'Tinglamoqda...' : 'Gapirish';
  if (dot) {
    dot.className = listening
      ? 'w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping'
      : 'w-2.5 h-2.5 rounded-full bg-teal-400';
  }
  if (cap && captionText) cap.textContent = captionText;
}

function toggleVoiceChatListening() {
  if (isListeningNow && activeRecognition) {
    try { activeRecognition.stop(); } catch (e) {}
    setVoiceListeningVisuals(false, "Mikrofon to‘xtatildi");
    return;
  }
  startVoiceRecognition();
}

function toggleContinuousVoiceMode(forceState) {
  continuousVoiceMode = typeof forceState === 'boolean' ? forceState : !continuousVoiceMode;
  const btn = document.getElementById('continuous-voice-btn');
  const lbl = document.getElementById('continuous-voice-label');
  if (lbl) lbl.textContent = continuousVoiceMode ? 'Jonli: Yoniq' : 'Jonli: O‘chiq';
  if (btn) {
    btn.className = continuousVoiceMode
      ? 'px-2 sm:px-2.5 h-8 sm:h-9 rounded-xl bg-emerald-600 text-white text-[10px] sm:text-[11px] font-extrabold flex items-center gap-1 sm:gap-1.5 shadow transition'
      : 'px-2 sm:px-2.5 h-8 sm:h-9 rounded-xl bg-teal-600/30 hover:bg-teal-600/50 border border-teal-500/40 text-teal-200 text-[10px] sm:text-[11px] font-extrabold flex items-center gap-1 sm:gap-1.5 transition';
  }
  if (continuousVoiceMode) {
    toggleAiAssistantDrawer(true);
    startVoiceRecognition();
  } else if (isListeningNow && activeRecognition) {
    try { activeRecognition.stop(); } catch (e) {}
    setVoiceListeningVisuals(false, "Jonli suhbat o‘chirildi");
  }
}

function toggleAiAssistantDrawer(forceOpen) {
  const el = document.getElementById('ai-assistant-drawer');
  const willClose = forceOpen === false || (forceOpen === undefined && !el.classList.contains('hidden'));
  if (willClose) {
    activeRequestId++;
    continuousVoiceMode = false;
    const lbl = document.getElementById('continuous-voice-label');
    if (lbl) lbl.textContent = 'Jonli: O‘chiq';
    if (activeRecognition) {
      try { activeRecognition.abort(); } catch (e) {}
      activeRecognition = null;
    }
    setVoiceListeningVisuals(false, "Ovozli chat tayyor — mikrofonni bosing");
    if (currentAiAbortController) {
      try { currentAiAbortController.abort(); } catch (e) {}
      currentAiAbortController = null;
    }
    stopActiveAudioPlayback();
    el.classList.add('hidden');
    resetAiChatHistory();
  } else {
    el.classList.remove('hidden');
  }
}

function appendAiChatBubble(sender, text, sources = []) {
  const box = document.getElementById('ai-chat-messages');
  const div = document.createElement('div');
  if (sender === 'user') {
    div.className = "p-2.5 rounded-2xl bg-teal-600 text-white ml-8 font-semibold";
    div.textContent = text;
  } else if (sender === 'thinking') {
    div.id = "ai-thinking-bubble";
    div.className = "p-3 rounded-2xl bg-navy-800 border border-teal-500/40 text-teal-300 mr-8 flex items-center gap-2";
    div.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> <span>Tezkor javob tayyorlanmoqda...</span>`;
  } else {
    div.className = "p-3 rounded-2xl bg-navy-800 border border-slate-700 text-slate-200 mr-4 leading-relaxed";
    let sourcesHtml = '';
    if (Array.isArray(sources) && sources.length > 0) {
      const links = sources.map(s => {
        const safeUrl = (s.url || '#').replace(/"/g, '&quot;');
        const safeTitle = (s.title || s.url || 'Manba').replace(/</g, '&lt;');
        return `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-teal-900/50 border border-teal-500/30 text-teal-300 hover:text-white text-[10px] font-semibold truncate max-w-[180px]"><i class="fa-solid fa-globe text-[9px]"></i>${safeTitle}</a>`;
      }).join('');
      sourcesHtml = `<div class="mt-2 pt-2 border-t border-slate-700/70 flex flex-wrap gap-1.5">${links}</div>`;
    }
    div.innerHTML = `<strong class="text-teal-300">Smart AI:</strong> ${text}${sourcesHtml}`;
  }
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function submitAiChatForm(e) {
  e.preventDefault();
  const input = document.getElementById('ai-chat-input');
  const val = input.value.trim();
  if (!val) return;
  input.value = '';
  handleSmartAiCommand(val);
}

function startVoiceRecognition() {
  activeRequestId++;
  if (currentAiAbortController) {
    try { currentAiAbortController.abort(); } catch (e) {}
    currentAiAbortController = null;
  }
  stopActiveAudioPlayback();
  document.getElementById('ai-thinking-bubble')?.remove();

  toggleAiAssistantDrawer(true);
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const statusEl = document.getElementById('voice-status-text');

  if (!SpeechRec) {
    statusEl.textContent = "Brauzerda mikrofon ruxsati cheklangan — matn yozing";
    setVoiceListeningVisuals(false, "Matn maydoni orqali savol bering");
    return;
  }

  if (activeRecognition) {
    try { activeRecognition.abort(); } catch (e) {}
  }

  const recognition = new SpeechRec();
  activeRecognition = recognition;
  recognition.lang = 'uz-UZ';
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  setVoiceListeningVisuals(true, "Eshitmoqdaman, o‘zbek tilida gapiring...");

  let finalTranscript = "";
  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      if (event.results[i].isFinal) finalTranscript += event.results[i][0].transcript;
      else interim += event.results[i][0].transcript;
    }
    const liveText = (finalTranscript || interim || "Eshitilmoqda...").trim();
    statusEl.textContent = liveText;
    const cap = document.getElementById('voice-live-caption');
    if (cap) cap.textContent = `Siz: "${liveText}"`;
  };

  recognition.onerror = (ev) => {
    activeRecognition = null;
    setVoiceListeningVisuals(false, ev.error === 'not-allowed' ? "Mikrofonga ruxsat bering" : "Qayta gapirish uchun bosing");
    statusEl.textContent = "Mikrofon tayyor";
  };

  recognition.onend = () => {
    activeRecognition = null;
    setVoiceListeningVisuals(false);
    if (finalTranscript.trim()) {
      handleSmartAiCommand(finalTranscript.trim());
    } else {
      statusEl.textContent = "Ovozli va matnli muloqot tayyor";
      const cap = document.getElementById('voice-live-caption');
      if (cap) cap.textContent = "Ovozli chat tayyor — mikrofonni bosing";
    }
  };

  try {
    recognition.start();
  } catch (e) {
    setVoiceListeningVisuals(false, "Qayta urinib ko‘ring");
  }
}

async function executeAiIntent(intent, reqId = activeRequestId) {
  if (reqId !== activeRequestId) return;
  const action = intent.action;
  const p = intent.params || {};

  switch (action) {
    case 'OPEN_ADMIN':
      openSecretAdminOverlay();
      break;
    case 'NAVIGATE':
      if (p.tab) switchTab(p.tab);
      break;
    case 'GENERATE_TEST':
      if (p.topic) buildInstantTopicQuizAndLaunch(p.topic);
      break;
    case 'QUIZ_CONTROL':
      switchTab('quiz');
      if (p.command === 'START') restartQuiz();
      else if (p.command === 'ANSWER' && typeof p.optionIndex === 'number') selectQuizOption(p.optionIndex);
      else if (p.command === 'NEXT') nextQuizQuestion();
      else if (p.command === 'PREV') prevQuizQuestion();
      else if (p.command === 'JUMP' && typeof p.index === 'number') jumpToQuestion(Math.min(Math.max(0, p.index), activeQuiz.questions.length - 1));
      else if (p.command === 'FINISH') {
        currentQIndex = activeQuiz.questions.length - 1;
        nextQuizQuestion();
      }
      break;
    case 'OPEN_LESSON_MEDIA': {
      switchTab('lessons');
      let idx = 0;
      if (p.className) {
        const found = schoolLessons.findIndex(l => l.class.toUpperCase() === p.className.toUpperCase());
        if (found !== -1) idx = found;
      } else if (typeof p.index === 'number') {
        idx = p.index;
      }
      openMaterialItem(idx);
      break;
    }
    case 'ADD_LESSON':
      schoolLessons.unshift({
        id: 'newton',
        class: p.className || '10-A',
        time: '13:20',
        subject: p.subject || 'Informatika',
        title: p.topic || `${p.subject || 'Yangi fan'} darsi`,
        duration: '13:20 • Yangi qo‘shilgan dars'
      });
      renderAllLessonsUI();
      renderAdminLessonsTable();
      switchTab('lessons');
      break;
    case 'TRIGGER_REMINDER':
      triggerFiveMinAlert();
      break;
    case 'TOGGLE_THEME':
      if (p.mode === 'dark' && !document.documentElement.classList.contains('dark')) toggleDarkMode();
      else if (p.mode === 'light' && document.documentElement.classList.contains('dark')) toggleDarkMode();
      else if (!p.mode) toggleDarkMode();
      break;
    case 'UPDATE_PROFILE':
      if (p.name) {
        currentTeacher.name = p.name;
        syncTeacherProfileUI();
        updateAiGreetingBanner();
      }
      break;
    case 'LOGOUT':
      finishAiReply(intent.reply, reqId);
      setTimeout(() => logoutToAuthGate(), 900);
      return;
    default:
      break;
  }

  finishAiReply(intent.reply, reqId, intent.sources || []);
}

function finishAiReply(reply, reqId = activeRequestId, sources = []) {
  if (reqId !== activeRequestId) return;
  document.getElementById('voice-status-text').textContent = "Javob berildi ✓";
  const cap = document.getElementById('voice-live-caption');
  if (cap) cap.textContent = continuousVoiceMode ? "AI gapirmoqda, so‘ng sizni tinglaydi..." : "Javob ovozli o‘qilmoqda ✓";
  appendAiChatBubble('ai', reply, sources);
  speakText(reply, () => {
    if (continuousVoiceMode && reqId === activeRequestId && !document.getElementById('ai-assistant-drawer').classList.contains('hidden')) {
      setTimeout(() => {
        if (continuousVoiceMode && reqId === activeRequestId) startVoiceRecognition();
      }, 250);
    }
  });
}
