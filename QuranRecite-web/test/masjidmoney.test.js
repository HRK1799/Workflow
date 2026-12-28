import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rupees, csv, IN, OUT, catName, sorted } from '../src/masjidmoney.js';
import * as server from '../../QuranRecite-push/src/book.js';

test('amounts are grouped the Indian way', () => {
  assert.equal(rupees(12500000), '₹1,25,000'); assert.equal(rupees(125050), '₹1,250.50'); assert.equal(rupees(-700), '−₹7'); assert.equal(rupees(0), '₹0');
});
test('the app and the server know the same types, and each has a name', () => {
  assert.deepEqual(IN, server.IN); assert.deepEqual(OUT, server.OUT);
  for (const c of [...IN, ...OUT, 'opening']) assert.notEqual(catName(c), c, c);
  assert.deepEqual(sorted({ a: 1, b: 5 }).map((x) => x[0]), ['b', 'a']);
});
test('the yearly file: cash and bank columns, and no cell runs as a formula', () => {
  const e = { id: 1, date: '2026-12-20', fund: 'general', how: 'cash', note: '', counted: [], name: 'A', byName: 'B', cancels: null, bills: [] };
  const lines = csv([{ ...e, kind: 'out', cat: 'power', amount: 50050, note: '=HYPERLINK("x"), y' }, { ...e, id: 2, kind: 'move', cat: 'move', amount: 1000 }]).split('\r\n');
  assert.ok(lines[1].startsWith('1,2026-12-20,Money out,Electricity and water,General,-500.5,0,"\'=HYPERLINK(""x""), y"'), lines[1]);
  assert.ok(lines[2].startsWith('2,2026-12-20,Moved,,General,-10,10,'), lines[2]);
});
