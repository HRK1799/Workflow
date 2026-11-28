import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cropRect, clampOffset } from '../src/cropper.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);

test('a landscape photo at zoom 1 crops its centre square', () => {
  const r = cropRect({ w: 4000, h: 3000, view: 300, zoom: 1, x: 0, y: 0 });
  near(r.size, 3000); near(r.sx, 500); near(r.sy, 0);
});

test('dragging moves the crop, but never past the photo edge', () => {
  const right = cropRect({ w: 4000, h: 3000, view: 300, zoom: 1, x: -1000, y: 0 });
  near(right.sx, 1000); near(right.sy, 0);
  assert.deepEqual(clampOffset({ w: 4000, h: 3000, view: 300, zoom: 1, x: 0, y: 50 }), { x: 0, y: 0 });
});

test('zooming in crops a smaller square around the centre', () => {
  const r = cropRect({ w: 3000, h: 3000, view: 300, zoom: 2, x: 0, y: 0 });
  near(r.size, 1500); near(r.sx, 750); near(r.sy, 750);
});

test('a portrait photo dragged down shows its top', () => {
  const r = cropRect({ w: 1000, h: 2000, view: 200, zoom: 1, x: 0, y: 9999 });
  near(r.sy, 0); near(r.size, 1000);
});
