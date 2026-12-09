// Supporting the app: Premium (a supporter subscription: a badge, themes and app icons; nothing else is locked) and
// donations, both paid on Lemon Squeezy's checkout. The checkout links come from the build (GitHub variables); the
// account's id goes with a Premium checkout so the server can turn Premium on when Lemon Squeezy confirms it.
const env = import.meta.env ?? {};
export const LINKS = {
  premiumMonthly: env.VITE_LS_PREMIUM_MONTHLY_URL || '',
  premiumYearly: env.VITE_LS_PREMIUM_YEARLY_URL || '',
  donateOnce: env.VITE_LS_DONATE_URL || '',
  donateMonthly: env.VITE_LS_DONATE_MONTHLY_URL || '',
};
export const PRICES = { premiumMonthly: '$2.99 a month', premiumYearly: '$24.99 a year' };

/** The checkout link with the account's id (and name) filled in; '' when the link is not set up. */
export function checkoutUrl(link, { uid, name } = {}) {
  if (!/^https:\/\//.test(link)) return '';
  const u = new URL(link);
  if (uid) u.searchParams.set('checkout[custom][user_id]', uid);
  if (name) u.searchParams.set('checkout[name]', name);
  return u.href;
}

/** Whether a premium record from the server gives Premium now (a cancelled one lasts to the end of its period). */
export function premiumActive(p, now = Date.now()) {
  if (!p?.active) return false;
  return !(p.status === 'cancelled' && p.endsAt && p.endsAt <= now);
}

const day = (t) => new Date(t).toLocaleDateString([], { dateStyle: 'medium' });
/** One line about the subscription, for the Support page. */
export function premiumSummary(p, now = Date.now()) {
  if (!premiumActive(p, now)) return p?.status === 'expired' || p?.status === 'cancelled' ? 'Your Premium has ended. Thank you for your support.' : '';
  const plan = p.plan ? `${p.plan} · ` : '';
  const test = p.test ? ' (test purchase)' : '';
  if (p.status === 'cancelled') return `${plan}Cancelled: Premium stays on until ${day(p.endsAt)}.${test}`;
  if (p.status === 'past_due') return `${plan}The last payment did not go through; Lemon Squeezy will try again. Please check your card.${test}`;
  if (p.status === 'on_trial') return `${plan}Free trial${p.renewsAt ? ` until ${day(p.renewsAt)}` : ''}.${test}`;
  return `${plan}Renews on ${day(p.renewsAt)}.${test}`;
}

/** The supporters' themes: tokens are in style.css under [data-theme]. */
export const THEMES = [
  { id: 'classic', name: 'Seagreen & Peach', colors: ['#2E8B57', '#FFDAB9'], free: true },
  { id: 'midnight', name: 'Midnight & Gold', colors: ['#2B4C9B', '#F2D49B'] },
  { id: 'rose', name: 'Rose Garden', colors: ['#B4436C', '#F9D7C4'] },
  { id: 'desert', name: 'Desert Oasis', colors: ['#12807A', '#E9CFA3'] },
  { id: 'dusk', name: 'Dusk', colors: ['#6D4AA8', '#F7D6C6'] },
];
/** The supporters' app icons (public/icons/, built by tools/build_icons.mjs). */
export const ICONS = THEMES.map(({ id, name }) => ({ id, name, free: id === 'classic' }));

/** The theme and icon to use: a supporter's choice, or the classic look without Premium. */
export function lookFor(choice, premium, now = Date.now()) {
  const on = premiumActive(premium, now);
  const ok = (list, id) => (on || id === 'classic') && list.some((x) => x.id === id);
  return { theme: ok(THEMES, choice?.theme) ? choice.theme : 'classic', icon: ok(ICONS, choice?.icon) ? choice.icon : 'classic' };
}

/** Icon files for an icon id, relative to the site's base. */
export function iconFiles(id) {
  if (id === 'classic' || !ICONS.some((x) => x.id === id)) return { svg: 'icon.svg', touch: 'apple-touch-icon.png', manifest: 'manifest.webmanifest' };
  return { svg: `icons/${id}.svg`, touch: `icons/${id}-180.png`, manifest: `icons/${id}.webmanifest` };
}

// ---- UPI (India): a donation goes straight from the donor's bank to the account behind the UPI ID ----
// The ID and the name shown come from the build (GitHub variables UPI_ID and UPI_NAME). No fees and nothing to
// confirm on a server: the app opens the donor's UPI app (or shows a QR code) and says thank you.
export const UPI = { id: (env.VITE_UPI_ID || '').trim(), name: (env.VITE_UPI_NAME || 'Quran Recite').trim() };
export const UPI_AMOUNTS = [51, 101, 251, 501];

/** A UPI ID ("virtual payment address"): name@bank. */
export const validUpi = (id) => /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(String(id || ''));

/**
 * The upi://pay link that UPI apps open (NPCI's linking spec): to `id`, shown as `name`, in rupees. amount: a whole
 * number of rupees, or none to let the donor choose. '' when the ID is not a UPI ID.
 */
export function upiLink({ id, name, amount = null, note = 'Donation to Quran Recite' }) {
  if (!validUpi(id)) return '';
  const p = [['pa', id], ['pn', name || id], ['cu', 'INR'], ['tn', note]];
  if (Number.isInteger(amount) && amount > 0 && amount <= 100000) p.splice(2, 0, ['am', `${amount}.00`]);
  return `upi://pay?${p.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

/**
 * True inside the Google Play app (a Trusted Web Activity, opened with an android-app:// referrer). Google Play
 * asks apps that are not registered charities to take donations through its own billing, so UPI is not offered there.
 */
export function inPlayApp(doc = globalThis.document, storage = globalThis.sessionStorage) {
  try {
    if (String(doc?.referrer || '').startsWith('android-app://')) storage?.setItem('playApp', '1');
    return storage?.getItem('playApp') === '1';
  } catch { return false; }
}
