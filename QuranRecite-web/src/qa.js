// Ask a Mufti, shared by the app (askers) and the Mufti desk (muftis and the admin): the server calls, uploading a
// file, recording a voice note, showing a question's conversation, and the box for writing a message with a voice
// note and files. Questions and answers are written and recorded by people; the app never writes or summarises one.
import { api } from './account.js';
import { PUSH_URL } from './push.js';
import { icon, setIcon } from './icons.js';

export const MADHHABS = [['any', 'No preference'], ['hanafi', 'Hanafi'], ['shafii', 'Shafi‘i'], ['maliki', 'Maliki'], ['hanbali', 'Hanbali'], ['ahlehadith', 'Ahl-e-Hadith']];
export const LANGS = [['en', 'English'], ['ur', 'اردو Urdu'], ['ar', 'العربية Arabic'], ['hi', 'हिन्दी Hindi'], ['bn', 'বাংলা Bengali']];
export const CHECKS = [['identity', 'Identity checked'], ['certificate', 'Ifta certificate checked'], ['reference', 'Reference checked']];
export const madhhabName = (id) => MADHHABS.find(([k]) => k === id)?.[1] ?? 'No preference';
export const langName = (id) => LANGS.find(([k]) => k === id)?.[1] ?? id;
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_FILES = 5;
export const MAX_RECORD_S = 300;
export const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,application/pdf,audio/*';

/** How a question stands, for the asker (or a mufti). */
export function statusOf(q, role = 'asker') {
  if (q.status === 'closed') return { label: 'Closed', tone: 'muted' };
  if (role === 'asker') {
    if (q.status === 'answered') return { label: q.unread ? 'New answer' : 'Answered', tone: q.unread ? 'new' : 'done' };
    if (q.status === 'taken') return { label: q.answered ? 'Follow-up sent' : 'A mufti is answering', tone: 'busy' };
    return { label: 'Waiting for a mufti', tone: 'wait' };
  }
  if (q.status === 'answered') return { label: q.muftiUnread ? 'New follow-up' : 'Answered', tone: q.muftiUnread ? 'new' : 'done' };
  if (q.status === 'taken') return { label: q.muftiUnread ? 'New follow-up' : 'To answer', tone: q.muftiUnread ? 'new' : 'busy' };
  return { label: 'Open', tone: 'wait' };
}
export const when = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
export const sizeText = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
/** Checks a file before upload: its kind and size. Returns a problem, or ''. */
export function fileProblem(f) {
  const type = (f.type || '').toLowerCase();
  if (!/^(image\/(jpeg|png|webp|heic)|application\/pdf|audio\/)/.test(type)) return `${f.name}: only photos, PDFs and voice notes can be attached`;
  if (f.size > MAX_BYTES) return `${f.name} is ${sizeText(f.size)}; 10 MB at most`;
  return '';
}

// ---- The server ----
export const qa = {
  me: () => api('/qa/me'),
  muftis: () => api('/qa/muftis'),
  shared: () => api('/qa/shared'),
  mine: () => api('/qa/mine'),
  inbox: () => api('/qa/inbox'),
  question: (id) => api(`/qa/questions/${id}`),
  ask: (q) => api('/qa/questions', { method: 'POST', body: q }),
  reply: (id, m) => api(`/qa/questions/${id}/reply`, { method: 'POST', body: m }),
  take: (id) => api(`/qa/questions/${id}/take`, { method: 'POST', body: {} }),
  release: (id) => api(`/qa/questions/${id}/release`, { method: 'POST', body: {} }),
  share: (id, share) => api(`/qa/questions/${id}/share`, { method: 'POST', body: { share } }),
  close: (id) => api(`/qa/questions/${id}/close`, { method: 'POST', body: {} }),
  remove: (id) => api(`/qa/questions/${id}`, { method: 'DELETE' }),
  assign: (id, mufti) => api(`/qa/questions/${id}/assign`, { method: 'POST', body: { mufti } }),
  adminMuftis: () => api('/admin/muftis'),
  addMufti: (m) => api('/admin/muftis', { method: 'POST', body: m }),
  editMufti: (uid, m) => api(`/admin/muftis/${uid}`, { method: 'PUT', body: m }),
  newPassword: (uid) => api(`/admin/muftis/${uid}/password`, { method: 'POST', body: {} }),
  allQuestions: (status = '') => api(`/admin/questions${status ? `?status=${status}` : ''}`),
  users: (q = '', offset = 0) => api(`/admin/users?q=${encodeURIComponent(q)}&offset=${offset}`),
  exportUser: (uid) => api(`/admin/users/${uid}`),
  disableUser: (uid, disabled) => api(`/admin/users/${uid}/disable`, { method: 'POST', body: { disabled } }),
  staff: () => api('/admin/staff'),
  addStaff: (m) => api('/admin/staff', { method: 'POST', body: m }),
  editStaff: (uid, m) => api(`/admin/staff/${uid}`, { method: 'PUT', body: m }),
  removeStaff: (uid) => api(`/admin/staff/${uid}`, { method: 'DELETE' }),
  history: ({ before = 0, kind = '', who = '' } = {}) => api(`/admin/history?before=${before}&kind=${kind}&who=${encodeURIComponent(who)}`),
  backups: () => api('/admin/backups'),
  backupNow: () => api('/admin/backups', { method: 'POST', body: {} }),
  restore: (name) => api('/admin/backups/restore', { method: 'POST', body: { name, confirm: 'RESTORE' } }),
  /** A backup file, as a Blob (the request needs the session, so it is not a plain link). */
  backupFile: async (name) => {
    let session = null;
    try { session = JSON.parse(localStorage.getItem('session') ?? 'null'); } catch { /* none */ }
    const res = await fetch(`${PUSH_URL}/admin/backups/file?name=${encodeURIComponent(name)}`, { headers: session ? { authorization: `Bearer ${session}` } : {} });
    if (!res.ok) throw new Error('the backup could not be downloaded');
    return res.blob();
  },
};
/** Saves a Blob as a file on this device. */
export function saveFile(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
/** Uploads a file (or a recorded Blob), with progress. Resolves with { key, name, type, kind, size }. */
export function upload(file, name, onProgress, path = '/qa/upload') {
  return new Promise((resolve, reject) => {
    let session = null;
    try { session = JSON.parse(localStorage.getItem('session') ?? 'null'); } catch { /* none */ }
    const x = new XMLHttpRequest();
    x.open('POST', `${PUSH_URL}${path}`);
    x.setRequestHeader('content-type', file.type || 'application/octet-stream');
    x.setRequestHeader('x-file-name', encodeURIComponent(name || file.name || 'file'));
    if (session) x.setRequestHeader('authorization', `Bearer ${session}`);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    x.onload = () => {
      let data = {};
      try { data = JSON.parse(x.responseText); } catch { /* not JSON */ }
      if (x.status >= 200 && x.status < 300) resolve(data); else reject(new Error(data.error || `the upload failed (${x.status})`));
    };
    x.onerror = () => reject(new Error('the upload failed: check your connection'));
    x.send(file);
  });
}

// ---- A voice note ----
/** The recording format this browser makes (Safari: MP4/AAC; others: WebM/Opus). */
export function recordType() {
  const MR = globalThis.MediaRecorder;
  if (!MR) return '';
  for (const t of ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']) if (MR.isTypeSupported?.(t)) return t;
  return 'audio/webm';
}
/** Starts recording. onTick(seconds) each second; stops itself at MAX_RECORD_S. Returns { stop(): Promise<Blob>, cancel() }. */
export async function startRecording(onTick, onAutoStop) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = recordType();
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const parts = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const t0 = Date.now();
  const timer = setInterval(() => {
    const s = Math.floor((Date.now() - t0) / 1000);
    onTick?.(s);
    if (s >= MAX_RECORD_S) onAutoStop?.();
  }, 250);
  rec.start(1000);
  const end = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); };
  return {
    stop: () => new Promise((resolve) => {
      rec.onstop = () => { end(); resolve(new Blob(parts, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] })); };
      rec.stop();
    }),
    cancel: () => { rec.onstop = null; try { rec.stop(); } catch { /* stopped */ } end(); },
  };
}
const ext = (type) => ({ 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3' }[type] || 'webm');
export const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// ---- Showing a conversation ----
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
function fileChip(f) {
  const a = el('a', `qa-file kind-${f.kind}`);
  a.href = f.url || '#';
  a.target = '_blank';
  a.rel = 'noopener';
  if (f.kind === 'image' && f.url) {
    const img = el('img'); img.src = f.url; img.alt = f.name; img.loading = 'lazy';
    a.append(img);
  } else a.insertAdjacentHTML('beforeend', icon(f.kind === 'pdf' ? 'book' : 'download'));
  a.append(el('span', '', f.name), el('small', '', sizeText(f.size)));
  return a;
}
/** The messages of a question. role: who is looking ('asker', 'mufti' or 'admin'). */
export function renderThread(box, data, role) {
  box.replaceChildren(...data.messages.map((m) => {
    const mine = (role === 'asker' && m.role === 'asker') || (role !== 'asker' && m.role === 'mufti');
    const b = el('article', `qa-msg ${m.role}${mine ? ' mine' : ''}`);
    const who = m.role === 'mufti' ? `${m.mufti?.title ? `${m.mufti.title} ` : ''}${m.mufti?.name || 'Mufti'}` : (role === 'asker' ? 'You' : data.question.askerName || 'The asker');
    const head = el('header', 'qa-msg-head');
    head.append(el('b', '', who), el('time', '', when(m.at)));
    b.append(head);
    if (m.text) b.append(el('p', 'qa-msg-text', m.text));
    if (m.audio) {
      const au = el('audio', 'qa-audio'); au.controls = true; au.preload = 'none'; au.src = m.audio.url || '';
      b.append(au);
    }
    if (m.files?.length) { const fs = el('div', 'qa-files'); fs.append(...m.files.map(fileChip)); b.append(fs); }
    return b;
  }));
}

/**
 * The box for writing: text, a voice note, files. root gets the controls; onSend({ text, audio, files }) is called
 * with the uploaded keys. canAttach(): whether the server keeps files. Returns { reset(), focus() }.
 */
export function composer(root, { placeholder = 'Write here…', sendLabel = 'Send', onSend, canAttach = () => true, required = 'Write something, or record a voice note.' }) {
  root.classList.add('qa-compose');
  root.innerHTML = `
    <textarea rows="4" maxlength="5000"></textarea>
    <div class="qa-rec" hidden><span class="qa-rec-dot"></span><b class="qa-rec-time">0:00</b><span class="qa-rec-max">of 5:00</span>
      <button type="button" class="qa-rec-stop">${icon('stop')}<span>Stop</span></button><button type="button" class="link-like qa-rec-cancel">Cancel</button></div>
    <div class="qa-voice" hidden><audio controls preload="metadata"></audio><button type="button" class="icon-only qa-voice-x" aria-label="Remove the voice note">${icon('trash')}</button></div>
    <ul class="qa-attached"></ul>
    <div class="qa-tools">
      <button type="button" class="qa-record">${icon('mic')}<span>Record voice</span></button>
      <label class="button-like qa-attach">${icon('plus')}<span>Attach</span><input type="file" multiple hidden></label>
      <span class="qa-count"></span>
    </div>
    <p class="qa-msg-err note" aria-live="polite"></p>
    <button type="button" class="primary wide qa-send">${icon('check')}<span></span></button>`;
  const $ = (c) => root.querySelector(c);
  $('textarea').placeholder = placeholder;
  $('.qa-send span').textContent = sendLabel;
  $('input[type=file]').accept = ACCEPT;
  let voice = null, files = [], rec = null;
  const say = (t) => { $('.qa-msg-err').textContent = t; };
  function render() {
    $('.qa-voice').hidden = !voice;
    if (voice) $('.qa-voice audio').src = voice.url;
    $('.qa-attached').replaceChildren(...files.map((f, i) => {
      const li = el('li'); li.append(el('span', '', f.name), el('small', '', sizeText(f.size)));
      const x = el('button', 'icon-only'); x.type = 'button'; setIcon(x, 'close'); x.setAttribute('aria-label', `Remove ${f.name}`);
      x.onclick = () => { files.splice(i, 1); render(); };
      li.append(x); return li;
    }));
    const attach = canAttach();
    $('.qa-record').hidden = !attach || !globalThis.MediaRecorder || Boolean(voice) || Boolean(rec);
    $('.qa-attach').hidden = !attach || files.length >= MAX_FILES;
    $('.qa-count').textContent = attach ? '' : 'Voice notes and files are not switched on yet: write your message.';
  }
  $('.qa-record').onclick = async () => {
    say('');
    try {
      rec = await startRecording((s) => { $('.qa-rec-time').textContent = mmss(s); }, () => $('.qa-rec-stop').click());
      $('.qa-rec').hidden = false; render();
    } catch { rec = null; say('The microphone could not be opened. Allow it for this site, then try again.'); }
  };
  $('.qa-rec-stop').onclick = async () => {
    if (!rec) return;
    const blob = await rec.stop(); rec = null;
    $('.qa-rec').hidden = true;
    voice = { blob, url: URL.createObjectURL(blob) };
    render();
  };
  $('.qa-rec-cancel').onclick = () => { rec?.cancel(); rec = null; $('.qa-rec').hidden = true; render(); };
  $('.qa-voice-x').onclick = () => { if (voice) URL.revokeObjectURL(voice.url); voice = null; render(); };
  $('input[type=file]').onchange = (e) => {
    say('');
    for (const f of [...e.target.files]) {
      const p = fileProblem(f);
      if (p) { say(p); continue; }
      if (files.length >= MAX_FILES) { say(`${MAX_FILES} files at most.`); break; }
      files.push(f);
    }
    e.target.value = '';
    render();
  };
  $('.qa-send').onclick = async () => {
    const text = $('textarea').value.trim();
    if (!text && !voice) { say(required); $('textarea').focus(); return; }
    if (rec) { say('Stop the recording first.'); return; }
    const btn = $('.qa-send');
    btn.disabled = true;
    try {
      let audio = null;
      const keys = [];
      const total = (voice ? 1 : 0) + files.length;
      let done = 0;
      const step = (p) => say(`Sending… ${Math.round(((done + p) / Math.max(1, total)) * 100)}%`);
      if (voice) { audio = (await upload(voice.blob, `voice-note.${ext(voice.blob.type)}`, step)).key; done += 1; }
      for (const f of files) { keys.push((await upload(f, f.name, step)).key); done += 1; }
      say(total ? 'Sending…' : '');
      await onSend({ text, audio, files: keys });
      reset();
    } catch (e) { say(e.message.replace(/^./, (c) => c.toUpperCase())); }
    btn.disabled = false;
  };
  function reset() {
    $('textarea').value = ''; files = [];
    if (voice) URL.revokeObjectURL(voice.url);
    voice = null; say(''); render();
  }
  render();
  return { reset, focus: () => $('textarea').focus(), render };
}
