// The Support page: Premium (supporter subscription) and donations through Lemon Squeezy's checkout, the supporters'
// themes and app icons, and the supporter badge. Premium is confirmed by the server (Lemon Squeezy's webhook), never by
// this page; without an account or a connection the app simply keeps its classic look.
import { accountsAvailable, signedIn, accountId, cachedProfile, cachedPremium, loadProfile } from './account.js';
import { LINKS, checkoutUrl, premiumActive, premiumSummary, THEMES, ICONS, lookFor, iconFiles } from './support.js';
import { icon } from './icons.js';
import { scrollBehavior } from './motion.js';

const $ = (id) => document.getElementById(id);
const BASE = import.meta.env.BASE_URL ?? '/';
const store = {
  get() { try { return JSON.parse(localStorage.getItem('look')) ?? {}; } catch { return {}; } },
  set(v) { try { localStorage.setItem('look', JSON.stringify(v)); } catch { /* this visit only */ } },
};

/** Applies the chosen theme and icon (the classic ones without Premium). Safe to call at start-up. */
export function applyLook() {
  const look = lookFor(store.get(), cachedPremium());
  if (look.theme === 'classic') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = look.theme;
  const files = iconFiles(look.icon);
  const link = (rel) => document.querySelector(`link[rel="${rel}"]`);
  link('icon')?.setAttribute('href', BASE + files.svg);
  link('apple-touch-icon')?.setAttribute('href', BASE + files.touch);
  link('manifest')?.setAttribute('href', BASE + files.manifest);
  for (const img of document.querySelectorAll('.brand-logo')) img.src = BASE + files.svg;
  const sea = getComputedStyle(document.documentElement).getPropertyValue('--sea').trim();
  const meta = document.querySelector('meta[name="theme-color"][media*="light"]');
  if (meta && sea && !matchMedia('(prefers-color-scheme: dark)').matches) meta.content = sea;
  return look;
}

/** onPremium: after the server's answer changes the Premium status (to refresh the profile's badge). */
export function initSupport({ onChange } = {}) {
  let checking = false;

  function render() {
    const premium = cachedPremium();
    const on = premiumActive(premium);
    const look = applyLook();

    // The badge: top bar, menu, profile.
    $('profileBtn').classList.toggle('supporter', on);
    $('morePremium').textContent = on ? 'Supporter' : '';
    $('supporterBadge').hidden = !on;
    $('profilePremiumNote').textContent = on ? 'Thank you for supporting Quran Recite.' : '';

    // Premium.
    $('premiumState').hidden = !on;
    $('premiumSummary').textContent = premiumSummary(premium);
    $('premiumBuy').hidden = on;
    const needsAccount = !signedIn();
    $('premiumNeedsAccount').hidden = !needsAccount;
    const missing = !LINKS.premiumMonthly && !LINKS.premiumYearly;
    $('buyMonthly').disabled = needsAccount || !LINKS.premiumMonthly;
    $('buyYearly').disabled = needsAccount || !LINKS.premiumYearly;
    $('premiumSoon').hidden = !missing;
    if (missing) $('premiumNeedsAccount').hidden = true;
    $('premiumManageRow').hidden = !(premium?.portal && premium.status !== 'expired');
    if (premium?.portal) $('premiumManage').href = premium.portal;
    $('premiumRefresh').hidden = !signedIn() || !accountsAvailable() || on;

    // Themes and icons: anyone can see them; choosing one needs Premium.
    $('lookNote').textContent = on ? 'Choose your look. It is kept on this phone.' : 'Supporters can choose a theme and an app icon. Become a Premium supporter to unlock them.';
    $('themeList').replaceChildren(...THEMES.map((t) => swatch(t, look.theme === t.id, on || t.free,
      `<span class="swatch-colors"><span style="background:${t.colors[0]}"></span><span style="background:${t.colors[1]}"></span></span>`,
      () => choose({ theme: t.id }))));
    $('iconList').replaceChildren(...ICONS.map((t) => swatch(t, look.icon === t.id, on || t.free,
      `<img src="${BASE + iconFiles(t.id).svg}" alt="">`, () => choose({ icon: t.id }))));

    // Donations.
    $('donateOnce').disabled = !LINKS.donateOnce;
    $('donateMonthly').disabled = !LINKS.donateMonthly;
    $('donateMonthly').hidden = !LINKS.donateMonthly && Boolean(LINKS.donateOnce);
    $('donateMsg').textContent = LINKS.donateOnce || LINKS.donateMonthly ? '' : 'Donations are coming soon: payments are not set up on this site yet.';
  }

  function swatch(t, checked, allowed, art, pick) {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(checked));
    b.innerHTML = `${art}<span></span>${allowed ? '' : `<span class="lock">${icon('lock')}Premium</span>`}`;
    b.children[1].textContent = t.name;
    b.onclick = () => {
      if (!allowed) { $('premiumCard').scrollIntoView({ behavior: scrollBehavior(), block: 'start' }); return; }
      pick();
    };
    return b;
  }

  function choose(change) {
    store.set({ ...store.get(), ...change });
    render();
  }

  function open(link) {
    if (!link) return;
    // Opened in a new tab so the app stays where it is; coming back checks the status again.
    window.open(link, '_blank', 'noopener');
  }
  const buy = (link) => {
    const url = checkoutUrl(link, { uid: accountId(), name: cachedProfile()?.name });
    if (!url) return;
    checking = true;
    open(url);
  };
  $('buyMonthly').onclick = () => buy(LINKS.premiumMonthly);
  $('buyYearly').onclick = () => buy(LINKS.premiumYearly);
  $('donateOnce').onclick = () => open(checkoutUrl(LINKS.donateOnce));
  $('donateMonthly').onclick = () => open(checkoutUrl(LINKS.donateMonthly));

  async function refresh() {
    if (!signedIn() || !accountsAvailable()) return;
    const was = premiumActive(cachedPremium());
    $('premiumSummary').textContent = 'Checking…';
    try { await loadProfile(); } catch { /* offline: keep what is known */ }
    render();
    if (premiumActive(cachedPremium()) !== was) onChange?.();
    if (checking && !premiumActive(cachedPremium()) && !$('premiumSummary').textContent) {
      $('premiumSummary').textContent = 'Not confirmed yet. If you have just paid, it can take a minute: tap "Check again".';
    }
  }
  $('premiumRefresh').onclick = refresh;
  // Back from the checkout tab: ask the server whether Lemon Squeezy has confirmed it.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && checking) refresh(); });
  // Lemon Squeezy's "return to the app" link after paying: ?support=premium (Premium) or ?support=thanks (a donation).
  const q = new URLSearchParams(location.search);
  const back = q.get('support');
  render();
  if (back === 'premium') { checking = true; refresh(); }
  if (back === 'thanks') $('donateMsg').textContent = 'Thank you for your gift. Jazakum Allahu khayran.';
  if (back) history.replaceState(null, '', location.pathname);
  return { render, refresh, fromCheckout: back === 'premium' || back === 'thanks' };
}
