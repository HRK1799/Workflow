// Sharing the app's link through the phone's share sheet (WhatsApp, Messages, Mail...); where there is no share
// sheet, the link is copied.
export const APP_URL = new URL(import.meta.env.BASE_URL, location.origin).href;

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Returns what happened: 'shared', 'copied', 'cancelled' or 'failed'. */
export async function shareApp() {
  const data = { title: 'Quran Recite', text: 'Recite the Quran with feedback, prayer times, reminders, masjids and the Qibla. Free, private, no ads.', url: APP_URL };
  if (navigator.share) {
    try { await navigator.share(data); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  return (await copy(APP_URL)) ? 'copied' : 'failed';
}

export const shareMessage = (r) => ({ shared: '', cancelled: '', copied: '✓ Link copied: paste it anywhere to share.', failed: `Share this link: ${APP_URL}` }[r] ?? '');
