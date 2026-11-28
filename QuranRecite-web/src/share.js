// Sharing: the app's link, and today's Daily Ayah wallpaper, through the phone's share sheet (WhatsApp, Messages,
// Mail...); where there is no share sheet, the link is copied and the image downloaded.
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

/** Shares the wallpaper image with its reference and the app link. */
export async function shareWallpaper(blob, ref) {
  const file = new File([blob], 'daily-ayah.png', { type: 'image/png' });
  const text = `Today's Daily Ayah: ${ref}. From Quran Recite: ${APP_URL}`;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Daily Ayah', text }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  await copy(text);
  return 'copied';
}

export const shareMessage = (r) => ({ shared: '', cancelled: '', copied: '✓ Link copied: paste it anywhere to share.', failed: `Share this link: ${APP_URL}` }[r] ?? '');
