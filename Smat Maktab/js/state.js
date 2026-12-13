// 1. STATE & DATA
let aiVoiceEnabled = true;
let continuousVoiceMode = false;
let isListeningNow = false;
let activeRecognition = null;
let aiConversationMemory = [];
let logoClickCount = 0;
let logoClickTimer = null;

const ADMIN_LOGIN = 'director@smartmaktab.uz';
const ADMIN_PASS = 'SM_Director#2026!';

let currentTeacher = {
  name: 'Karimova Nilufar',
  school: 'Andijon sh. 14-maktab',
  subject: 'Fizika va Matematika',
  category: 'Oliy toifali o‘qituvchi',
  email: 'teacher@smartmaktab.uz',
  avatar: 'https://ui-avatars.com/api/?name=Karimova+Nilufar&background=0d9488&color=fff&bold=true'
};

let registeredTeachers = [
  {
    name: 'Karimova Nilufar',
    school: 'Andijon sh. 14-maktab',
    subject: 'Fizika va Matematika',
    email: 'teacher@smartmaktab.uz'
  }
];

let schoolLessons = [
  {
    id: 'newton',
    class: '8-B',
    time: '09:00',
    subject: 'Fizika',
    title: 'Nyutonning 1-qonuni va Inersiya hodisasi',
    duration: '09:00 • Interaktiv simulyatsiya'
  },
  {
    id: 'waves',
    class: '7-A',
    time: '10:00',
    subject: 'Matematika va Fizika',
    title: 'Garmonik tebranishlar va to‘lqinlar',
    duration: '10:00 • Interaktiv simulyatsiya'
  },
  {
    id: 'atoms',
    class: '9-C',
    time: '11:15',
    subject: 'Fizika',
    title: 'Atom tuzilishi va elektron qobiqlar',
    duration: '11:15 • Interaktiv simulyatsiya'
  }
];

function getGeminiApiKey() {
  try {
    return localStorage.getItem('smart_maktab_gemini_key') || '';
  } catch (e) {
    return '';
  }
}

function buildTopicQuestions(topicName) {
  const templates = [
    { q: `${topicName}: asosiy tushuncha va uning mohiyati nimadan iborat?`, opts: ['Fundamental qonuniyat va tizimli tahlil', 'Faqat taxminiy kuzatuv', 'O‘zgarmas tasodifiy jarayon', 'Amaliy ahamiyatsiz nazariya'], ans: 0, exp: `${topicName} fanida asosiy qonuniyatlar aniq tajriba va tizimli tahlilga asoslanadi.` },
    { q: `${topicName} bo‘yicha eng muhim o‘lchov yoki mezon qaysi?`, opts: ['Aniqlik va izchillik mezoni', 'Faqat tashqi ko‘rinish', 'Tasodifiy tanlov', 'Hech qanday mezon yo‘q'], ans: 0, exp: `Har bir ilmiy va amaliy masalada aniqlik hamda izchillik asosiy mezon hisoblanadi.` },
    { q: `${topicName} mavzusini amaliyotda qo‘llashning bosh maqsadi nima?`, opts: ['Samaradorlikni oshirish va muammoni hal etish', 'Jarayonni murakkablashtirish', 'Vaqtni cho‘zish', 'Faqat nazariy yodlash'], ans: 0, exp: `Nazariy bilimlarni amaliyotga tatbiq etish real muammolarni tez va aniq yechishga xizmat qiladi.` },
    { q: `${topicName} jarayonida tizimli yondashuv qanday natija beradi?`, opts: ['Yuqori aniqlik va barqaror natija', 'Xatoliklar ko‘payishi', 'Natija bermaydi', 'Faqat boshlang‘ich bosqichda ishlaydi'], ans: 0, exp: `Tizimli yondashuv har bir bosqichni nazorat qilish va barqaror natijaga erishishni ta’minlaydi.` },
    { q: `${topicName} bo‘yicha masalalar yechishda birinchi qadam nima?`, opts: ['Berilgan shartlarni chuqur tahlil qilish', 'Darhol javobni taxmin qilish', 'Shartlarni e’tiborsiz qoldirish', 'Oxirgi bosqichdan boshlash'], ans: 0, exp: `Har qanday masalani to‘g‘ri yechish avvalo shart va ma’lumotlarni tahlil qilishdan boshlanadi.` }
  ];
  const list = [];
  for (let i = 0; i < 20; i++) {
    const base = templates[i % templates.length];
    list.push({
      q: `${i + 1}. ${base.q}`,
      opts: [...base.opts],
      ans: base.ans,
      exp: base.exp
    });
  }
  return list;
}

let activeQuiz = {
  topic: 'Fizika: Nyuton qonunlari',
  questions: buildTopicQuestions('Fizika: Nyuton qonunlari')
};
let currentQIndex = 0;
let userQuizAnswers = new Array(20).fill(null);
