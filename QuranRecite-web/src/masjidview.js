// The Masjids tab: masjids near you (OpenStreetMap), and adding a missing one as a public note that mappers verify.
import { masjidsAround, nearest, distanceKm, mappedNear, validateMasjid, noteText, createNote, noteStatus } from './masjids.js';
import { savedLocation, requestLocation } from './location.js';
import { net, networkAvailable, follows, refreshFollows, pageUrl, deskUrl } from './masjidnet.js';
import { networkArea, withoutNetwork, nextJamaat, isStale, clock } from './masjidtimes.js';
import { icon } from './icons.js';
import { TEXT } from './masjidtext.js';

const $ = (id) => document.getElementById(id);
const MINE = 'masjidNotes';
const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
const directions = (m) => (isApple ? `https://maps.apple.com/?daddr=${m.lat},${m.lng}` : `https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}`);
const km = (x) => (x < 1 ? `${Math.round(x * 1000)} m` : `${x.toFixed(1)} km`);

function mine() { try { return JSON.parse(localStorage.getItem(MINE) ?? '[]'); } catch { return []; } }
function saveMine(list) { try { localStorage.setItem(MINE, JSON.stringify(list)); } catch { /* this visit only */ } }

function link(href, text) {
  return Object.assign(document.createElement('a'), { href, textContent: text, target: '_blank', rel: 'noopener' });
}

const FACILITIES = ['women', 'wudu', 'toilets', 'parking', 'wheelchair', 'classes', 'funeral'];
const here = (href, textContent) => Object.assign(document.createElement('a'), { href, textContent });
/** A verified masjid: its next jamaat (unless nobody has confirmed the times lately), and its page. */
function networkRow(m) {
  const li = Object.assign(document.createElement('li'), { className: 'in-network' });
  const title = Object.assign(document.createElement('a'), { className: 'masjid-name', href: pageUrl(m.id), textContent: m.name, dir: 'auto' });
  const badge = Object.assign(document.createElement('span'), { className: 'masjid-verified', innerHTML: icon('shield') });
  badge.append('Verified');
  const n = isStale(m) ? null : nextJamaat(m);
  const next = Object.assign(document.createElement('p'), { className: 'masjid-next', textContent: n ? `${TEXT[n.k][0]} jamaat ${n.tomorrow ? 'tomorrow ' : ''}${clock(n.min)}` : 'Times not confirmed lately' });
  const meta = Object.assign(document.createElement('p'), { className: 'masjid-meta', textContent: [m.km == null ? '' : `${km(m.km)} ${m.dir}`, m.address, m.city].filter(Boolean).join(' · ') });
  const links = Object.assign(document.createElement('div'), { className: 'masjid-links' });
  links.append(here(pageUrl(m.id), 'All times'), link(directions(m), 'Directions ↗'));
  li.append(title, badge, next, meta, links);
  return li;
}

/** A masjid from the map. */
function mapRow(m) {
  const li = document.createElement('li');
  const title = document.createElement('div');
  title.append(Object.assign(document.createElement('span'), { className: 'masjid-name', textContent: m.name ?? `Unnamed ${m.kind.toLowerCase()}` }));
  if (m.nameAr) title.append(Object.assign(document.createElement('span'), { className: 'masjid-ar', lang: 'ar', dir: 'rtl', textContent: m.nameAr }));
  const meta = Object.assign(document.createElement('p'), { className: 'masjid-meta', textContent: [`${km(m.km)} ${m.dir}`, m.kind, m.address].filter(Boolean).join(' · ') });
  const links = Object.assign(document.createElement('div'), { className: 'masjid-links' });
  links.append(link(directions(m), 'Directions ↗'), link(m.osm, 'View on OpenStreetMap ↗'));
  if (networkAvailable()) links.append(here(deskUrl(`?${new URLSearchParams({ register: 1, name: m.name ?? '', place: `${m.lat}, ${m.lng}` })}`), 'Is this your masjid?'));
  li.append(title, meta, links);
  return li;
}

export function initMasjids() {
  let results = [], everyone = []; // the list shown, and everything it was picked from
  /** The list, or with a facility chosen the verified masjids that have it (the map does not say). */
  function draw() {
    const f = $('masjidFacility').value;
    const rows = f ? everyone.filter((m) => m.facilities?.includes(f)) : results;
    $('masjidFacility').hidden = !networkAvailable() || !everyone.some((m) => m.verifiedAt);
    $('masjidList').replaceChildren(...(f && !rows.length ? [Object.assign(document.createElement('li'), { textContent: 'No verified masjid in this list has said it has this.' })] : (f && exact ? nearest(rows, exact.lat, exact.lng) : rows).map((m) => (m.verifiedAt ? networkRow(m) : mapRow(m)))));
  }
  let exact = null; // the precise position for distances: on this phone only

  async function find() {
    const b = $('findMasjids');
    b.disabled = true;
    $('masjidStatus').textContent = 'Finding your location…';
    try {
      exact = savedLocation() ?? await requestLocation();
      $('masjidStatus').textContent = 'Searching the map… (this can take up to 30 seconds)';
      $('masjidList').setAttribute('aria-busy', 'true');
      $('masjidList').replaceChildren(...[0, 1, 2].map(() => Object.assign(document.createElement('li'), { className: 'skeleton skeleton-row', ariaHidden: 'true' })));
      // The map and the network together: one of them failing still shows the other.
      const [map, network] = await Promise.allSettled([masjidsAround(exact.lat, exact.lng), networkAvailable() ? net.near(networkArea(exact.lat, exact.lng)) : []]);
      const verified = network.status === 'fulfilled' ? network.value : [];
      if (map.status === 'rejected' && !verified.length) throw map.reason;
      const { list: mapped, fromCache } = map.status === 'fulfilled' ? map.value : { list: [], fromCache: false };
      const list = [...verified, ...withoutNetwork(mapped, verified, distanceKm)];
      const near = nearest(list, exact.lat, exact.lng);
      $('masjidStatus').textContent = near.length
        ? `${list.length} mapped in your area${fromCache ? ' (saved today)' : ''}; the nearest ${near.length} first.`
        : 'No masjids are mapped around here yet. You can add one below.';
      results = near; everyone = list; draw();
    } catch (e) {
      $('masjidStatus').textContent = e.message;
      $('masjidList').replaceChildren();
    }
    $('masjidList').setAttribute('aria-busy', 'false');
    b.disabled = false;
  }
  $('findMasjids').onclick = find;

  // Adding a missing masjid.
  const form = () => ({
    name: $('mName').value, kind: $('mKind').value, jumuah: $('mJumuah').value, details: $('mDetails').value,
    lat: $('mLat').value === '' ? NaN : Number($('mLat').value), lng: $('mLng').value === '' ? NaN : Number($('mLng').value),
    confirmed: $('mConfirm').checked,
  });
  $('mHere').onclick = () => {
    if (!navigator.geolocation) return;
    $('mHere').disabled = true;
    navigator.geolocation.getCurrentPosition((p) => {
      $('mLat').value = p.coords.latitude.toFixed(5);
      $('mLng').value = p.coords.longitude.toFixed(5);
      $('mHere').disabled = false;
    }, () => { $('mHere').disabled = false; $('mProblems').replaceChildren(Object.assign(document.createElement('li'), { textContent: 'Your position could not be read; enter the coordinates instead.' })); },
    { enableHighAccuracy: true, timeout: 20000 });
  };

  $('addMasjid').onsubmit = async (e) => {
    e.preventDefault();
    $('mResult').textContent = '';
    const f = form();
    const problems = validateMasjid(f);
    $('mProblems').replaceChildren(...problems.map((p) => Object.assign(document.createElement('li'), { textContent: p })));
    if (problems.length) return;
    // Is it already on the map? (a check of the rounded area around the masjid, not the learner)
    $('mResult').textContent = 'Checking the map for this masjid…';
    try {
      const { list } = await masjidsAround(f.lat, f.lng);
      const dup = mappedNear(list, f.lat, f.lng);
      if (dup.length) {
        $('mResult').textContent = '';
        $('mProblems').replaceChildren(Object.assign(document.createElement('li'), { textContent: `Already on the map within ${Math.round(dup[0].km * 1000)} m: ${dup[0].name ?? 'an unnamed masjid'}. If its details are wrong, open it on OpenStreetMap and add a note there.` }));
        return;
      }
      $('mResult').textContent = '';
    } catch {
      $('mResult').textContent = 'The map could not be checked for duplicates just now; you can still send.';
    }
    $('mText').textContent = noteText(f);
    $('mEditor').href = `https://www.openstreetmap.org/edit#map=19/${f.lat}/${f.lng}`;
    $('addMasjid').hidden = true;
    $('mPreview').hidden = false;
  };
  $('mCancel').onclick = () => { $('mPreview').hidden = true; $('addMasjid').hidden = false; };
  $('mSend').onclick = async () => {
    const f = form();
    $('mSend').disabled = true;
    try {
      const note = await createNote(f);
      saveMine([{ id: note.id, url: note.url, name: f.name.trim(), at: Date.now(), status: 'open' }, ...mine()]);
      $('mResult').replaceChildren('Sent. Thank you! Mappers will check it: ', link(note.url, `note #${note.id} ↗`));
      $('addMasjid').reset();
      $('mPreview').hidden = true;
      $('addMasjid').hidden = false;
      renderMine();
    } catch (e) {
      $('mResult').textContent = `Not sent: ${e.message}`;
    }
    $('mSend').disabled = false;
  };

  function renderMine() {
    const list = mine();
    $('mySubmissions').hidden = list.length === 0;
    $('mineList').replaceChildren(...list.map((n) => {
      const li = document.createElement('li');
      li.append(link(n.url, `${n.name} · note #${n.id}`), ` — ${n.status === 'closed' ? '✓ handled by a mapper' : 'waiting for a mapper'}`);
      return li;
    }));
  }
  $('refreshMine').onclick = async () => {
    const list = mine();
    for (const n of list) { try { n.status = await noteStatus(n.id); } catch { /* keep the last known */ } }
    saveMine(list);
    renderMine();
  };
  renderMine();

  // ---- The masjid network: the ones you follow, a search of verified masjids, and the committees' desk ----
  setTimeout(refreshFollows, 5000); // the server is told again, once a day, what this phone follows
  $('masjidFacility').append(...FACILITIES.map((k) => new Option(TEXT[k][0], k)));
  $('masjidFacility').onchange = draw;
  $('masjidSearch').hidden = $('masjidDeskCard').hidden = !networkAvailable();
  $('openMasjidDesk').onclick = () => { location.href = deskUrl(); };
  $('masjidSearch').onsubmit = async (e) => {
    e.preventDefault();
    const q = $('masjidQ').value.trim();
    if (q.length < 2) { $('masjidStatus').textContent = 'Type at least 2 letters or numbers.'; return; }
    $('masjidStatus').textContent = 'Searching…';
    try {
      const list = await net.search(q);
      results = everyone = list; draw();
      $('masjidStatus').textContent = list.length ? `${list.length} verified masjid${list.length === 1 ? '' : 's'} found.` : 'No verified masjid matches yet. Try “Find masjids near me” for every masjid on the map.';
    } catch { $('masjidStatus').textContent = 'The search could not be done. Check your connection and try again.'; }
  };
  /** The masjids followed on this phone, with their next jamaat once loaded. */
  async function show() {
    const mine_ = follows();
    $('myMasjids').hidden = !mine_.length || !networkAvailable();
    if ($('myMasjids').hidden) return;
    refreshFollows();
    const rows = await Promise.all(mine_.map((f) => net.one(f.id).then(networkRow, (err) => {
      const li = document.createElement('li');
      li.append(Object.assign(here(pageUrl(f.id), f.name || 'Masjid'), { className: 'masjid-name' }),
        Object.assign(document.createElement('p'), { className: 'masjid-meta', textContent: err.status === 404 ? 'Its page is not open right now.' : 'Could not be loaded. Check your connection.' }));
      return li;
    })));
    $('myMasjidList').replaceChildren(...rows);
  }
  return { show };
}
