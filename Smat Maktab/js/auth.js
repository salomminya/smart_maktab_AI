// 3. AUTHENTICATION & SECRET ADMIN PANEL
function switchAuthTab(tab) {
  const isReg = tab === 'register';
  document.getElementById('form-register').classList.toggle('hidden', !isReg);
  document.getElementById('form-login').classList.toggle('hidden', isReg);
  document.getElementById('auth-tab-register').className = isReg
    ? 'flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold bg-white dark:bg-navy-900 text-navy-900 dark:text-white shadow-sm transition'
    : 'flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 transition';
  document.getElementById('auth-tab-login').className = !isReg
    ? 'flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold bg-white dark:bg-navy-900 text-navy-900 dark:text-white shadow-sm transition'
    : 'flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 transition';
}

function previewRegAvatar(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    currentTeacher.avatar = reader.result;
    const img = document.getElementById('reg-avatar-preview');
    img.src = reader.result;
    img.classList.remove('hidden');
    document.getElementById('reg-avatar-icon').classList.add('hidden');
  };
  reader.readAsDataURL(file);
}

function handleTeacherRegister(e) {
  e.preventDefault();
  currentTeacher.name = document.getElementById('reg-name').value.trim();
  currentTeacher.school = document.getElementById('reg-school').value.trim();
  currentTeacher.subject = document.getElementById('reg-subject').value.trim();
  currentTeacher.email = document.getElementById('reg-email').value.trim();
  if (!currentTeacher.avatar.startsWith('data:')) {
    currentTeacher.avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(currentTeacher.name)}&background=0d9488&color=fff&bold=true`;
  }
  registeredTeachers.push({
    name: currentTeacher.name,
    school: currentTeacher.school,
    subject: currentTeacher.subject,
    email: currentTeacher.email
  });
  enterMainWorkspace();
}

function handleTeacherLogin(e) {
  e.preventDefault();
  const emailVal = document.getElementById('login-email').value.trim();
  if (emailVal === 'admin_portal_unlock') {
    openSecretAdminOverlay();
    return;
  }
  if (emailVal) currentTeacher.email = emailVal;
  enterMainWorkspace();
}

function quickDemoTeacherLogin() {
  enterMainWorkspace();
}

function enterMainWorkspace() {
  document.getElementById('auth-gate').classList.add('hidden');
  document.getElementById('main-app-shell').classList.remove('hidden');
  syncTeacherProfileUI();
  updateAiGreetingBanner();
  renderAllLessonsUI();
  renderQuizQuestion();
  renderAiPreviewList();
  startLessonCanvasSim('newton');
  speakWelcomeGreeting();
}

function logoutToAuthGate() {
  stopActiveAudioPlayback();
  document.getElementById('main-app-shell').classList.add('hidden');
  document.getElementById('ai-assistant-drawer').classList.add('hidden');
  resetAiChatHistory();
  document.getElementById('auth-gate').classList.remove('hidden');
}

// Secret Admin Triggers
function handleSecretLogoClick() {
  logoClickCount++;
  clearTimeout(logoClickTimer);
  logoClickTimer = setTimeout(() => { logoClickCount = 0; }, 2500);
  if (logoClickCount >= 6) {
    logoClickCount = 0;
    openSecretAdminOverlay();
  }
}

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && (e.key === 'K' || e.key === 'k')) {
    e.preventDefault();
    openSecretAdminOverlay();
  }
});

function openSecretAdminOverlay() {
  document.getElementById('secret-admin-modal').classList.remove('hidden');
}

function closeSecretAdminOverlay() {
  document.getElementById('secret-admin-modal').classList.add('hidden');
}

function verifySecretAdminCredentials(e) {
  e.preventDefault();
  const u = document.getElementById('admin-login-input').value.trim();
  const p = document.getElementById('admin-pass-input').value.trim();
  if (u === ADMIN_LOGIN && p === ADMIN_PASS) {
    closeSecretAdminOverlay();
    document.getElementById('admin-control-center').classList.remove('hidden');
    renderAdminLessonsTable();
    renderAdminTeachersList();
    showToast('Admin Boshqaruv Markaziga xush kelibsiz!', 'success');
  } else {
    showToast('Login yoki parol noto‘g‘ri!', 'error');
  }
}

function exitAdminControlCenter() {
  document.getElementById('admin-control-center').classList.add('hidden');
}

function adminAddNewLesson(e) {
  e.preventDefault();
  const cls = document.getElementById('adm-lesson-class').value.trim().toUpperCase();
  const time = document.getElementById('adm-lesson-time').value.trim();
  const subject = document.getElementById('adm-lesson-subject').value.trim();
  const topic = document.getElementById('adm-lesson-topic').value.trim();

  schoolLessons.unshift({
    id: 'newton',
    class: cls,
    time: time,
    subject: subject,
    title: topic,
    duration: `${time} • Yangi dars`
  });
  renderAllLessonsUI();
  renderAdminLessonsTable();
  e.target.reset();
  showToast(`${cls} sinfi uchun yangi dars qo‘shildi!`, 'success');
}

function adminDeleteLesson(idx) {
  schoolLessons.splice(idx, 1);
  renderAllLessonsUI();
  renderAdminLessonsTable();
  showToast('Dars o‘chirildi', 'info');
}

function renderAdminLessonsTable() {
  const box = document.getElementById('admin-lessons-table');
  box.innerHTML = schoolLessons.map((l, idx) => `
    <div class="p-3 rounded-2xl bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
      <div>
        <span class="text-xs font-extrabold text-teal-600">${l.class} • ${l.subject} (${l.time})</span>
        <div class="text-sm font-bold">${l.title}</div>
      </div>
      <button onclick="adminDeleteLesson(${idx})" class="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 hover:bg-rose-600 hover:text-white flex items-center justify-center transition">
        <i class="fa-solid fa-trash text-xs"></i>
      </button>
    </div>
  `).join('');
}

function renderAdminTeachersList() {
  const box = document.getElementById('admin-teachers-list');
  box.innerHTML = registeredTeachers.map(t => `
    <div class="p-3 rounded-2xl bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-bold">
      <span>${t.name} (${t.school})</span>
      <span class="text-teal-600">${t.subject}</span>
    </div>
  `).join('');
}
