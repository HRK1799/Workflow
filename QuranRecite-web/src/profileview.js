// Profile and account screens: sign in or create an account (email and password, verified with an emailed code, or a
// passkey), the profile (personal details, emergency contact, the emergency card with its QR code, Quran and prayer
// preferences), sign-in and security, and log out. Also the top bar's avatar and the landing page's greeting.
import qrcode from 'qrcode-generator';
import {
  accountsAvailable, passkeysAvailable, signedIn, cachedProfile, register, signIn, signOut, loadProfile, saveProfile, deleteAccount,
  syncNow, lastSync, signUpEmail, verifyEmail, resendCode, signInEmail, forgotPassword, resetPassword, changePassword, addEmail, addPasskey,
} from './account.js';
import { CARD_FIELDS, DEFAULT_CARD, BLOOD_GROUPS, ageOf, cardData, cardHasDetails, cardUrl } from './emergency.js';
import { RECITERS } from './quran.js';
import { savedLocation, setLocation } from './location.js';
import { cropRect, clampOffset } from './cropper.js';
import { shareApp, shareMessage } from './share.js';
import { setIcon } from './icons.js';

/**
 * The crop screen: shows the photo in a square with the avatar's circle, lets the learner drag and zoom, and
 * resolves with a 256 px square JPEG data URL of what the circle shows (or null when cancelled).
 */
function cropPhoto(file) {
  return new Promise(async (resolve) => {
    const img = await createImageBitmap(file);
    const view = $('cropView');
    const canvas = $('cropCanvas');
    const st = { w: img.width, h: img.height, view: 0, zoom: 1, x: 0, y: 0 };
    const draw = () => {
      st.view = view.clientWidth;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(st.view * ratio); canvas.height = canvas.width;
      Object.assign(st, clampOffset(st));
      const r = cropRect(st);
      canvas.getContext('2d').drawImage(img, r.sx, r.sy, r.size, r.size, 0, 0, canvas.width, canvas.height);
    };
    let drag = null;
    view.onpointerdown = (e) => { drag = { px: e.clientX, py: e.clientY, x: st.x, y: st.y }; view.setPointerCapture(e.pointerId); };
    view.onpointermove = (e) => { if (!drag) return; st.x = drag.x + (e.clientX - drag.px); st.y = drag.y + (e.clientY - drag.py); draw(); };
    view.onpointerup = view.onpointercancel = () => { drag = null; };
    $('cropZoom').value = '1';
    // Zoom about the viewport's centre: the point being looked at stays in the middle.
    $('cropZoom').oninput = () => { const z = Number($('cropZoom').value); st.x *= z / st.zoom; st.y *= z / st.zoom; st.zoom = z; draw(); };
    const done = (value) => { $('cropper').hidden = true; img.close?.(); resolve(value); };
    $('cropCancel').onclick = () => done(null);
    $('cropUse').onclick = () => {
      const r = cropRect(st);
      const out = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
      out.getContext('2d').drawImage(img, r.sx, r.sy, r.size, r.size, 0, 0, 256, 256);
      done(out.toDataURL('image/jpeg', 0.85));
    };
    $('cropper').hidden = false;
    requestAnimationFrame(draw);
  });
}

const $ = (id) => document.getElementById(id);

function paintAvatar(el, profile) {
  el.replaceChildren();
  if (profile?.photo) el.append(Object.assign(document.createElement('img'), { src: profile.photo, alt: '' }));
  else if (profile?.name) el.textContent = profile.name.trim()[0].toUpperCase();
  else setIcon(el, 'user');
}

const say = (id, text, kind = '') => { const el = $(id); el.textContent = text; el.classList.toggle('error', kind === 'error'); el.classList.toggle('ok', kind === 'ok'); };
const validEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
const pwProblem = (p) => (p.length < 8 ? 'The password needs at least 8 characters.' : !/[A-Za-z]/.test(p) || !/[0-9]/.test(p) ? 'The password needs letters and at least one number.' : '');
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const sentence = (s) => cap(String(s || '').replace(/\.?$/, '.'));

// ---- The QR code and the card image ----
/** Draws a QR code of `text` into a square at (x, y) of `size` px, with its white quiet zone. */
function drawQR(ctx, text, x, y, size) {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const cell = size / (n + 8);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#111';
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) if (qr.isDark(r, c)) ctx.fillRect(Math.floor(x + (c + 4) * cell), Math.floor(y + (r + 4) * cell), Math.ceil(cell), Math.ceil(cell));
  }
}
function wrapText(ctx, text, x, y, maxW, lineH, maxLines = 3) {
  const words = String(text).split(/\s+/);
  let line = '', lines = 0;
  for (let i = 0; i < words.length; i += 1) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      if (lines === maxLines - 1) { ctx.fillText(`${line}…`, x, y); return y + lineH; }
      ctx.fillText(line, x, y); y += lineH; lines += 1; line = words[i];
    } else line = test;
  }
  if (line) { ctx.fillText(line, x, y); y += lineH; }
  return y;
}
const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

/** A 1080 × 1920 image for the Lock Screen: the card in the lower part (below the clock), with its QR code. */
async function cardImage(p, url) {
  const W = 1080, H = 1920;
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#123D27'); bg.addColorStop(1, '#0B2418');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const d = cardData(p);
  const x = 70, w = W - 140, y = 720, h = 1060, r = 44;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.clip();
  ctx.fillStyle = '#fff'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#B3261E'; ctx.fillRect(x, y, w, 120);
  ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = '800 44px system-ui, -apple-system, sans-serif'; ctx.textBaseline = 'middle';
  ctx.fillText('EMERGENCY CARD', x + 50, y + 62);
  ctx.textBaseline = 'alphabetic';
  let ty = y + 200;
  const left = x + 50;
  let textW = w - 100;
  const on = p.card || DEFAULT_CARD;
  if (on.photo && p.photo) {
    const img = await loadImg(p.photo);
    if (img) {
      ctx.save(); ctx.beginPath(); ctx.arc(w + x - 140, y + 230, 90, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(img, w + x - 230, y + 140, 180, 180); ctx.restore();
      textW = w - 300;
    }
  }
  ctx.fillStyle = '#1D1B1A';
  if (d.n) { ctx.font = '800 64px system-ui, -apple-system, sans-serif'; ty = wrapText(ctx, d.n, left, ty, textW, 74, 2) + 6; }
  if (d.b) {
    ctx.font = '700 30px system-ui, sans-serif'; ctx.fillStyle = '#6B625D'; ctx.fillText('BLOOD GROUP', left, ty + 10);
    ctx.font = '800 96px system-ui, sans-serif'; ctx.fillStyle = '#B3261E'; ctx.fillText(d.b, left, ty + 110); ty += 175;
  }
  const field = (label, value) => {
    if (ty > y + h - 360) return;
    ctx.font = '700 28px system-ui, sans-serif'; ctx.fillStyle = '#6B625D'; ctx.fillText(label.toUpperCase(), left, ty + 8);
    ctx.font = '500 40px system-ui, sans-serif'; ctx.fillStyle = '#1D1B1A'; ty = wrapText(ctx, value, left, ty + 58, w - 100, 48, 2) + 18;
  };
  if (d.e) field(`Emergency contact${d.e.r ? ` (${d.e.r})` : ''}`, [d.e.n, d.e.p].filter(Boolean).join('  ·  '));
  if (d.m) field('Medical notes', d.m);
  const extra = [d.a != null && `Age ${d.a}`, d.l, d.p].filter(Boolean).join('  ·  ');
  if (extra) field('About', extra);
  // QR at the bottom right, its caption at the left
  const qs = 300;
  drawQR(ctx, url, x + w - qs - 40, y + h - qs - 40, qs);
  ctx.fillStyle = '#6B625D'; ctx.font = '500 30px system-ui, sans-serif';
  wrapText(ctx, 'Scan for this card on any phone. Made with Read Quran.', left, y + h - 200, w - qs - 140, 40, 3);
  return new Promise((res) => c.toBlob(res, 'image/png'));
}

/** onChange: after sign-in, sync or a profile save (to refresh lists and settings). */
export function initProfile({ onChange }) {
  $('pReciter').replaceChildren(...RECITERS.map(([id, name]) => Object.assign(document.createElement('option'), { value: id, textContent: name })));
  let mode = 'in'; // the signed-out screen: 'in' (sign in) or 'up' (create account)
  let verifying = null; // { email, purpose: 'verify' | 'reset', sent }
  let blood = '';
  let timer = 0;

  // ---- Signed out: sign in / create account ----
  function setMode(m) {
    mode = m;
    const up = m === 'up';
    $('authTabIn').setAttribute('aria-selected', String(!up));
    $('authTabUp').setAttribute('aria-selected', String(up));
    $('authTitle').textContent = up ? 'Create your account' : 'Welcome back';
    $('authLead').textContent = up ? 'Free. A free account opens every part of Read Quran and keeps your progress on all your phones.' : 'Log in to Read Quran. Your profile, goals and progress follow you to every phone.';
    $('authNameWrap').hidden = !up;
    $('authPwHint').hidden = !up;
    $('authForgot').parentElement.hidden = up;
    $('authPassword').autocomplete = up ? 'new-password' : 'current-password';
    $('authPassword').placeholder = up ? 'Choose a password' : 'Your password';
    $('authSubmit').querySelector('span').textContent = up ? 'Sign up' : 'Log in';
    $('signInBtn').hidden = up;
    $('createAccount').hidden = !up;
    say('authMsg', '');
  }
  $('authTabIn').onclick = () => setMode('in');
  $('authTabUp').onclick = () => setMode('up');
  document.querySelectorAll('[data-eye]').forEach((b) => {
    b.onclick = () => {
      const input = $(b.dataset.eye), show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      b.setAttribute('aria-pressed', String(show));
      b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      setIcon(b, show ? 'eye-off' : 'eye');
    };
  });

  function startVerify(email, purpose, note = '') {
    verifying = { email, purpose, sent: Date.now() };
    $('codeInput').value = '';
    $('resetPassword').value = '';
    say('verifyMsg', note, note ? 'ok' : '');
    render();
    $('tab-profile').scrollIntoView({ block: 'start' });
    $('codeInput').focus();
  }
  async function busy(btn, fn) {
    btn.disabled = true;
    try { await fn(); } finally { btn.disabled = false; }
  }

  $('authForm').onsubmit = (e) => {
    e.preventDefault();
    const email = $('authEmail').value.trim(), password = $('authPassword').value, name = $('newName').value.trim();
    if (mode === 'up' && !name) return say('authMsg', 'Enter your name.', 'error');
    if (!validEmail(email)) return say('authMsg', 'Enter a valid email address.', 'error');
    if (!password) return say('authMsg', 'Enter your password.', 'error');
    if (mode === 'up' && pwProblem(password)) return say('authMsg', pwProblem(password), 'error');
    busy($('authSubmit'), async () => {
      say('authMsg', mode === 'up' ? 'Creating your account…' : 'Signing in…');
      try {
        if (mode === 'up') {
          await signUpEmail(name, email, password);
          startVerify(email, 'verify');
        } else {
          await afterSignIn(await signInEmail(email, password));
        }
        say('authMsg', '');
        $('authPassword').value = '';
      } catch (err) {
        if (err.data?.needsVerify) return startVerify(email, 'verify', 'Your email is not verified yet: we sent you a new code.');
        if (err.status === 409) setMode('in');
        say('authMsg', sentence(err.message), 'error');
      }
    });
  };
  $('authForgot').onclick = () => {
    const email = $('authEmail').value.trim();
    if (!validEmail(email)) { say('authMsg', 'Enter your email above, then tap “Forgot password?”.', 'error'); $('authEmail').focus(); return; }
    busy($('authForgot'), async () => {
      try { await forgotPassword(email); startVerify(email, 'reset'); } catch (err) { say('authMsg', sentence(err.message), 'error'); }
    });
  };
  $('createAccount').onclick = async () => {
    const name = $('newName').value.trim();
    if (!name) { say('authMsg', 'Enter your name first.', 'error'); return; }
    say('authMsg', 'Follow your phone’s passkey prompt (Face ID / Touch ID)…');
    try { await afterSignIn(await register(name)); say('authMsg', ''); } catch (err) { say('authMsg', sentence(err.message), 'error'); }
  };
  $('signInBtn').onclick = async () => {
    say('authMsg', 'Choose your Read Quran passkey…');
    try { await afterSignIn(await signIn()); say('authMsg', ''); } catch (err) { say('authMsg', sentence(err.message), 'error'); }
  };

  // ---- The code sent by email ----
  function tick() {
    const left = verifying ? Math.ceil((verifying.sent + 60000 - Date.now()) / 1000) : 0;
    $('resendBtn').disabled = left > 0;
    $('resendBtn').querySelector('span').textContent = left > 0 ? `Send a new code (${left} s)` : 'Send a new code';
    if (left <= 0) { clearInterval(timer); timer = 0; }
  }
  $('codeInput').oninput = () => { $('codeInput').value = $('codeInput').value.replace(/\D/g, '').slice(0, 6); };
  $('verifyForm').onsubmit = (e) => {
    e.preventDefault();
    const code = $('codeInput').value;
    if (code.length !== 6) return say('verifyMsg', 'Enter the 6 digits from the email.', 'error');
    const reset = verifying.purpose === 'reset', pw = $('resetPassword').value;
    if (reset && pwProblem(pw)) return say('verifyMsg', pwProblem(pw), 'error');
    busy($('verifySubmit'), async () => {
      say('verifyMsg', 'Checking…');
      try {
        const profile = reset ? await resetPassword(verifying.email, code, pw) : await verifyEmail(verifying.email, code);
        verifying = null;
        say('verifyMsg', '');
        await afterSignIn(profile);
        say('personalMsg', reset ? '✓ Your password is changed.' : '✓ Your email is verified.', 'ok');
      } catch (err) { say('verifyMsg', sentence(err.message), 'error'); }
    });
  };
  $('resendBtn').onclick = () => busy($('resendBtn'), async () => {
    try {
      await resendCode(verifying.email, verifying.purpose);
      verifying.sent = Date.now();
      say('verifyMsg', 'A new code is on its way.', 'ok');
    } catch (err) { say('verifyMsg', sentence(err.message), 'error'); }
    if (!timer) timer = setInterval(tick, 1000);
    tick();
  });
  $('changeEmailBtn').onclick = () => { verifying = null; render(); };

  // ---- Signed in: the profile ----
  $('pBlood').replaceChildren(...BLOOD_GROUPS.map((g) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: g });
    b.setAttribute('role', 'radio');
    // Saved at once: a choice is never left waiting for "Save details" further down.
    b.onclick = async () => {
      const before = blood;
      blood = blood === g ? '' : g; paintBlood();
      say('personalMsg', 'Saving…');
      try { await saveProfile({ bloodGroup: blood }); say('personalMsg', blood ? `✓ Blood group ${blood} saved` : '✓ Blood group cleared', 'ok'); renderFacts(); renderCard(); } catch (err) {
        blood = before; paintBlood(); say('personalMsg', sentence(err.message), 'error');
      }
    };
    return b;
  }));
  const paintBlood = () => $('pBlood').querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.textContent === blood)));

  $('cardToggles').replaceChildren(...CARD_FIELDS.map(([k, label]) => {
    const l = Object.assign(document.createElement('label'), { className: 'check' });
    const box = Object.assign(document.createElement('input'), { type: 'checkbox' });
    box.dataset.field = k;
    box.onchange = async () => {
      const card = Object.fromEntries([...$('cardToggles').querySelectorAll('input')].map((x) => [x.dataset.field, x.checked]));
      say('qrMsg', 'Saving…');
      try { await saveProfile({ card }); say('qrMsg', ''); renderCard(); } catch (err) { box.checked = !box.checked; say('qrMsg', sentence(err.message), 'error'); }
    };
    l.append(box, ` ${label}`);
    return l;
  }));

  const appBase = () => new URL(import.meta.env.BASE_URL || '/', location.href).href;
  function renderCard() {
    const p = cachedProfile();
    if (!p) return;
    const on = p.card || DEFAULT_CARD;
    $('cardToggles').querySelectorAll('input').forEach((x) => { x.checked = Boolean(on[x.dataset.field]); });
    const d = cardData(p);
    const url = cardUrl(d, appBase());
    $('qrOpen').href = url;
    $('qrEmpty').hidden = cardHasDetails(d);
    const info = [];
    const add = (cls, label, value) => {
      const div = Object.assign(document.createElement('div'), { className: cls });
      if (label) div.append(Object.assign(document.createElement('small'), { textContent: label }));
      div.append(Object.assign(document.createElement(cls === 'ice-blood' ? 'b' : 'p'), { textContent: value }));
      info.push(div);
    };
    if (d.n) info.push(Object.assign(document.createElement('div'), { className: 'ice-name', textContent: d.n }));
    if (d.b) add('ice-blood', 'Blood group', d.b);
    if (d.e) add('', `Emergency${d.e.r ? ` (${d.e.r})` : ''}`, [d.e.n, d.e.p].filter(Boolean).join(' · '));
    if (d.m) add('', 'Medical', d.m);
    const extra = [d.a != null && `Age ${d.a}`, d.l, d.p].filter(Boolean).join(' · ');
    if (extra) add('', 'About', extra);
    $('iceInfo').replaceChildren(...info);
    const cv = $('qrCanvas'), px = Math.round(120 * (window.devicePixelRatio || 1) * 1.5);
    cv.width = px; cv.height = px;
    drawQR(cv.getContext('2d'), url, 0, 0, px);
  }
  async function cardFile() {
    const p = cachedProfile();
    const blob = await cardImage(p, cardUrl(cardData(p), appBase()));
    return new File([blob], 'emergency-card.png', { type: 'image/png' });
  }
  $('qrSave').onclick = () => busy($('qrSave'), async () => {
    try {
      const file = await cardFile();
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Emergency card' }).catch(() => {});
        say('qrMsg', 'Choose “Save Image” to keep it in Photos.');
      } else {
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        say('qrMsg', '✓ Saved', 'ok');
      }
    } catch (err) { say('qrMsg', sentence(err.message), 'error'); }
  });
  $('qrShare').onclick = async () => {
    const url = cardUrl(cardData(cachedProfile()), appBase());
    try {
      if (navigator.share) await navigator.share({ title: 'My emergency card', url });
      else { await navigator.clipboard.writeText(url); say('qrMsg', '✓ Link copied', 'ok'); }
    } catch { /* cancelled */ }
  };

  function renderFacts() {
    const p = cachedProfile();
    if (!p) return;
    const age = ageOf(p.dob);
    const facts = [['blood', p.bloodGroup, 'Blood'], ['', age != null ? String(age) : '', 'Age'], ['', p.gender ? cap(p.gender) : '', 'Gender']];
    $('profileFacts').replaceChildren(...(facts.some((f) => f[1]) ? facts.map(([cls, v, label]) => {
      const div = Object.assign(document.createElement('div'), { className: `fact ${cls}` });
      div.append(Object.assign(document.createElement('b'), { textContent: v || '–' }), Object.assign(document.createElement('small'), { textContent: label }));
      return div;
    }) : []));
  }

  function render() {
    const p = cachedProfile();
    const inside = signedIn() && p;
    $('verifyCard').hidden = !verifying;
    $('signedOut').hidden = Boolean(inside) || Boolean(verifying);
    $('signedIn').hidden = !inside || Boolean(verifying);
    paintAvatar($('avatarSmall'), inside ? p : null);
    $('heroAccount').hidden = Boolean(inside);
    $('heroWelcome').hidden = !inside;
    if (verifying) {
      const reset = verifying.purpose === 'reset';
      $('verifyTitle').textContent = reset ? 'Reset your password' : 'Check your email';
      $('verifyText').textContent = `We sent a 6-digit code to ${verifying.email}.${reset ? ' Enter it with your new password.' : ''}`;
      $('resetPwWrap').hidden = !reset;
      $('verifySubmit').querySelector('span').textContent = reset ? 'Save new password' : 'Verify email';
      $('changeEmailBtn').querySelector('span').textContent = inside ? 'Back to profile' : 'Use a different email';
      if (!timer) timer = setInterval(tick, 1000);
      tick();
    }
    if (inside) {
      $('heroWelcome').textContent = `Assalamu alaikum, ${p.name}.${p.goals?.memorise ? ` Memorising: ${p.goals.memorise}.` : ''}`;
      paintAvatar($('avatarBig'), p);
      $('profileName').textContent = p.name;
      $('profileEmail').textContent = p.email || 'No email yet';
      $('emailBadge').textContent = p.email ? (p.emailVerified ? '✓ Verified' : 'Not verified') : '';
      $('emailBadge').classList.toggle('no', Boolean(p.email && !p.emailVerified));
      $('profilePlaceLine').hidden = !p.place;
      $('profilePlace').textContent = p.place || '';
      $('profileSinceLine').hidden = !p.created;
      $('profileSince').textContent = p.created ? `Joined ${new Date(p.created).toLocaleDateString([], { month: 'short', year: 'numeric' })}` : '';
      $('verifyBanner').hidden = !(p.email && !p.emailVerified);
      renderFacts();
      $('removePhoto').hidden = !p.photo;
      // Personal details
      $('pName').value = p.name;
      $('pPhone').value = p.phone || '';
      $('pPlace').value = p.place || '';
      $('pDob').value = p.dob || '';
      $('pDob').max = new Date().toISOString().slice(0, 10);
      $('pGender').value = p.gender || '';
      blood = p.bloodGroup || ''; paintBlood();
      $('pMedical').value = p.medical || '';
      $('eName').value = p.emergency?.name || '';
      $('eRelation').value = p.emergency?.relation || '';
      $('ePhone').value = p.emergency?.phone || '';
      renderCard();
      // Quran & prayer
      $('pDaily').value = String(p.goals?.dailyAyat ?? 0);
      $('pMemorise').value = p.goals?.memorise ?? '';
      if (p.goals?.reciter) $('pReciter').value = p.goals.reciter;
      $('pLocation').checked = Boolean(p.location);
      const here = savedLocation();
      $('pLocationNote').textContent = p.location ? `(${p.location.lat}, ${p.location.lng})` : here ? '' : '(set your location in Today first)';
      // Sign-in & security
      $('secEmail').textContent = p.email ? `${p.email}${p.emailVerified ? '' : ' (not verified)'}` : 'Not added';
      $('secPassword').textContent = p.hasPassword ? 'Set' : 'Not set: add an email to sign in with a password';
      $('secPasskeys').textContent = p.passkeys ? `${p.passkeys} on your account (Face ID / Touch ID)` : 'None yet: add one to sign in with Face ID';
      $('addPasskeyBtn').hidden = !passkeysAvailable();
      $('pwDetails').hidden = !p.hasPassword;
      $('emailSummary').textContent = p.email ? 'Change email' : 'Add email and password';
      $('newEmailPwWrap').hidden = Boolean(p.hasPassword);
      const t = lastSync();
      $('syncMsg').textContent = t ? `Last synced ${new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : '';
    }
    $('accountNote').textContent = accountsAvailable() ? '' : 'Accounts are not set up on this site yet. Everything else works without one.';
    for (const id of ['authSubmit', 'authForgot']) $(id).disabled = !accountsAvailable();
    $('createAccount').disabled = !passkeysAvailable();
    $('signInBtn').disabled = !passkeysAvailable();
    $('passkeyOr').hidden = !passkeysAvailable();
    if (!passkeysAvailable()) { $('signInBtn').hidden = true; $('createAccount').hidden = true; }
  }

  async function afterSignIn(profile) {
    // A location saved in the profile comes to a phone that has none.
    if (profile?.location && !savedLocation()) {
      setLocation(profile.location.lat, profile.location.lng, 'profile');
      try { localStorage.setItem('method', profile.location.method); localStorage.setItem('asrSchool', String(profile.location.asr)); } catch { /* ok */ }
    }
    if (profile?.goals?.reciter) { try { localStorage.setItem('reciter', profile.goals.reciter); } catch { /* ok */ } }
    render();
    onChange();
    await syncNow().catch(() => {});
    render();
    onChange();
  }

  async function save(msgId, changes, done = '✓ Saved') {
    say(msgId, 'Saving…');
    try { await saveProfile(changes); say(msgId, done, 'ok'); render(); onChange(); } catch (err) { say(msgId, sentence(err.message), 'error'); }
  }
  $('personalForm').onsubmit = (e) => {
    e.preventDefault();
    if (!$('pName').value.trim()) return say('personalMsg', 'Enter your name.', 'error');
    save('personalMsg', {
      name: $('pName').value, phone: $('pPhone').value, place: $('pPlace').value, dob: $('pDob').value,
      gender: $('pGender').value, bloodGroup: blood, medical: $('pMedical').value,
    });
  };
  $('emergencyForm').onsubmit = (e) => {
    e.preventDefault();
    save('emergencyMsg', { emergency: { name: $('eName').value, relation: $('eRelation').value, phone: $('ePhone').value } });
  };
  $('saveProfile').onclick = () => {
    const here = savedLocation();
    const method = localStorage.getItem('method') || 'MWL';
    const asr = Number(localStorage.getItem('asrSchool') || 1);
    try { localStorage.setItem('reciter', $('pReciter').value); } catch { /* ok */ }
    save('profileMsg', {
      goals: { dailyAyat: Number($('pDaily').value), memorise: $('pMemorise').value, reciter: $('pReciter').value },
      location: $('pLocation').checked && here ? { lat: here.lat, lng: here.lng, method, asr } : null,
    });
  };
  $('photoInput').onchange = async () => {
    const f = $('photoInput').files?.[0];
    if (!f) return;
    $('photoInput').value = '';
    const photo = await cropPhoto(f).catch(() => null);
    if (photo) save('personalMsg', { photo }, '✓ Photo saved');
  };
  $('removePhoto').onclick = () => save('personalMsg', { photo: null }, '✓ Photo removed');

  // ---- Sign-in & security ----
  $('verifyNowBtn').onclick = () => busy($('verifyNowBtn'), async () => {
    const email = cachedProfile()?.email;
    try { await resendCode(email, 'verify'); startVerify(email, 'verify'); } catch (err) {
      if (err.status === 429) startVerify(email, 'verify', 'Enter the code we sent a moment ago.');
      else say('secMsg', sentence(err.message), 'error');
    }
  });
  $('pwForm').onsubmit = (e) => {
    e.preventDefault();
    const pw = $('pwNew').value;
    if (pwProblem(pw)) return say('secMsg', pwProblem(pw), 'error');
    busy($('pwForm').querySelector('button'), async () => {
      try {
        await changePassword($('pwCurrent').value, pw);
        $('pwCurrent').value = ''; $('pwNew').value = ''; $('pwDetails').open = false;
        say('secMsg', '✓ Password changed', 'ok');
      } catch (err) { say('secMsg', sentence(err.message), 'error'); }
    });
  };
  $('emailForm').onsubmit = (e) => {
    e.preventDefault();
    const email = $('newEmail').value.trim(), pw = $('newEmailPw').value;
    if (!validEmail(email)) return say('secMsg', 'Enter a valid email address.', 'error');
    if (!cachedProfile()?.hasPassword && pwProblem(pw)) return say('secMsg', pwProblem(pw), 'error');
    busy($('emailForm').querySelector('button'), async () => {
      try {
        await addEmail(email, pw);
        $('newEmail').value = ''; $('newEmailPw').value = ''; $('emailDetails').open = false;
        say('secMsg', '');
        startVerify(email, 'verify');
      } catch (err) { say('secMsg', sentence(err.message), 'error'); }
    });
  };
  $('addPasskeyBtn').onclick = () => busy($('addPasskeyBtn'), async () => {
    say('secMsg', 'Follow your phone’s passkey prompt (Face ID / Touch ID)…');
    try { await addPasskey(); say('secMsg', '✓ Passkey added: you can now sign in with Face ID.', 'ok'); render(); } catch (err) { say('secMsg', sentence(err.message), 'error'); }
  });

  // ---- Account ----
  $('syncBtn').onclick = async () => {
    $('syncMsg').textContent = 'Syncing…';
    try { await syncNow(); render(); onChange(); } catch (err) { $('syncMsg').textContent = sentence(err.message); }
  };
  $('signOutBtn').onclick = () => {
    if (!window.confirm('Log out on this phone? Your progress stays on this phone and in your account.')) return;
    signOut(); setMode('in'); render(); onChange();
  };
  $('deleteAccountBtn').onclick = async () => {
    if (!window.confirm('Delete your account? Your profile, emergency card and synced data are erased from the server. This phone keeps its own copy.')) return;
    try { await deleteAccount(); render(); onChange(); } catch (err) { say('secMsg', sentence(err.message), 'error'); }
  };

  $('shareAppHero').onclick = async () => { $('shareAppMsg').textContent = shareMessage(await shareApp()); };
  $('shareAppProfile').onclick = async () => { $('shareAppMsg2').textContent = shareMessage(await shareApp()); };

  setMode('in');
  render();
  // Refresh the profile and sync quietly when the app opens.
  if (signedIn() && accountsAvailable()) loadProfile().then(() => syncNow()).then(() => { render(); onChange(); }).catch(() => render());
  return { render, goal: () => (signedIn() ? cachedProfile()?.goals?.dailyAyat ?? 0 : 0) };
}
