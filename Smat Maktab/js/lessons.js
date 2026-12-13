// 6. LESSONS, INTERACTIVE SIMULATION CANVAS & LOCAL MEDIA
let simAnimFrame = null;

function startLessonCanvasSim(simType) {
  const canvas = document.getElementById('lesson-sim-canvas');
  const videoEl = document.getElementById('local-video-player');
  const pdfEl = document.getElementById('local-pdf-viewer');
  videoEl.classList.add('hidden');
  videoEl.pause();
  pdfEl.classList.add('hidden');
  canvas.classList.remove('hidden');

  if (simAnimFrame) cancelAnimationFrame(simAnimFrame);
  const ctx = canvas.getContext('2d');
  let t = 0;

  function draw() {
    canvas.width = canvas.parentElement.clientWidth || 720;
    canvas.height = canvas.parentElement.clientHeight || 405;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#09111e';
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = 'rgba(20, 184, 166, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    if (simType === 'waves') {
      ctx.strokeStyle = '#14b8a6';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 40; x < w - 40; x += 4) {
        const y = h / 2 + Math.sin(x * 0.02 + t * 0.06) * 70;
        if (x === 40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else if (simType === 'atoms') {
      const cx = w / 2, cy = h / 2;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill();
      for (let r = 0; r < 3; r++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((r * Math.PI) / 3);
        ctx.strokeStyle = 'rgba(20, 184, 166, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, 120, 42, 0, 0, Math.PI * 2); ctx.stroke();
        const ex = Math.cos(t * 0.05 + r * 2) * 120;
        const ey = Math.sin(t * 0.05 + r * 2) * 42;
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath(); ctx.arc(ex, ey, 7, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    } else {
      // Newton cart & inertia simulation
      const trackY = h * 0.68;
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(40, trackY); ctx.lineTo(w - 40, trackY); ctx.stroke();

      const cartX = 80 + ((t * 3.2) % Math.max(200, w - 240));
      ctx.fillStyle = '#0d9488';
      ctx.beginPath();
      ctx.roundRect(cartX, trackY - 54, 110, 42, 10);
      ctx.fill();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(cartX + 24, trackY - 8, 9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cartX + 86, trackY - 8, 9, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 14px Inter';
      ctx.fillText(`F = m · a  |  Tezlik: v = ${(2.4 + Math.sin(t * 0.03) * 0.4).toFixed(1)} m/s`, 45, 42);
    }

    t++;
    simAnimFrame = requestAnimationFrame(draw);
  }
  draw();
}

function openMaterialItem(idx) {
  const item = schoolLessons[idx];
  if (!item) return;
  document.getElementById('player-badge').textContent = `${item.class} • ${item.subject}`;
  document.getElementById('player-title').textContent = item.title;

  if (item.localVideoUrl) {
    if (simAnimFrame) cancelAnimationFrame(simAnimFrame);
    document.getElementById('lesson-sim-canvas').classList.add('hidden');
    document.getElementById('local-pdf-viewer').classList.add('hidden');
    const v = document.getElementById('local-video-player');
    v.src = item.localVideoUrl;
    v.classList.remove('hidden');
    v.play().catch(() => {});
  } else if (item.localPdfUrl) {
    if (simAnimFrame) cancelAnimationFrame(simAnimFrame);
    document.getElementById('lesson-sim-canvas').classList.add('hidden');
    document.getElementById('local-video-player').classList.add('hidden');
    const p = document.getElementById('local-pdf-viewer');
    p.src = item.localPdfUrl;
    p.classList.remove('hidden');
  } else {
    startLessonCanvasSim(item.id || 'newton');
  }
}

function handleLocalMediaUpload(e, kind) {
  const file = e.target.files?.[0];
  if (!file) return;
  const blobUrl = URL.createObjectURL(file);
  schoolLessons.unshift({
    id: 'local',
    class: '8-B',
    time: 'Hozir',
    subject: kind === 'video' ? 'Yuklangan Video' : 'PDF Qo‘llanma',
    title: file.name,
    duration: kind === 'video' ? 'MP4 Video' : 'PDF Hujjat',
    localVideoUrl: kind === 'video' ? blobUrl : null,
    localPdfUrl: kind === 'pdf' ? blobUrl : null
  });
  renderAllLessonsUI();
  openMaterialItem(0);
  showToast(`${file.name} muvaffaqiyatli yuklandi!`, 'success');
}

function renderAllLessonsUI() {
  const schedGrid = document.getElementById('dashboard-schedule-grid');
  const matList = document.getElementById('lessons-materials-list');

  schedGrid.innerHTML = schoolLessons.slice(0, 6).map((l, idx) => `
    <div onclick="switchTab('lessons'); openMaterialItem(${idx})" class="bg-white dark:bg-navy-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 hover:border-teal-500 cursor-pointer shadow-sm transition group">
      <div class="flex items-center justify-between mb-3">
        <span class="px-3 py-1 rounded-xl bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 font-extrabold text-xs">${l.class}</span>
        <span class="text-xs font-bold text-slate-400">${l.time}</span>
      </div>
      <div class="text-xs font-extrabold text-teal-600 uppercase">${l.subject}</div>
      <h4 class="font-display font-extrabold text-base mt-1 group-hover:text-teal-600 transition">${l.title}</h4>
      <div class="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-slate-500">
        <span>${l.duration}</span>
        <span class="text-teal-600">Ochish →</span>
      </div>
    </div>
  `).join('');

  matList.innerHTML = schoolLessons.map((l, idx) => `
    <div onclick="openMaterialItem(${idx})" class="p-3.5 rounded-2xl bg-slate-50 dark:bg-navy-800 hover:bg-teal-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 cursor-pointer transition">
      <div class="flex items-center justify-between text-xs font-extrabold text-teal-600">
        <span>${l.class} • ${l.subject}</span>
        <span>${l.time}</span>
      </div>
      <div class="text-sm font-bold mt-1">${l.title}</div>
    </div>
  `).join('');
}
