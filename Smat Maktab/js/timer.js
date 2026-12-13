// 8. LIVE 5-MINUTE COUNTDOWN TIMER
let countdownSeconds = 299;
setInterval(() => {
  if (countdownSeconds > 0) countdownSeconds--;
  const m = String(Math.floor(countdownSeconds / 60)).padStart(2, '0');
  const s = String(countdownSeconds % 60).padStart(2, '0');
  const el = document.getElementById('countdown-display');
  if (el) el.textContent = `${m}:${s}`;
}, 1000);
