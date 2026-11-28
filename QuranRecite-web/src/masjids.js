// The masjid network, from OpenStreetMap (© OpenStreetMap contributors, ODbL). Finding: the app sends only an area
// rounded to about 10 km to an Overpass server, then sorts by distance on the phone, so the exact position stays on
// the device. Adding: a public OpenStreetMap note at the masjid's place, which local mappers verify and map.

/** Public Overpass servers, asked at the same time; the first good answer wins and the others are cancelled. */
export const OVERPASS_SERVERS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
export const NOTES_API = 'https://api.openstreetmap.org/api/0.6/notes';
const CACHE_KEY = 'masjidAreas';
const CACHE_MS = 24 * 3600000;

/** The area sent: centred on the position rounded to 0.1° (about 11 km), 0.1° of latitude each way (about 22 km
 * across), so it always holds the learner and the masjids around them. */
export function roundedArea(lat, lng) {
  const cLat = Math.round(lat * 10) / 10;
  const cLng = Math.round(lng * 10) / 10;
  const dLat = 0.1;
  const dLng = Math.min(1, 0.1 / Math.max(0.2, Math.cos((cLat * Math.PI) / 180)));
  const r = (x) => Math.round(x * 1000) / 1000;
  return { key: `${cLat},${cLng}`, s: r(cLat - dLat), w: r(cLng - dLng), n: r(cLat + dLat), e: r(cLng + dLng) };
}

/** Every masjid of the area: no cap, since the server's order is not by distance (a dense city has thousands). */
export function overpassQuery({ s, w, n, e }) {
  return `[out:json][timeout:25];nwr["amenity"="place_of_worship"]["religion"="muslim"](${s},${w},${n},${e});out center tags;`;
}

export function distanceKm(lat1, lng1, lat2, lng2) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function bearingDeg(lat1, lng1, lat2, lng2) {
  const r = (d) => (d * Math.PI) / 180;
  const y = Math.sin(r(lng2 - lng1)) * Math.cos(r(lat2));
  const x = Math.cos(r(lat1)) * Math.sin(r(lat2)) - Math.sin(r(lat1)) * Math.cos(r(lat2)) * Math.cos(r(lng2 - lng1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export const compassPoint = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];

/** Overpass JSON to masjids: { id, osm, lat, lng, name, nameAr, kind, address }. */
export function parseMasjids(json) {
  return (json?.elements ?? []).map((el) => {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const t = el.tags ?? {};
    const address = [t['addr:housenumber'] && t['addr:street'] ? `${t['addr:housenumber']} ${t['addr:street']}` : t['addr:street'], t['addr:suburb'], t['addr:city']].filter(Boolean).join(', ');
    return {
      id: `${el.type}/${el.id}`,
      osm: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      lat, lng,
      name: t['name:en'] || t.name || null,
      nameAr: t['name:ar'] && t['name:ar'] !== t.name ? t['name:ar'] : (t.name && /[؀-ۿ]/.test(t.name) && t['name:en'] ? t.name : null),
      kind: /musalla|prayer_room/i.test(`${t['place_of_worship'] ?? ''} ${t.building ?? ''}`) ? 'Musalla' : 'Masjid',
      address,
    };
  }).filter(Boolean);
}

/** Nearest first, with distance and direction from the exact position (computed here, never sent). */
export function nearest(list, lat, lng, max = 40) {
  return list
    .map((m) => ({ ...m, km: distanceKm(lat, lng, m.lat, m.lng), dir: compassPoint(bearingDeg(lat, lng, m.lat, m.lng)) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, max);
}

function readCache(storage, key, now) {
  try {
    const c = JSON.parse(storage.getItem(CACHE_KEY) ?? '{}')[key];
    return c && now - c.at < CACHE_MS ? c.list : null;
  } catch { return null; }
}
function writeCache(storage, key, list, now) {
  try {
    const all = JSON.parse(storage.getItem(CACHE_KEY) ?? '{}');
    all[key] = { at: now, list };
    for (const k of Object.keys(all)) if (now - all[k].at > CACHE_MS) delete all[k];
    storage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch { /* no cache */ }
}

/** The masjids of the rounded area around a position, from the cache or the first Overpass server that answers. */
export async function masjidsAround(lat, lng, { fetchImpl = fetch, storage = globalThis.localStorage, now = Date.now(), timeoutMs = 30000 } = {}) {
  const area = roundedArea(lat, lng);
  const cached = readCache(storage, area.key, now);
  if (cached) return { list: cached, area, fromCache: true };
  const body = `data=${encodeURIComponent(overpassQuery(area))}`;
  const controllers = OVERPASS_SERVERS.map(() => new AbortController());
  const timer = setTimeout(() => controllers.forEach((c) => c.abort()), timeoutMs);
  try {
    const list = await Promise.any(OVERPASS_SERVERS.map(async (server, i) => {
      const res = await fetchImpl(server, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
        signal: controllers[i].signal,
      });
      if (!res.ok) throw new Error(`map server ${res.status}`);
      const json = await res.json();
      if (!Array.isArray(json?.elements)) throw new Error('map server sent no list');
      return parseMasjids(json);
    }));
    writeCache(storage, area.key, list, now);
    return { list, area, fromCache: false };
  } catch {
    throw new Error('The masjid map did not answer in time (its free servers are sometimes busy). Please try again in a minute.');
  } finally {
    clearTimeout(timer);
    controllers.forEach((c) => c.abort()); // stop the slower servers
  }
}

/** Masjids already mapped within `meters` of a point (the duplicate check before adding one). */
export const mappedNear = (list, lat, lng, meters = 150) => nearest(list, lat, lng, 5).filter((m) => m.km * 1000 <= meters);

/** Checks the add-a-masjid form; returns a list of problems (empty when it can be sent). */
export function validateMasjid(f) {
  const problems = [];
  const name = (f.name ?? '').trim();
  if (name.length < 2 || name.length > 120) problems.push('Enter the masjid’s name (2 to 120 characters).');
  if (!Number.isFinite(f.lat) || !Number.isFinite(f.lng) || Math.abs(f.lat) > 90 || Math.abs(f.lng) > 180 || (f.lat === 0 && f.lng === 0)) {
    problems.push('Add the masjid’s location: use your position at the masjid, or enter its coordinates.');
  }
  if ((f.details ?? '').length > 500) problems.push('Keep the details under 500 characters.');
  if (/\+?\d[\d\s-]{8,}\d/.test(f.details ?? '')) problems.push('Please leave phone numbers out: the note is public.');
  if (!f.confirmed) problems.push('Confirm that the masjid exists at this place.');
  return problems;
}

/** The text of the public OpenStreetMap note. */
export function noteText(f) {
  const jumuah = { yes: 'yes', no: 'no' }[f.jumuah] ?? 'not sure';
  return [
    `Missing ${f.kind === 'Musalla' ? 'musalla (prayer room)' : 'masjid (mosque)'} reported in the Quran Recite app.`,
    `Name: ${f.name.trim()}`,
    `Jumu'ah prayer: ${jumuah}`,
    f.details?.trim() ? `Details: ${f.details.trim()}` : null,
    'Suggested tags: amenity=place_of_worship, religion=muslim' + (f.kind === 'Musalla' ? '' : `, name=${f.name.trim()}`),
    'Please check on the ground or with imagery before mapping.',
  ].filter(Boolean).join('\n');
}

/** Posts the note (anonymous notes are allowed by OpenStreetMap). Returns { id, url }. */
export async function createNote(f, { fetchImpl = fetch } = {}) {
  const body = new URLSearchParams({ lat: String(f.lat), lon: String(f.lng), text: noteText(f) });
  const res = await fetchImpl(`${NOTES_API}.json`, { method: 'POST', body });
  if (!res.ok) throw new Error(`OpenStreetMap answered ${res.status}: ${(await res.text()).slice(0, 160)}`);
  const id = (await res.json())?.properties?.id;
  if (!id) throw new Error('OpenStreetMap did not return a note number.');
  return { id, url: `https://www.openstreetmap.org/note/${id}` };
}

/** A note's status: 'open' (waiting for a mapper) or 'closed' (handled). */
export async function noteStatus(id, { fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${NOTES_API}/${id}.json`);
  if (!res.ok) throw new Error(`OpenStreetMap answered ${res.status}`);
  return (await res.json())?.properties?.status ?? 'unknown';
}
