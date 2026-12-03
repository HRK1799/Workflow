// First-run setup, the pure part: what the learner wants help with, a daily goal, and which reminders that suggests.
// Kept on this phone (localStorage 'setup'). Each step can be skipped; nothing is asked of the phone until a tap.
export const FOCUS = [
  { id: 'recite', icon: 'mic', title: 'Recite better', text: 'Hear what was heard as you recite, ayah by ayah' },
  { id: 'memorise', icon: 'repeat', title: 'Memorise', text: 'Repeat ayat and revise what you have learnt' },
  { id: 'pray', icon: 'mosque', title: 'Pray on time', text: 'Prayer times and a reminder for each salat' },
  { id: 'habits', icon: 'beads', title: 'Daily habits', text: 'Morning and evening adhkar, and water' },
];
export const GOALS = [0, 1, 3, 5, 10];
export const STEPS = ['goal', 'location', 'reminders'];
export const DEFAULT_SETUP = { done: false, dismissed: false, focus: [], dailyGoal: 0 };

export function loadSetup(storage = globalThis.localStorage) {
  let s = null;
  try { s = JSON.parse(storage.getItem('setup') ?? 'null'); } catch { /* defaults */ }
  const focus = Array.isArray(s?.focus) ? s.focus.filter((f) => FOCUS.some((x) => x.id === f)) : [];
  const dailyGoal = GOALS.includes(s?.dailyGoal) ? s.dailyGoal : 0;
  return { done: s?.done === true, dismissed: s?.dismissed === true, focus, dailyGoal };
}

export function saveSetup(s, storage = globalThis.localStorage) {
  try { storage.setItem('setup', JSON.stringify(s)); } catch { /* this visit only */ }
}

/** A new visitor (never saw the app before this version) who has neither finished nor dismissed setup. */
export const shouldOffer = (s, returning) => !returning && !s.done && !s.dismissed;

export const toggleFocus = (s, id) => ({ ...s, focus: s.focus.includes(id) ? s.focus.filter((f) => f !== id) : [...s.focus, id] });

/** The reminders the chosen focus suggests; with nothing chosen, salat reminders only. */
export function suggestedReminders(focus) {
  const none = focus.length === 0;
  return {
    salat: none || focus.includes('pray'),
    adhkar: focus.includes('habits'),
    water: focus.includes('habits'),
  };
}

/** A starting daily goal for the focus: 3 takes a day for reciting or memorising, else none. */
export const suggestedGoal = (focus) => (focus.includes('recite') || focus.includes('memorise') ? 3 : 0);

export const goalLabel = (n) => (n ? `${n} take${n === 1 ? '' : 's'} a day` : 'No goal');

/** Where to go when setup ends: Recite for reciters and memorisers, else Home. */
export const landingTab = (focus) => (focus.includes('recite') || focus.includes('memorise') ? 'recite' : 'home');
