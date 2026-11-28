// The profile photo crop: the picked photo fills a square viewport (the same 1:1 circle the avatar shows), the
// learner drags and zooms it, and the visible square becomes the photo. Pure maths here; the screen is in
// profileview.js.

/** The image's scale in the viewport: at zoom 1 it just covers the square. */
export const coverScale = (w, h, view) => view / Math.min(w, h);

/** Keeps the image covering the viewport: the largest allowed offset of its centre on each axis. */
export function clampOffset({ w, h, view, zoom, x, y }) {
  const s = coverScale(w, h, view) * zoom;
  const mx = Math.max(0, (w * s - view) / 2);
  const my = Math.max(0, (h * s - view) / 2);
  return { x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) };
}

/** The part of the photo the viewport shows: { sx, sy, size } in the photo's own pixels. */
export function cropRect({ w, h, view, zoom, x, y }) {
  const s = coverScale(w, h, view) * zoom;
  const c = clampOffset({ w, h, view, zoom, x, y });
  const left = view / 2 + c.x - (w * s) / 2;
  const top = view / 2 + c.y - (h * s) / 2;
  return { sx: -left / s, sy: -top / s, size: view / s };
}
