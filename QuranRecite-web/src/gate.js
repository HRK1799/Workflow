// The opening of the app: a splash with the logo while it loads, then the sign-up / log-in page. Nothing else in the
// app can be reached until the user has an account: the profile's own sign-in and verify cards are moved into the
// gate while signed out, and back into the Profile tab once signed in (sign-out or deleting the account brings the
// gate back).

const SPLASH_MIN_MS = 1100; // long enough to see the logo, short enough not to be in the way

export function initGate({ signedIn, firstTime }) {
  const gate = document.getElementById('gate');
  const inner = document.getElementById('gateInner');
  const cards = ['signedOut', 'verifyCard'].map((id) => document.getElementById(id));
  const home = document.getElementById('tab-profile');
  const outside = () => [...document.body.children].filter((el) => el !== gate && el.id !== 'splash' && el.tagName !== 'SCRIPT');
  let shownOnce = false;

  function check() {
    const locked = !signedIn();
    if (locked && gate.hidden) {
      inner.append(...cards);
      gate.hidden = false;
      document.documentElement.classList.add('locked');
      for (const el of outside()) el.inert = true;
      // Someone new starts on Sign up; someone who signed out, on Log in.
      if (!shownOnce && firstTime) document.getElementById('authTabUp').click();
      gate.scrollTop = 0;
    } else if (!locked && !gate.hidden) {
      home.prepend(...cards);
      gate.hidden = true;
      document.documentElement.classList.remove('locked');
      for (const el of outside()) el.inert = false;
    }
    shownOnce = true;
    return locked;
  }

  function hideSplash() {
    const splash = document.getElementById('splash');
    if (!splash) return;
    const wait = Math.max(0, SPLASH_MIN_MS - performance.now());
    setTimeout(() => {
      splash.classList.add('done');
      splash.addEventListener('transitionend', () => splash.remove(), { once: true });
      setTimeout(() => splash.remove(), 800); // in case the transition never runs
    }, wait);
  }

  return { check, hideSplash };
}
