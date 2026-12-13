// 2. TOAST & BELL SOUND
function showToast(msg, type = 'info') {
  const box = document.getElementById('toast-container');
  const el = document.createElement('div');
  const bg = type === 'success' ? 'bg-teal-600 text-white' : type === 'error' ? 'bg-rose-600 text-white' : 'bg-navy-900 text-white border border-slate-700';
  el.className = `pointer-events-auto px-4 py-3 rounded-2xl shadow-xl text-xs font-extrabold flex items-center gap-2.5 animate-fade-up ${bg}`;
  el.innerHTML = `<i class="fa-solid fa-circle-info"></i><span>${msg}</span>`;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function playBellChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(587.33, ctx.currentTime + 0.5);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
  } catch (e) {}
}

function triggerFiveMinAlert() {
  playBellChime();
  showToast('Diqqat! Keyingi dars (8-B Fizika) boshlanishiga 5 daqiqa qoldi!', 'success');
  speakText('Diqqat! Keyingi dars boshlanishiga besh daqiqa qoldi.');
}
