// ======================= Pomodoro Island =======================
const DEFAULTS = { focus: 25, short: 5, long: 15, interval: 4 };
const STORE_KEY = "pomodoro-island-cfg";

const CIRC = 94.25; // 2 * PI * 15

// ---- element refs ----
const island   = document.getElementById("island");
const labelEl  = document.getElementById("label");
const timeEl   = document.getElementById("time");
const dotsEl   = document.getElementById("dots");
const ringFg   = document.querySelector(".ring-fg");
const faceEl   = document.getElementById("face");
const toggleBtn= document.getElementById("toggle");
const toggleIc = document.getElementById("toggle-icon");
const resetBtn = document.getElementById("reset");
const skipBtn  = document.getElementById("skip");
const gearBtn  = document.getElementById("gear");
const closeBtn = document.getElementById("close");
const settings = document.getElementById("settings");
const saveBtn  = document.getElementById("save");
const cancelBtn= document.getElementById("cancel");
const inFocus  = document.getElementById("in-focus");
const inShort  = document.getElementById("in-short");
const inLong   = document.getElementById("in-long");
const inInterval = document.getElementById("in-interval");

const ICON_PLAY = "▶"; // ▶
const ICON_PAUSE= "❙❙"; // ❚❚ (dua bar)

// ---- state ----
let cfg = loadConfig();
let phase = "focus";       // focus | short | long
let total = cfg.focus * 60;
let remaining = total;
let running = false;
let endAt = 0;             // jam (ms) saat sesi berakhir; dihitung dari jam asli agar tahan sleep
let ticker = null;
let completed = 0;         // jumlah sesi fokus selesai dalam siklus
let audioCtx = null;

// ======================= Konfigurasi =======================
function loadConfig() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return Object.assign({}, DEFAULTS, JSON.parse(raw));
  } catch (e) {}
  return Object.assign({}, DEFAULTS);
}
function saveConfig() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); } catch (e) {}
}

// ======================= Statistik =======================
// Per hari: { "YYYY-MM-DD": { s: jumlah sesi fokus selesai, m: menit fokus } }
const STATS_KEY = "pomodoro-island-stats";
let stats = {};
try { stats = JSON.parse(localStorage.getItem(STATS_KEY)) || {}; } catch (e) {}

const dayKey = (d) => d.toLocaleDateString("sv-SE"); // tanggal lokal, format YYYY-MM-DD

function recordFocus(minutes) {
  const k = dayKey(new Date());
  const d = stats[k] || (stats[k] = { s: 0, m: 0 });
  d.s++;
  d.m += minutes;
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch (e) {}
  updateMood();
}

// Streak = hari berturut-turut dengan >= 1 sesi fokus. Hari ini belum ada sesi tidak memutus streak.
function streaks(days, today) {
  const d = new Date(today);
  if (!days[dayKey(d)]) d.setDate(d.getDate() - 1);
  let cur = 0;
  while (days[dayKey(d)]) { cur++; d.setDate(d.getDate() - 1); }
  let best = 0, run = 0, prev = null;
  for (const k of Object.keys(days).sort()) {
    const t = Date.parse(k); // UTC tengah malam, jadi selisih antar hari selalu tepat 1 hari
    run = prev !== null && t - prev === 864e5 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return { cur, best };
}

const fmtMin = (m) => (m < 60 ? m + " mnt" : Math.floor(m / 60) + "j " + (m % 60) + "m");

// ======================= Maskot: ekspresi ikut streak =======================
// viewBox 24x24 pada telur (badan: cx 12, cy 13). Di dalam pill maskot hanya
// 15-22px, jadi tiap tingkat dibedakan oleh berat tinta -- bukan lengkung halus:
// makin panjang streak, makin banyak "isi" pada wajah.
const EYES_DOT   = '<circle class="pupil" cx="8.6" cy="12.1" r="1.15"/><circle class="pupil" cx="15.4" cy="12.1" r="1.15"/>';
const EYES_SHUT  = '<path class="eye" d="M7.4 11.9 Q9 13.7 10.6 11.9"/><path class="eye" d="M13.4 11.9 Q15 13.7 16.6 11.9"/>';
const EYES_ARCH  = '<path class="eye" d="M7.4 12.9 Q9 11.1 10.6 12.9"/><path class="eye" d="M13.4 12.9 Q15 11.1 16.6 12.9"/>';
const sparkEye = (x) =>
  `<path class="spark" d="M${x} 9.8 Q${x} 12.1 ${x - 2.3} 12.1 Q${x} 12.1 ${x} 14.4 Q${x} 12.1 ${x + 2.3} 12.1 Q${x} 12.1 ${x} 9.8Z"/>`;

// Diurutkan dari streak tertinggi; dipilih dengan find() pertama yang cocok.
const MOODS = [
  { name: "legend", min: 30, face: sparkEye(8.6) + sparkEye(15.4) + '<path class="grin" d="M8.9 15 Q12 18.6 15.1 15Z"/>' },
  { name: "proud",  min: 7,  face: EYES_ARCH + '<path class="grin" d="M9.4 15.1 Q12 18 14.6 15.1Z"/>' },
  { name: "happy",  min: 3,  face: EYES_DOT + '<path class="grin" d="M10 15.3 Q12 17.5 14 15.3Z"/>' },
  { name: "calm",   min: 1,  face: EYES_DOT + '<path class="mouth" d="M10.4 15.4 Q12 16.9 13.6 15.4"/>' },
  { name: "sad",    min: 0,  face: EYES_DOT + '<path class="mouth" d="M10.2 16.5 Q12 14.8 13.8 16.5"/>' },
];
// Belum pernah fokus sama sekali: maskot masih tidur, bukan sedih.
const MOOD_SLEEP = { name: "sleep", face: EYES_SHUT + '<path class="mouth" d="M11 15.6 Q12 16.4 13 15.6"/>' };

function updateMood() {
  const cur = streaks(stats, new Date()).cur;
  const m = Object.keys(stats).length === 0 ? MOOD_SLEEP : MOODS.find((x) => cur >= x.min);
  faceEl.innerHTML = m.face;
  island.dataset.mood = m.name;
}

// ======================= Timer =======================
function phaseSeconds(p) {
  if (p === "short") return cfg.short * 60;
  if (p === "long")  return cfg.long * 60;
  return cfg.focus * 60;
}
function phaseLabel(p) {
  if (p === "short") return "Istirahat";
  if (p === "long")  return "Istirahat Panjang";
  return "Fokus";
}

function setPhase(p, autostart) {
  phase = p;
  total = phaseSeconds(p);
  remaining = total;
  island.classList.remove("phase-focus", "phase-short", "phase-long");
  island.classList.add("phase-" + p);
  labelEl.textContent = phaseLabel(p);
  render();
  if (autostart) start(); else stop();
}

function render() {
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  timeEl.textContent =
    String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  const progress = total > 0 ? (total - remaining) / total : 0;
  ringFg.style.strokeDashoffset = String(CIRC * (1 - progress));
  renderDots();
}

function renderDots() {
  const n = Math.max(1, cfg.interval);
  let html = "";
  for (let i = 0; i < n; i++) {
    html += '<i class="' + (i < (completed % n) ? "done" : "") + '"></i>';
  }
  dotsEl.innerHTML = html;
}

function tick() {
  remaining = Math.max(0, Math.round((endAt - Date.now()) / 1000));
  render();
  if (remaining <= 0) {
    clearInterval(ticker);
    ticker = null;
    running = false;
    onComplete();
  }
}

function start() {
  if (running) return;
  ensureAudio();
  running = true;
  endAt = Date.now() + remaining * 1000;
  island.dataset.state = "running";
  toggleIc.textContent = ICON_PAUSE;
  if (!ticker) ticker = setInterval(tick, 250);
}

function stop() {
  running = false;
  island.dataset.state = "idle";
  toggleIc.textContent = ICON_PLAY;
  if (ticker) { clearInterval(ticker); ticker = null; }
}

function toggle() { running ? stop() : start(); }

function resetCurrent() {
  stop();
  remaining = total;
  render();
}

// Transisi otomatis saat sesi selesai
function onComplete() {
  flash();
  if (phase === "focus") {
    completed++;
    recordFocus(Math.round(total / 60));
    const longTime = cfg.interval > 0 && completed % cfg.interval === 0;
    const next = longTime ? "long" : "short";
    chime("break");
    notify("Waktunya istirahat!", "Sesi fokus selesai. " + phaseLabel(next) + ".");
    setPhase(next, true);           // istirahat mulai otomatis (+ efek expand)
  } else {
    chime("focus");
    notify("Kembali fokus", "Istirahat selesai. Siap untuk sesi berikutnya?");
    setPhase("focus", false);       // sesi fokus menunggu kamu tekan play
  }
}

// Lewati sesi saat ini
function skip() {
  stop();
  if (phase === "focus") {
    completed++;
    const longTime = cfg.interval > 0 && completed % cfg.interval === 0;
    setPhase(longTime ? "long" : "short", false);
  } else {
    setPhase("focus", false);
  }
}

// ======================= Efek & suara =======================
function flash() {
  island.classList.add("flash");
  setTimeout(() => island.classList.remove("flash"), 1100);
}

function ensureAudio() {
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (e) {}
}

function chime(kind) {
  ensureAudio();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  // naik untuk mulai fokus, turun-lembut untuk istirahat
  const notes = kind === "break" ? [659.25, 523.25, 440.0] : [523.25, 659.25, 783.99];
  notes.forEach((f, i) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = f;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const t = now + i * 0.17;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.28, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    osc.start(t);
    osc.stop(t + 0.6);
  });
}

function notify(title, body) {
  if (tauri) tauri.core.invoke("notify", { title, body }).catch(() => {});
}

// ======================= Pengaturan UI =======================
function openSettings() {
  inFocus.value = cfg.focus;
  inShort.value = cfg.short;
  inLong.value = cfg.long;
  inInterval.value = cfg.interval;
  island.classList.add("settings-open");
}
function closeSettings() { island.classList.remove("settings-open"); updateCompact(); }

function openStats() {
  const today = stats[dayKey(new Date())] || { s: 0, m: 0 };
  const all = Object.values(stats);
  const { cur, best } = streaks(stats, new Date());
  document.getElementById("st-today").textContent = fmtMin(today.m);
  document.getElementById("st-sessions").textContent = today.s;
  document.getElementById("st-streak").textContent = cur + " hari";
  document.getElementById("st-best").textContent = best;
  document.getElementById("st-total").textContent = fmtMin(all.reduce((a, d) => a + d.m, 0));
  document.getElementById("st-total-sub").textContent = "Total · " + all.reduce((a, d) => a + d.s, 0) + " sesi";
  island.classList.add("stats-open");
}
function closeStats() { island.classList.remove("stats-open"); updateCompact(); }

function clampInt(v, min, max, fallback) {
  v = parseInt(v, 10);
  if (isNaN(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function applySettings() {
  cfg.focus    = clampInt(inFocus.value, 1, 180, DEFAULTS.focus);
  cfg.short    = clampInt(inShort.value, 1, 60, DEFAULTS.short);
  cfg.long     = clampInt(inLong.value, 1, 120, DEFAULTS.long);
  cfg.interval = clampInt(inInterval.value, 1, 12, DEFAULTS.interval);
  saveConfig();
  closeSettings();
  // segarkan fase saat ini bila sedang tidak berjalan
  const wasRunning = running;
  stop();
  total = phaseSeconds(phase);
  if (!wasRunning) remaining = total;
  else remaining = Math.min(remaining, total);
  render();
  if (wasRunning) start();
}

// ======================= Klik-tembus (click-through) =======================
// Aktifkan event mouse hanya saat kursor di atas pill; selebihnya tembus.
// Sekaligus: pill ringkas saat tidak di-hover, normal saat di-hover.
const tauri = window.__TAURI__; // undefined saat dibuka di browser biasa (preview UI)
const win = tauri && tauri.window.getCurrentWindow();

let hovered = null;
function updateCompact() {
  const panelOpen = island.classList.contains("settings-open") || island.classList.contains("stats-open");
  island.classList.toggle("compact", !hovered && !panelOpen);
}
function hoverAt(x, y) {
  const el = document.elementFromPoint(x, y);
  const over = !!(el && el.closest("#island"));
  if (over === hovered) return; // kirim IPC hanya saat status berubah
  hovered = over;
  updateCompact();
  if (win) win.setIgnoreCursorEvents(!over);
}
// Preview di browser: cukup mousemove
window.addEventListener("mousemove", (e) => { if (!win) hoverAt(e.clientX, e.clientY); });
// Tauri: saat klik-tembus aktif, halaman tidak menerima mousemove sama sekali,
// jadi posisi kursor global dipolling lalu dikonversi ke koordinat halaman.
if (win) {
  setInterval(async () => {
    let w;
    try {
      const [c, pos] = await Promise.all([tauri.window.cursorPosition(), win.outerPosition()]);
      w = pos;
      const dpr = window.devicePixelRatio || 1;
      hoverAt((c.x - w.x) / dpr, (c.y - w.y) / dpr);
    } catch (e) {
      // Jangan biarkan status hover membeku: tanpa ini pill terkunci memanjang
      // kalau satu polling gagal tepat setelah digeser.
      hoverAt(-1, -1);
      return;
    }
    watchDragEnd(w);
  }, 80);
}

// Geser pill (pengganti -webkit-app-region: drag yang tidak ada di Tauri)
island.addEventListener("mousedown", (e) => {
  if (win && e.button === 0 && !e.target.closest("button, input, .settings")) {
    dragging = true;
    win.startDragging();
  }
});

// ======================= Tempel ke tepi layar =======================
// Jendela jauh lebih besar dari pill (ada ruang untuk melebar saat hover dan
// untuk panel pengaturan). Karena itu yang ditempelkan ke tepi adalah jendela
// secara utuh, lalu pill digeser ke sisi tempat ia dipasang lewat kelas
// "dock-*" di body -- supaya pill selalu melebar menjauhi tepi, tidak terpotong.
const SNAP = 72; // px CSS: sedekat apa jendela dilepas agar dianggap menempel

function dockWindow(x, y, w, h, area, dpr) {
  const [ax, ay, aw, ah] = area;
  const snap = SNAP * dpr;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  let dockX = "", dockY = "";
  if (x < ax + snap) { x = ax; dockX = "left"; }
  else if (x + w > ax + aw - snap) { x = ax + aw - w; dockX = "right"; }
  else x = clamp(x, ax, ax + aw - w);
  if (y < ay + snap) y = ay; // atas: tidak perlu kelas, pill memang di atas jendela
  else if (y + h > ay + ah - snap) { y = ay + ah - h; dockY = "bottom"; }
  else y = clamp(y, ay, ay + ah - h);
  return { x, y, dockX, dockY };
}

async function snapToEdge() {
  try {
    const area = await tauri.core.invoke("work_area");
    if (!area) return;
    const [pos, size] = await Promise.all([win.outerPosition(), win.outerSize()]);
    const dpr = window.devicePixelRatio || 1;
    const d = dockWindow(pos.x, pos.y, size.width, size.height, area, dpr);
    document.body.classList.toggle("dock-left", d.dockX === "left");
    document.body.classList.toggle("dock-right", d.dockX === "right");
    document.body.classList.toggle("dock-bottom", d.dockY === "bottom");
    if (d.x !== pos.x || d.y !== pos.y) {
      // PhysicalPosition ada di namespace "dpi", bukan "window"
      await win.setPosition(new tauri.dpi.PhysicalPosition(Math.round(d.x), Math.round(d.y)));
    }
  } catch (e) {
    console.error("snapToEdge gagal:", e); // tanpa ini kegagalan snap tidak terlihat sama sekali
  }
}

// Windows tidak memberi tahu kapan drag selesai, jadi dianggap selesai saat
// posisi jendela berhenti berubah selama 5 polling (~400 ms).
let dragging = false, lastPos = "", stillFor = 0;
function watchDragEnd(w) {
  if (!dragging) return;
  const key = w.x + "," + w.y;
  if (key !== lastPos) { lastPos = key; stillFor = 0; return; }
  if (++stillFor >= 5) { dragging = false; stillFor = 0; snapToEdge(); }
}

// ======================= Event =======================
toggleBtn.addEventListener("click", toggle);
resetBtn.addEventListener("click", resetCurrent);
skipBtn.addEventListener("click", skip);
gearBtn.addEventListener("click", openSettings);
document.getElementById("stats-btn").addEventListener("click", openStats);
document.getElementById("stats-close").addEventListener("click", closeStats);
cancelBtn.addEventListener("click", closeSettings);
saveBtn.addEventListener("click", applySettings);
closeBtn.addEventListener("click", () => { if (win) win.destroy(); });

// Enter di input = simpan
[inFocus, inShort, inLong, inInterval].forEach((inp) =>
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") applySettings(); })
);

// ======================= Init =======================
setPhase("focus", false);
updateMood();
