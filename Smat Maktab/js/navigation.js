// 5. NAVIGATION, THEME & PROFILE
function switchTab(tabId) {
  document.querySelectorAll('.tab-section').forEach(s => s.classList.add('hidden'));
  const target = document.getElementById(`tab-${tabId}`);
  if (target) target.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.className = 'nav-btn flex items-center gap-3 px-4 py-3 rounded-2xl text-slate-300 hover:bg-navy-800 font-semibold text-sm transition text-left';
  });
  const activeBtn = document.getElementById(`nav-${tabId}`);
  if (activeBtn) {
    activeBtn.className = 'nav-btn flex items-center gap-3 px-4 py-3 rounded-2xl bg-teal-600 text-white font-bold text-sm transition text-left';
  }

  document.querySelectorAll('.mnav-btn').forEach(btn => {
    btn.className = 'mnav-btn flex flex-col items-center justify-center py-1.5 px-2 rounded-xl text-slate-400 font-semibold text-[10px] gap-1 min-w-[54px]';
  });
  const activeMobileBtn = document.getElementById(`mnav-${tabId}`);
  if (activeMobileBtn) {
    activeMobileBtn.className = 'mnav-btn flex flex-col items-center justify-center py-1.5 px-2 rounded-xl text-teal-400 font-extrabold text-[10px] gap-1 min-w-[54px]';
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleDarkMode() {
  const isDark = document.documentElement.classList.toggle('dark');
  const icon = document.getElementById('theme-icon');
  icon.className = isDark ? 'fa-solid fa-sun text-sm' : 'fa-solid fa-moon text-sm';
}

function syncTeacherProfileUI() {
  document.getElementById('header-teacher-name').textContent = currentTeacher.name;
  document.getElementById('header-school-info').textContent = `${currentTeacher.school} • ${currentTeacher.subject}`;
  document.getElementById('header-avatar-img').src = currentTeacher.avatar;
  document.getElementById('profile-page-avatar').src = currentTeacher.avatar;
  document.getElementById('prof-name').value = currentTeacher.name;
  document.getElementById('prof-school').value = currentTeacher.school;
  document.getElementById('prof-subject').value = currentTeacher.subject;
  document.getElementById('prof-category').value = currentTeacher.category;
}

function updateProfilePhoto(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    currentTeacher.avatar = reader.result;
    syncTeacherProfileUI();
    showToast('Profil rasmi yangilandi!', 'success');
  };
  reader.readAsDataURL(file);
}

function saveTeacherProfile(e) {
  e.preventDefault();
  currentTeacher.name = document.getElementById('prof-name').value.trim();
  currentTeacher.school = document.getElementById('prof-school').value.trim();
  currentTeacher.subject = document.getElementById('prof-subject').value.trim();
  currentTeacher.category = document.getElementById('prof-category').value.trim();
  syncTeacherProfileUI();
  updateAiGreetingBanner();
  showToast('O‘qituvchi profili saqlandi!', 'success');
}
