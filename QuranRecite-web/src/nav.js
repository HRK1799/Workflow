// Going back: the phone's own back (Android's back button or gesture, the browser's back, a swipe back on iPhone)
// closes an open sheet first, then steps back through the pages visited in the app, instead of leaving the app.
// Each page change adds a step to the browser's history; each opened sheet adds one, taken off again when the sheet
// is closed with its own button.

const LEAVE_ALONE = new Set(['setup']); // first-run setup has its own way through

/** The button that closes a sheet, as its own close would (so it tidies up as usual). */
function closer(sheet) {
  return sheet.querySelector('[data-close], #dhikrClose, #adhkarClose, #cropCancel, #ayahSheetClose, #reciteSettingsClose, button[aria-label="Close"], button[aria-label^="Close"]');
}

/** showTab(name, { fromHistory }): shows a page. Returns { pushed(name), back() }. */
export function initNav({ showTab, fallback }) {
  let skip = 0;
  const state = () => history.state || {};
  const sheets = () => [...document.querySelectorAll('.overlay')].filter((o) => !o.hidden && !LEAVE_ALONE.has(o.id));

  const watch = new MutationObserver((changes) => {
    for (const { target: el } of changes) {
      if (!el.classList.contains('overlay') || LEAVE_ALONE.has(el.id)) continue;
      if (!el.hidden && state().sheet !== el.id) history.pushState({ ...state(), sheet: el.id, depth: (state().depth || 0) + 1 }, '');
      else if (el.hidden && state().sheet === el.id) { skip += 1; history.back(); } // closed with its own button
    }
  });
  for (const o of document.querySelectorAll('.overlay')) watch.observe(o, { attributes: true, attributeFilter: ['hidden'] });

  addEventListener('popstate', (e) => {
    if (skip) { skip -= 1; return; }
    const open = sheets().at(-1);
    if (open) { const b = closer(open); if (b) b.click(); else open.hidden = true; return; }
    const tab = e.state?.tab;
    if (tab) showTab(tab, { fromHistory: true });
  });

  history.replaceState({ ...state(), tab: state().tab, depth: state().depth || 0 }, '');
  return {
    /** A page was shown by a tap: a new step back to the page before it. */
    pushed(name) {
      if (state().tab === name && !state().sheet) return;
      history.pushState({ tab: name, depth: (state().depth || 0) + 1 }, '');
    },
    /** Marks the first page shown (no step before it). */
    first(name) { history.replaceState({ tab: name, depth: 0 }, ''); },
    /** The app's own back button: one step back in the app, or to `fallback(page)` when there is none. */
    back(current) {
      if ((state().depth || 0) > 0) history.back();
      else showTab(fallback(current));
    },
  };
}
