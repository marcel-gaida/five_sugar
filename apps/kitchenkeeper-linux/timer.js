/**
 * KitchenKeeper: kitchen timers. Several can run at once, and they stay on screen in every part of the app.
 * A timer keeps the time it ends at, so it stays right when the window is in the background.
 */

let timers = []; // { id, name, endsAt, left: seconds while paused, rang, ringing }
let timerClock = null;
const RING_AGAIN = 5; // seconds
const RING_TIMES = 24;

let alarmSound = null;
function playAlarmSound() {
    try {
        alarmSound ||= new AudioContext();
        alarmSound.resume();
        // Three rising tones
        [[0, 523.25, 0.8], [0.25, 659.25, 0.8], [0.5, 783.99, 1.2]].forEach(([delay, tone, length]) => {
            const start = alarmSound.currentTime + delay;
            const sound = alarmSound.createOscillator();
            const volume = alarmSound.createGain();
            sound.type = 'sine';
            sound.frequency.value = tone;
            volume.gain.setValueAtTime(0.4, start);
            volume.gain.exponentialRampToValueAtTime(0.001, start + length);
            sound.connect(volume).connect(alarmSound.destination);
            sound.start(start);
            sound.stop(start + length);
        });
    } catch (e) {
        console.error('The timer could not play its sound:', e);
    }
}

function clockText(seconds) {
    const two = (n) => String(n).padStart(2, '0');
    const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = seconds % 60;
    return h ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

const timerLeft = (t) => t.left ?? Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000));
const isRinging = (t) => t.left === null && timerLeft(t) === 0;

const saveTimers = () => saveData({ timers: timers.map(({ id, name, endsAt, left }) => ({ id, name, endsAt, left })) });

/** Timers from before KitchenKeeper was closed. One that ended meanwhile shows "Done". */
function restoreTimers(saved) {
    if (!Array.isArray(saved)) return;
    const good = saved.filter(t => t && typeof t.name === 'string' && (t.endsAt > 0) && (t.left === null || t.left > 0));
    // Ended meanwhile: one sound is enough
    timers = [...good.map(t => ({ ...t, rang: t.left === null && t.endsAt <= Date.now() ? RING_TIMES - 1 : 0 })), ...timers];
    if (good.length) renderTimers();
}

function addTimer(seconds, name) {
    if (!(seconds > 0)) return;
    timers.push({ id: crypto.randomUUID(), name, endsAt: Date.now() + seconds * 1000, left: null, rang: 0 });
    saveTimers();
    showTimerForm(false);
    renderTimers();
}

/** The computer stays on while a timer runs, and the screen too while cooking. */
function updateAwake() {
    const running = timers.some(t => t.left === null && !isRinging(t));
    window.kvAPI.stayAwake(isCooking() ? 'screen' : running ? 'app' : '');
}

function tickTimers() {
    for (const t of timers) {
        const row = document.querySelector(`.timer-row[data-id="${t.id}"]`);
        if (!row) continue;
        row.querySelector('.timer-time').textContent = isRinging(t) ? 'Done' : clockText(timerLeft(t));
        if (!isRinging(t)) continue;
        if (!t.rang) { renderTimers(); window.kvAPI.windowControl('attention'); }
        const since = Math.floor((Date.now() - t.endsAt) / 1000);
        if (t.rang < RING_TIMES && since >= t.rang * RING_AGAIN) {
            t.rang = Math.floor(since / RING_AGAIN) + 1;
            playAlarmSound();
        }
    }
}

function changeTimer(t, change) {
    if (change === 'remove') timers = timers.filter(x => x !== t);
    else if (change === 'pause') {
        if (t.left === null) t.left = timerLeft(t);
        else { t.endsAt = Date.now() + t.left * 1000; t.left = null; }
    } else {
        const left = timerLeft(t) + 60;
        if (t.left === null) t.endsAt = Date.now() + left * 1000;
        else t.left = left;
        t.rang = 0;
    }
    saveTimers();
    renderTimers();
}

function renderTimers() {
    const list = document.getElementById('timer-list');
    list.innerHTML = '';
    for (const t of timers) {
        const row = document.createElement('div');
        const done = isRinging(t);
        row.className = 'timer-row' + (done ? ' done' : '');
        row.dataset.id = t.id;
        row.innerHTML = `
            <span class="timer-time">${done ? 'Done' : clockText(timerLeft(t))}</span>
            <span class="timer-name" title="${escapeHtml(t.name)}">${escapeHtml(t.name)}</span>
            ${done ? '' : `<button data-do="pause">${t.left === null ? 'Pause' : 'Go on'}</button>`}
            <button data-do="more" title="One minute more">+1 min</button>
            <button data-do="remove" title="Remove this timer" aria-label="Remove this timer">✕</button>`;
        row.querySelectorAll('button').forEach(b => { b.onclick = () => changeTimer(t, b.dataset.do); });
        list.appendChild(row);
    }
    showTimers();
    clearInterval(timerClock);
    timerClock = timers.some(t => t.left === null) ? setInterval(tickTimers, 250) : null;
    updateAwake();
}

function showTimers() {
    const form = !document.getElementById('timer-form').classList.contains('hidden');
    document.getElementById('timers').classList.toggle('hidden', !timers.length && !form);
}

function showTimerForm(open) {
    document.getElementById('timer-form').classList.toggle('hidden', !open);
    showTimers();
    if (open) document.getElementById('timer-minutes').select();
}

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('timer-form');
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const minutes = Number(document.getElementById('timer-minutes').value);
        addTimer(Math.round(minutes * 60), document.getElementById('timer-label').value.trim() || `${minutes} minute${minutes === 1 ? '' : 's'}`);
        document.getElementById('timer-label').value = '';
    });
    document.getElementById('btn-timer-cancel').addEventListener('click', () => showTimerForm(false));
    for (const id of ['btn-launch-timer', 'btn-cook-timer']) {
        document.getElementById(id).addEventListener('click', () => showTimerForm(form.classList.contains('hidden')));
    }
    updateAwake();
});
