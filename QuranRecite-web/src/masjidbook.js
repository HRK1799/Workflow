// The accounts on the masjid desk: starting them, entering money in and out, approving, correcting, closing a month,
// the picture for WhatsApp and the yearly file. The server (QuranRecite-push/src/book.js) enforces every rule.
import { upload, fileProblem, saveFile } from './qa.js';
import { net } from './masjidnet.js';
import { t, say, dateText } from './masjidtext.js';
import { el } from './masjidui.js';
import { btn, card, note, field, input, select, check, run } from './masjidform.js';
import { FUNDS, IN, OUT, rupees, fundName, catName, monthName, monthView, monthPicker, drawMonth, csv } from './masjidmoney.js';

const COUNTED = ['friday', 'box'];
const money = (value = '') => input(value, { inputMode: 'decimal', autocomplete: 'off', placeholder: '₹' });
const newRef = () => [...crypto.getRandomValues(new Uint8Array(10))].map((x) => x.toString(16).padStart(2, '0')).join('');
const back = (label, go) => btn('link-like', '', `${document.documentElement.dir === 'rtl' ? '→' : '←'} ${label}`, go);

/** A photo made smaller before it is sent (which also takes out where it was taken); anything else as it is. */
async function lighter(f) {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return f;
  try {
    const img = await createImageBitmap(f), k = Math.min(1, 1800 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.82); });
    return b ? new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
  } catch { return f; }
}

/** Opens masjid m's accounts in `view`; done() goes back to the masjid. */
export function openBook(view, m, done) {
  let month = '', b = null;
  const top = () => { const c = card(''); const h = el('h2', 'mj-name', m.name); h.dir = 'auto'; c.append(back(t('back'), done), h, el('p', 'mj-place', t('accounts'))); return c; };
  const load = async (said = '') => {
    try { b = await net.book(m.id, month); } catch (e) { view.replaceChildren(top(), card('', el('p', 'say error', say(e.message)), btn('primary', 'refresh', t('retry'), () => load()))); return; }
    month = b.month ?? '';
    draw(said);
  };
  const team = () => b.role === 'lead' || b.role === 'helper';

  // ---- Starting ----
  function openingFields() {
    const get = {};
    const f = el('div', 'form-stack');
    for (const k of FUNDS) { get[k] = { cash: money(), bank: money() }; const s = el('fieldset'); s.append(el('legend', '', fundName(k)), ...field(t('cash'), get[k].cash), ...field(t('bank'), get[k].bank)); f.append(s); }
    f.value = () => Object.fromEntries(FUNDS.map((k) => [k, { cash: get[k].cash.value, bank: get[k].bank.value }]));
    return f;
  }
  function setupCard() {
    if (b.role !== 'lead') return card(t('setupTitle'), el('p', '', t('setupWait')));
    const now = b.today.slice(0, 7), months = []; let [y, n] = now.split('-').map(Number);
    for (let i = 0; i < 12; i += 1) { const k = `${y}-${String(n).padStart(2, '0')}`; months.push([k, monthName(k)]); n -= 1; if (!n) { n = 12; y -= 1; } }
    const start = select(months, now), open = openingFields(), limit = money('2000'), pub = check(t('showPublic'), true), p = note(), f = el('div', 'form-stack');
    const go = btn('primary wide', '', t('startBtn'), () => run(go, p, async () => { await net.bookSetup(m.id, { start: start.value, opening: open.value(), billLimit: limit.value, public: pub.input.checked }); await load(t('entered')); }));
    f.append(...field(t('startMonth'), start), open, ...field(t('billLimit'), limit), pub, go, p);
    return card(t('setupTitle'), el('p', '', t('setupText')), f);
  }
  function againCard() {
    const open = openingFields(), p = note(), d = el('details', 'card');
    const go = btn('primary', '', t('sendApproval'), () => run(go, p, async () => { await net.bookSetup(m.id, { again: true, opening: open.value() }); await load(t('entered')); }));
    d.append(el('summary', '', t('openingAgain')), open, go, p);
    return d;
  }

  // ---- What there is now ----
  function handCard() {
    const x = b.months[0], c = card(t('inHand')), total = FUNDS.reduce((a, k) => a + x.funds[k].end, 0);
    const big = el('p', 'mj-total'); big.append(el('bdi', '', rupees(total)));
    const dl = el('dl'), line = (k, v) => { const dd = el('dd'); dd.append(el('bdi', '', rupees(v))); dl.append(el('dt', '', k), dd); };
    line(t('cash'), x.cash); line(t('bank'), x.bank);
    for (const k of FUNDS) if (k !== 'general' && x.funds[k].end) line(fundName(k), x.funds[k].end);
    c.append(big, dl);
    if (team()) {
      const r = el('div', 'mj-actions');
      r.append(btn('primary', 'plus', t('moneyIn'), () => showForm('in')), btn('', 'wallet', t('moneyOut'), () => showForm('out')), btn('', 'refresh', t('moveMoney'), () => showForm('move')));
      c.append(r);
    } else c.append(el('p', 'note', t('viewOnly')));
    if (b.leads < 2) c.append(el('p', 'mj-plan', t('onlyLead')));
    return c;
  }

  // ---- Entering ----
  function showForm(kind) {
    const p = note(), f = el('div', 'form-stack'), ref = newRef(), bills = [];
    const amount = money(), date = input(b.today, { type: 'date', max: b.today, min: `${b.firstOpen}-01` });
    const cat = select((kind === 'in' ? IN : OUT).map((k) => [k, catName(k)]), kind === 'in' ? 'friday' : 'power');
    const fund = select(FUNDS.map((k) => [k, fundName(k)]), 'general');
    const how = select(kind === 'move' ? [['cash', t('toBank')], ['bank', t('toCash')]] : [['cash', t('cash')], ['bank', t('bank')]], 'cash');
    const c1 = input('', { maxLength: 60 }), c2 = input('', { maxLength: 60 }), about = Object.assign(el('textarea'), { maxLength: 300, rows: 2 });
    const count = el('div', 'form-stack'); count.append(...field(t('counted1'), c1), ...field(t('counted2'), c2));
    const fundBox = el('div', 'form-stack'); fundBox.append(...field(t('fund'), fund));
    const zakat = el('p', 'mj-plan', t('zakatNote'));
    const sync = () => {
      if (kind === 'in' && cat.value === 'zakat') fund.value = 'zakat'; else if (kind === 'in' && fund.value === 'zakat' && cat.value !== 'difference') fund.value = 'general';
      fundBox.hidden = kind === 'in' && cat.value === 'zakat';
      count.hidden = !(kind === 'in' && how.value === 'cash' && COUNTED.includes(cat.value));
      zakat.hidden = fund.value !== 'zakat';
    };
    cat.onchange = () => { if (kind === 'out' && cat.value === 'building' && b.months[0].funds.building.end > 0) fund.value = 'building'; sync(); };
    fund.onchange = how.onchange = sync;
    if (kind !== 'move') f.append(...field(t('what'), cat));
    f.append(...field(t('amount'), amount), ...field(t('how'), how), count, ...field(t('date'), date), fundBox, zakat);
    if (kind === 'out' && b.files) {
      const list = el('ul', 'mj-files'), pick = Object.assign(el('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/heic,application/pdf', hidden: true });
      const show = () => { list.replaceChildren(...bills.map((x) => { const li = el('li', 'mj-row'); li.append(el('span', '', x.name), btn('small-btn', '', t('remove'), () => { bills.splice(bills.indexOf(x), 1); show(); })); return li; })); add.disabled = bills.length >= 3; };
      const add = btn('', 'camera', t('bill'), () => pick.click());
      pick.onchange = async () => {
        const raw = pick.files[0]; pick.value = '';
        if (!raw) return;
        await run(add, p, async () => { const x = await lighter(raw), bad = fileProblem(x); if (bad) throw new Error(bad); const r = await upload(x, x.name, null, `/masjids/${m.id}/bills`); bills.push({ key: r.key, name: x.name }); p.textContent = ''; });
        show();
      };
      f.append(list, add, pick, el('p', 'note', t('billNeed', rupees(b.settings.billLimit))));
    }
    f.append(...field(t('noteTeam'), about));
    const go = btn('primary wide', '', t('sendApproval'), () => run(go, p, async () => {
      await net.enter(m.id, { kind, cat: cat.value, fund: fund.value, how: how.value, amount: amount.value, date: date.value, note: about.value, counted: [c1.value, c2.value], bills: bills.map((x) => x.key), ref });
      month = date.value.slice(0, 7); await load(t('entered')); scrollTo(0, 0);
    }));
    f.append(go, p);
    sync();
    const c = card(''); c.append(back(t('back'), () => draw()), el('h2', '', t({ in: 'moneyIn', out: 'moneyOut', move: 'moveMoney' }[kind])), f);
    view.replaceChildren(c); scrollTo(0, 0);
  }

  // ---- Entries ----
  const title = (e) => (e.kind === 'move' ? t((e.how === 'cash') ? 'toBank' : 'toCash') : e.kind === 'open' ? t('opening') : catName(e.cat));
  const minus = (e) => (e.kind === 'out' ? -e.amount : e.amount);
  function row(e, ...extra) {
    const li = el('div', `mj-entry${e.status === 'declined' || e.status === 'withdrawn' ? ' off' : ''}`), h = el('div', 'mj-entry-top');
    const amount = el('b', e.kind === 'move' ? '' : minus(e) < 0 ? 'minus' : 'plus'); amount.append(el('bdi', '', rupees(minus(e))));
    h.append(el('b', '', title(e)), amount);
    const parts = [`${dateText(e.date)}`, t(e.how), e.fund !== 'general' ? fundName(e.fund) : ''].filter(Boolean);
    if (e.kind === 'move') parts.splice(1, 1);
    li.append(h, el('small', '', `${t('no')} ${e.id} · ${parts.join(' · ')}`));
    if (e.cancels) li.append(el('span', 'mj-tag wait', t('aFix', e.cancels)));
    if (e.fixedBy) li.append(el('span', 'mj-tag wait', t(e.fixing ? 'aFixing' : 'aFixed', e.fixedBy)));
    if (e.status === 'declined' || e.status === 'withdrawn') li.append(el('span', 'mj-tag off', t(e.status === 'declined' ? 'aDeclined' : 'aWithdrawn')));
    if (e.note) { const x = el('p', '', e.note); x.dir = 'auto'; li.append(x); }
    if (e.reason) { const x = el('p', '', t('reason', e.reason)); x.dir = 'auto'; li.append(x); }
    if (e.counted.length) li.append(el('small', '', t('countedBy', ...e.counted)));
    li.append(el('small', '', [t('enteredBy', e.name || t('someone')), e.status === 'approved' ? t('approvedBy', e.byName || t('someone')) : ''].filter(Boolean).join(', ')));
    if (e.bills.length) { const s = el('p', 'mj-bills'); e.bills.forEach((x) => { const a = el('a', '', x.name); a.href = x.url; a.target = '_blank'; a.rel = 'noopener'; s.append(a); }); li.append(s); }
    li.append(...extra);
    return li;
  }
  /** A button that opens a reason and sends it. */
  function reasoned(label, ask, sendLabel, p, work, text = '') {
    const d = el('details'), why = input('', { maxLength: 300 }), f = el('div', 'form-stack');
    const go = btn('', '', sendLabel, () => run(go, p, () => work(why.value)));
    if (text) f.append(el('p', 'note', text));
    f.append(...field(ask, why), go); d.append(el('summary', '', label), f);
    return d;
  }
  function waitingCard() {
    const c = card(t('waiting', b.waiting.length));
    c.append(...b.waiting.map((e) => {
      const p = note();
      if (e.mine) { const x = btn('small-btn', '', t('takeBack'), () => run(x, p, async () => { await net.entry(m.id, e.id, 'withdraw'); await load(t('saved')); })); return row(e, ...(b.role === 'lead' ? [el('small', '', t('yourOwn'))] : []), x, p); }
      if (b.role !== 'lead') return row(e);
      const ok = btn('primary', 'check', t('approve'), () => run(ok, p, async () => { await net.entry(m.id, e.id, 'approve'); await load(t('saved')); }));
      return row(e, ok, reasoned(t('decline'), t('why'), t('decline'), p, async (why) => { await net.entry(m.id, e.id, 'decline', why); await load(t('saved')); }), p);
    }));
    return c;
  }
  function monthCard() {
    const x = b.months.find((k) => k.month === month), c = card(t('month'));
    c.append(monthPicker(b.months, month, (k) => { month = k; load(); }), monthView(x));
    const p = note(), out = el('div');
    const pic = btn('', 'share', t('picture'), () => run(pic, p, async () => {
      const canvas = await drawMonth(x, m.name), blob = await new Promise((r) => { canvas.toBlob(r, 'image/png'); });
      const name = `accounts-${x.month}.png`, file = new File([blob], name, { type: 'image/png' });
      const img = Object.assign(el('img', 'mj-poster'), { src: URL.createObjectURL(blob), alt: t('picTitle', monthName(x.month)) });
      const share = btn('primary wide', 'share', t('sharePic'), async () => { if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } } saveFile(blob, name); });
      out.replaceChildren(img, share, btn('wide', 'download', t('download'), () => saveFile(blob, name))); p.textContent = '';
    }));
    c.append(pic, p, out);
    return c;
  }
  function entriesCard() {
    const c = card(t('entries'));
    if (!b.entries.length) c.append(el('p', 'note', t('nothing')));
    c.append(...b.entries.map((e) => {
      const p = note();
      if (!team() || e.status !== 'approved' || e.cancels || e.fixedBy) return row(e);
      return row(e, reasoned(t('correctIt'), t('whatWrong'), t('askCorrect'), p, async (why) => { await net.entry(m.id, e.id, 'correct', why); await load(t('entered')); scrollTo(0, 0); }, t('correctText')), p);
    }));
    return c;
  }
  function closeCard() {
    const p = note(), cash = money(), bank = money(), f = el('div', 'form-stack');
    const go = btn('primary', 'lock', t('closeBtn'), () => run(go, p, async () => { await net.closeMonth(m.id, { month: b.closable, cash: cash.value, bank: bank.value }); month = b.closable; await load(t('closedOk')); scrollTo(0, 0); }));
    f.append(...field(t('cashEnd'), cash), ...field(t('bankEnd'), bank), go, p);
    return card(t('closeTitle', monthName(b.closable)), el('p', '', t('closeText')), f);
  }
  function settingsCard() {
    const d = el('details', 'card'), p = note(), limit = money(String(b.settings.billLimit / 100)), pub = check(t('showPublic'), b.settings.public), f = el('div', 'form-stack');
    const save = btn('', '', t('save'), () => run(save, p, async () => { await net.bookChange(m.id, { billLimit: limit.value, public: pub.input.checked }); await load(t('saved')); }));
    const fy = (k) => { const [y, n] = k.split('-').map(Number); return n < 4 ? y - 1 : y; }, years = [];
    for (let y = fy(b.today); y >= fy(b.settings.start); y -= 1) years.push([String(y), `${y}–${String(y + 1).slice(2)}`]);
    const year = select(years, years[0][0]);
    const get = btn('', 'download', t('downloadYear'), () => run(get, p, async () => { const y = Number(year.value); saveFile(new Blob([csv(await net.bookExport(m.id, `${y}-04-01`, `${y + 1}-03-31`))], { type: 'text/csv;charset=utf-8' }), `accounts-${y}-${y + 1}.csv`); p.textContent = ''; }));
    f.append(...field(t('billLimit'), limit), pub, save, ...field(t('yearFile'), year), get, el('p', 'note', t('yearNote')), p);
    d.append(el('summary', '', t('bookSettings')), f);
    return d;
  }

  function draw(said = '') {
    const head = top(), p = note(); head.append(p); if (said) p.show(said);
    if (!b.settings.start) { view.replaceChildren(head, setupCard()); return; }
    const lead = b.role === 'lead';
    view.replaceChildren(...[head, handCard(), b.waiting.length && waitingCard(), lead && !b.openings && againCard(), lead && b.closable && closeCard(), monthCard(), entriesCard(), lead && settingsCard()].filter(Boolean));
  }
  view.replaceChildren(top(), card('', el('p', 'note', t('loading'))));
  scrollTo(0, 0);
  load();
}
