// 7. AI TEST GENERATOR & 20-QUESTION QUIZ
function buildInstantTopicQuizAndLaunch(topic) {
  activeQuiz = {
    topic: topic,
    questions: buildTopicQuestions(topic)
  };
  currentQIndex = 0;
  userQuizAnswers = new Array(20).fill(null);
  renderAiPreviewList();
  switchTab('quiz');
  renderQuizQuestion();
}

function generateTwentyQuestionsFromTopic() {
  const topic = document.getElementById('ai-topic-input').value.trim();
  if (!topic) {
    showToast('Iltimos, mavzu nomini kiriting!', 'error');
    return;
  }
  buildInstantTopicQuizAndLaunch(topic);
  showToast(`${topic} mavzusi bo‘yicha 20 ta savol yaratildi!`, 'success');
}

function handleTestDocumentUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  document.getElementById('uploaded-doc-status').textContent = `Tahlil qilindi: ${file.name}`;
  const cleanTopic = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
  const reader = new FileReader();
  reader.onload = () => {
    const text = String(reader.result || '');
    const sentences = text.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 25);
    if (sentences.length >= 4) {
      const qs = [];
      for (let i = 0; i < 20; i++) {
        const fact = sentences[i % sentences.length].slice(0, 110);
        qs.push({
          q: `${i + 1}. Hujjat matniga ko‘ra quyidagi fikrlardan qaysi biri to‘g‘ri?`,
          opts: [
            fact,
            'Matnda bunday ilmiy qoida mavjud emas',
            'Bu jarayon faqat teskari natija beradi',
            'Yuqoridagi ma’lumotlar noto‘g‘ri'
          ],
          ans: 0,
          exp: `Yuklangan "${file.name}" faylidagi asl matn asosida tasdiqlangan.`
        });
      }
      activeQuiz = { topic: cleanTopic, questions: qs };
      currentQIndex = 0;
      userQuizAnswers = new Array(20).fill(null);
      renderAiPreviewList();
      switchTab('quiz');
      renderQuizQuestion();
      showToast(`"${file.name}" matnidan 20 ta savol tuzildi!`, 'success');
    } else {
      buildInstantTopicQuizAndLaunch(cleanTopic);
      showToast(`"${file.name}" mavzusi asosida 20 ta savol tuzildi!`, 'success');
    }
  };
  reader.readAsText(file);
}

function renderAiPreviewList() {
  const box = document.getElementById('ai-generated-preview-list');
  if (!box) return;
  box.innerHTML = activeQuiz.questions.map((item) => `
    <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-slate-700 text-xs">
      <div class="font-extrabold text-navy-900 dark:text-white">${item.q}</div>
      <div class="text-teal-600 font-bold mt-1">To‘g‘ri javob: ${item.opts[item.ans]}</div>
    </div>
  `).join('');
}

function renderQuizQuestion() {
  document.getElementById('quiz-topic-heading').textContent = `${activeQuiz.topic} (20 ta savol)`;
  document.getElementById('quiz-active-card').classList.remove('hidden');
  document.getElementById('quiz-result-summary').classList.add('hidden');

  const score = userQuizAnswers.reduce((acc, ans, idx) => acc + (ans === activeQuiz.questions[idx].ans ? 1 : 0), 0);
  document.getElementById('quiz-score-badge').textContent = score;

  // Pills
  const pillsBox = document.getElementById('quiz-number-pills');
  pillsBox.innerHTML = activeQuiz.questions.map((_, i) => {
    const answered = userQuizAnswers[i] !== null;
    const active = i === currentQIndex;
    let cls = 'w-8 h-8 rounded-xl text-xs font-extrabold transition ';
    if (active) cls += 'bg-teal-600 text-white ring-2 ring-teal-400';
    else if (answered) cls += 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40';
    else cls += 'bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-400';
    return `<button onclick="jumpToQuestion(${i})" class="${cls}">${i + 1}</button>`;
  }).join('');

  const qObj = activeQuiz.questions[currentQIndex];
  document.getElementById('quiz-question-text').textContent = qObj.q;

  const letters = ['A', 'B', 'C', 'D'];
  const chosen = userQuizAnswers[currentQIndex];
  const optsGrid = document.getElementById('quiz-options-grid');

  optsGrid.innerHTML = qObj.opts.map((opt, idx) => {
    let style = 'p-4 rounded-2xl border-2 text-left text-sm font-bold transition flex items-center gap-3 ';
    if (chosen === null) {
      style += 'bg-slate-50 dark:bg-navy-800 border-slate-200 dark:border-slate-700 hover:border-teal-500 cursor-pointer';
    } else if (idx === qObj.ans) {
      style += 'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200';
    } else if (idx === chosen) {
      style += 'bg-rose-500/15 border-rose-500 text-rose-800 dark:text-rose-200';
    } else {
      style += 'bg-slate-50 dark:bg-navy-800 border-slate-200 dark:border-slate-700 opacity-60';
    }
    return `
      <button onclick="selectQuizOption(${idx})" class="${style}">
        <span class="w-8 h-8 rounded-xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-extrabold text-xs shrink-0">${letters[idx]}</span>
        <span>${opt}</span>
      </button>
    `;
  }).join('');

  const expBox = document.getElementById('quiz-explanation-box');
  if (chosen !== null) {
    document.getElementById('quiz-explanation-text').textContent = qObj.exp;
    expBox.classList.remove('hidden');
  } else {
    expBox.classList.add('hidden');
  }
}

function selectQuizOption(optIdx) {
  userQuizAnswers[currentQIndex] = optIdx;
  renderQuizQuestion();
}

function jumpToQuestion(idx) {
  currentQIndex = idx;
  renderQuizQuestion();
}

function prevQuizQuestion() {
  if (currentQIndex > 0) {
    currentQIndex--;
    renderQuizQuestion();
  }
}

function nextQuizQuestion() {
  if (currentQIndex < activeQuiz.questions.length - 1) {
    currentQIndex++;
    renderQuizQuestion();
  } else {
    const score = userQuizAnswers.reduce((acc, ans, idx) => acc + (ans === activeQuiz.questions[idx].ans ? 1 : 0), 0);
    document.getElementById('quiz-active-card').classList.add('hidden');
    document.getElementById('quiz-result-summary').classList.remove('hidden');
    document.getElementById('quiz-final-score-text').textContent = `Siz 20 ta savoldan ${score} tasiga to‘g‘ri javob berdingiz!`;
  }
}

function restartQuiz() {
  currentQIndex = 0;
  userQuizAnswers = new Array(20).fill(null);
  renderQuizQuestion();
}
