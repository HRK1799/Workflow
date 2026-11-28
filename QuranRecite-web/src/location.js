// The learner's location for prayer times and the Qibla: asked only when they tap, kept on this phone
// (localStorage), rounded to about 100 m, and never sent anywhere.
const KEY = 'location';
const listeners = new Set();

export function savedLocation() {
  try { const l = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return l && Number.isFinite(l.lat) && Number.isFinite(l.lng) ? l : null; } catch { return null; }
}

export function setLocation(lat, lng, source) {
  const l = { lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000, source, at: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* this visit only */ }
  for (const f of listeners) f(l);
  return l;
}

export const onLocation = (f) => listeners.add(f);

/** Asks the device for its position (call from a tap). */
export function requestLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser has no location service.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve(setLocation(p.coords.latitude, p.coords.longitude, 'device')),
      (e) => reject(new Error(e.code === 1 ? 'Location was not allowed. Allow it for this site in Settings › Safari › Location, or enter coordinates in Calculation settings.' : 'Your location could not be found. Try again, or enter coordinates in Calculation settings.')),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 6 * 3600000 },
    );
  });
}
