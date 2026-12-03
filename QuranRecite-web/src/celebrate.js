// Small celebrations: a short toast with a gentle pop and a light vibration, for moments worth noticing (a streak
// day, a daily goal, the water target, adhkar completed). Never for a score of a recitation.
import { icon } from './icons.js';

/** The message for the first take of a day, or null: streak milestones get their own words. */
export function streakMessage(streak) {
  if (streak < 2) return null;
  if (streak === 7) return 'A full week of recitation. Keep going!';
  if (streak === 30) return 'A month of daily recitation. MashaAllah!';
  if (streak % 10 === 0) return `${streak} days in a row. MashaAllah!`;
  return `Day ${streak} in a row. Keep it going!`;
}

/** Whether a value just reached a target (it was below it before). */
export const reached = (before, after, target) => target > 0 && before < target && after >= target;

let timer = null;
/** Shows a toast for a few seconds; a newer one replaces it. */
export function celebrate(text, name = 'sparkle') {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('toast');
  if (!el) {
    el = Object.assign(document.createElement('div'), { id: 'toast', className: 'toast' });
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
  }
  el.innerHTML = `<span class="toast-icon">${icon(name)}</span><span></span>`;
  el.lastChild.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth; // restart the animation
  el.classList.add('show');
  navigator.vibrate?.([18, 60, 18]);
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), 3200);
}
