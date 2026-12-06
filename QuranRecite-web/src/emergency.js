// The emergency card: what the owner chose to show (name, blood group, age, phone, emergency contact, medical notes,
// place), packed into the address of the card page (card.html#…) that the QR code opens. The details travel only in
// the part after "#", which browsers never send to a server: nothing is stored anywhere but in the QR itself.
// The photo is too large for a QR code: it goes only on the card image saved from the app.

export const CARD_FIELDS = [
  ['name', 'Name'], ['bloodGroup', 'Blood group'], ['age', 'Age'], ['phone', 'Phone'],
  ['emergency', 'Emergency contact'], ['medical', 'Medical notes'], ['place', 'City'], ['photo', 'Photo (on the image only)'],
];
export const DEFAULT_CARD = { name: true, bloodGroup: true, emergency: true, medical: true, age: false, phone: false, place: false, photo: false };
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

/** Whole years from a YYYY-MM-DD birthday to `now`, or null. */
export function ageOf(dob, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || '');
  if (!m) return null;
  let a = now.getFullYear() - Number(m[1]);
  if (now.getMonth() + 1 < Number(m[2]) || (now.getMonth() + 1 === Number(m[2]) && now.getDate() < Number(m[3]))) a -= 1;
  return a >= 0 && a < 130 ? a : null;
}

/** The card's details from a profile and its choices (profile.card, or the defaults). Empty fields are left out. */
export function cardData(p, now = new Date()) {
  const on = p.card || DEFAULT_CARD; // once saved, the server keeps every field as true or false
  const d = { v: 1 };
  if (on.name && p.name) d.n = p.name;
  if (on.bloodGroup && p.bloodGroup) d.b = p.bloodGroup;
  const age = on.age ? ageOf(p.dob, now) : null;
  if (age != null) { d.a = age; d.y = now.getFullYear(); }
  if (on.phone && p.phone) d.p = p.phone;
  if (on.emergency && p.emergency && (p.emergency.name || p.emergency.phone)) {
    d.e = { n: p.emergency.name || '', r: p.emergency.relation || '', p: p.emergency.phone || '' };
  }
  if (on.medical && p.medical) d.m = p.medical;
  if (on.place && p.place) d.l = p.place;
  return d;
}
/** True when the card shows something besides the name. */
export const cardHasDetails = (d) => Boolean(d.b || d.a != null || d.p || d.e || d.m || d.l);

const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const encodeCard = (d) => b64u(new TextEncoder().encode(JSON.stringify(d)));
/** The details from a card address's "#…" part, or null when it is not a card. */
export function decodeCard(hash) {
  try {
    const s = String(hash || '').replace(/^#/, '').replace(/^d=/, '');
    if (!s) return null;
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (!d || d.v !== 1) return null;
    const t = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
    const out = { n: t(d.n, 60), b: BLOOD_GROUPS.includes(d.b) ? d.b : '', p: t(d.p, 24), m: t(d.m, 160), l: t(d.l, 80) };
    if (Number.isInteger(d.a) && d.a >= 0 && d.a < 130) { out.a = d.a; out.y = Number.isInteger(d.y) ? d.y : null; }
    if (d.e && typeof d.e === 'object') out.e = { n: t(d.e.n, 60), r: t(d.e.r, 30), p: t(d.e.p, 24) };
    return out;
  } catch { return null; }
}
/** The card page's address with the details. base: the app's address (ending in "/"). */
export const cardUrl = (d, base) => `${new URL('card.html', base).href}#${encodeCard(d)}`;
/** A phone number for a tel: link (digits and a leading +). */
export const telHref = (p) => `tel:${String(p).replace(/[^\d+]/g, '')}`;
