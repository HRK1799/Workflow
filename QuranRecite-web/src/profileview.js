// Profile and account screens, the top bar's avatar and the landing page's greeting.
import { accountsAvailable, signedIn, cachedProfile, register, signIn, signOut, loadProfile, saveProfile, deleteAccount, syncNow, lastSync, photoDataUrl } from './account.js';
import { RECITERS } from './quran.js';
import { savedLocation, setLocation } from './location.js';

const $ = (id) => document.getElementById(id);

function paintAvatar(el, profile) {
  el.replaceChildren();
  if (profile?.photo) el.append(Object.assign(document.createElement('img'), { src: profile.photo, alt: '' }));
  else el.textContent = profile?.name ? profile.name.trim()[0].toUpperCase() : '👤';
}

/** onChange: after sign-in, sync or a profile save (to refresh lists and settings). */
export function initProfile({ onChange }) {
  $('pReciter').replaceChildren(...RECITERS.map(([id, name]) => Object.assign(document.createElement('option'), { value: id, textContent: name })));

  function render() {
    const p = cachedProfile();
    const inside = signedIn() && p;
    $('signedOut').hidden = Boolean(inside);
    $('signedIn').hidden = !inside;
    paintAvatar($('avatarSmall'), inside ? p : null);
    $('heroAccount').hidden = Boolean(inside);
    $('heroWelcome').hidden = !inside;
    if (inside) {
      $('heroWelcome').textContent = `Assalamu alaikum, ${p.name}.${p.goals?.memorise ? ` Memorising: ${p.goals.memorise}.` : ''}`;
      paintAvatar($('avatarBig'), p);
      $('profileName').textContent = p.name;
      $('pName').value = p.name;
      $('pDaily').value = String(p.goals?.dailyAyat ?? 0);
      $('pMemorise').value = p.goals?.memorise ?? '';
      if (p.goals?.reciter) $('pReciter').value = p.goals.reciter;
      $('pLocation').checked = Boolean(p.location);
      const here = savedLocation();
      $('pLocationNote').textContent = p.location ? `(${p.location.lat}, ${p.location.lng})` : here ? '' : '(set your location in Today first)';
      $('removePhoto').hidden = !p.photo;
      const t = lastSync();
      $('syncMsg').textContent = t ? `Last synced ${new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : '';
    }
    $('accountNote').textContent = accountsAvailable() ? '' : 'Accounts are not set up on this site yet, or this browser has no passkeys. Everything else works without one.';
    $('createAccount').disabled = !accountsAvailable();
    $('signInBtn').disabled = !accountsAvailable();
  }

  async function afterSignIn(profile) {
    // A location saved in the profile comes to a phone that has none.
    if (profile?.location && !savedLocation()) {
      setLocation(profile.location.lat, profile.location.lng, 'profile');
      try { localStorage.setItem('method', profile.location.method); localStorage.setItem('asrSchool', String(profile.location.asr)); } catch { /* ok */ }
    }
    if (profile?.goals?.reciter) { try { localStorage.setItem('reciter', profile.goals.reciter); } catch { /* ok */ } }
    await syncNow().catch(() => {});
    render();
    onChange();
  }

  $('createAccount').onclick = async () => {
    const name = $('newName').value.trim();
    if (!name) { $('authMsg').textContent = 'Enter your name first.'; return; }
    $('authMsg').textContent = 'Follow your phone’s passkey prompt (Face ID / Touch ID)…';
    try { await afterSignIn(await register(name)); $('authMsg').textContent = ''; } catch (e) { $('authMsg').textContent = e.message; }
  };
  $('signInBtn').onclick = async () => {
    $('authMsg').textContent = 'Choose your Quran Recite passkey…';
    try { await afterSignIn(await signIn()); $('authMsg').textContent = ''; } catch (e) { $('authMsg').textContent = e.message; }
  };

  $('saveProfile').onclick = async () => {
    const here = savedLocation();
    const method = localStorage.getItem('method') || 'MWL';
    const asr = Number(localStorage.getItem('asrSchool') || 1);
    $('profileMsg').textContent = 'Saving…';
    try {
      await saveProfile({
        name: $('pName').value,
        goals: { dailyAyat: Number($('pDaily').value), memorise: $('pMemorise').value, reciter: $('pReciter').value },
        location: $('pLocation').checked && here ? { lat: here.lat, lng: here.lng, method, asr } : null,
      });
      try { localStorage.setItem('reciter', $('pReciter').value); } catch { /* ok */ }
      $('profileMsg').textContent = '✓ Saved';
      render();
      onChange();
    } catch (e) { $('profileMsg').textContent = e.message; }
  };
  $('photoInput').onchange = async () => {
    const f = $('photoInput').files?.[0];
    if (!f) return;
    $('profileMsg').textContent = 'Uploading photo…';
    try { await saveProfile({ photo: await photoDataUrl(f) }); $('profileMsg').textContent = '✓ Photo saved'; render(); } catch (e) { $('profileMsg').textContent = e.message; }
    $('photoInput').value = '';
  };
  $('removePhoto').onclick = async () => { try { await saveProfile({ photo: null }); render(); } catch (e) { $('profileMsg').textContent = e.message; } };
  $('syncBtn').onclick = async () => {
    $('syncMsg').textContent = 'Syncing…';
    try { await syncNow(); render(); onChange(); } catch (e) { $('syncMsg').textContent = e.message; }
  };
  $('signOutBtn').onclick = () => { signOut(); render(); onChange(); };
  $('deleteAccountBtn').onclick = async () => {
    if (!window.confirm('Delete your account? Your profile and synced data are erased from the server. This phone keeps its own copy.')) return;
    try { await deleteAccount(); render(); onChange(); } catch (e) { $('profileMsg').textContent = e.message; }
  };

  render();
  // Refresh the profile and sync quietly when the app opens.
  if (signedIn() && accountsAvailable()) loadProfile().then(() => syncNow()).then(() => { render(); onChange(); }).catch(() => render());
  return { render, goal: () => (signedIn() ? cachedProfile()?.goals?.dailyAyat ?? 0 : 0) };
}
