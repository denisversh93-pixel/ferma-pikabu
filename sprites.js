// Обработка картинок овощей: контуры, обводка, форма для физики (чистые функции, без состояния игры).
import { OUTLINE_COLOR, SHAPE_POINTS } from './config.js';

// Расстояние (в пикселях) от каждой точки до ближайшей точки, где inside = false (приближение «фаской» 3-4)
export function distanceTo(inside, w, h) {
  const INF = 1e9;
  const dist = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) dist[i] = inside[i] ? INF : 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!dist[i]) continue;
      let v = dist[i];
      if (x > 0) v = Math.min(v, dist[i - 1] + 3);
      if (y > 0) {
        v = Math.min(v, dist[i - w] + 3);
        if (x > 0) v = Math.min(v, dist[i - w - 1] + 4);
        if (x < w - 1) v = Math.min(v, dist[i - w + 1] + 4);
      }
      dist[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!dist[i]) continue;
      let v = dist[i];
      if (x < w - 1) v = Math.min(v, dist[i + 1] + 3);
      if (y < h - 1) {
        v = Math.min(v, dist[i + w] + 3);
        if (x < w - 1) v = Math.min(v, dist[i + w + 1] + 4);
        if (x > 0) v = Math.min(v, dist[i + w - 1] + 4);
      }
      dist[i] = v;
    }
  }
  for (let i = 0; i < w * h; i++) dist[i] /= 3;
  return dist;
}

// Единая обводка толщиной t (в пикселях canvas):
// 1) меряем ширину родной внешней обводки (тёмная полоса от края внутрь),
// 2) срезаем ровно эту полосу по векторному контуру — тёмные детали внутри рисунка не трогаем,
// 3) подкладываем новую обводку заданной толщины, тоже по векторному контуру (ровная и гладкая).
// path — векторный контур картинки (в её единицах), f — масштаб картинки на canvas, pad — отступ.
export function uniformOutline(g, w, h, t, path, f, pad) {
  const band = nativeBand(g, w, h);
  if (!band) return;
  if (!path) {
    uniformOutlineRaster(g, w, h, t, band);
    return;
  }
  const cut = band / f;   // ширина срезаемой полосы в единицах картинки
  const grow = (t - band) / f; // насколько новая обводка выходит за старый край (может быть < 0)
  // Срезаем родную обводку: стираем полосу шириной cut внутрь от края
  g.save();
  g.setTransform(f, 0, 0, f, pad, pad);
  g.globalCompositeOperation = 'destination-out';
  g.lineJoin = 'round';
  g.lineWidth = cut * 2;
  g.stroke(path);
  g.restore();
  // Новая обводка — отдельным слоем: силуэт, расширенный (или суженный) на grow
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  const lg = layer.getContext('2d');
  lg.setTransform(f, 0, 0, f, pad, pad);
  lg.fillStyle = OUTLINE_COLOR;
  lg.strokeStyle = OUTLINE_COLOR;
  lg.lineJoin = 'round';
  lg.fill(path);
  if (grow > 0) {
    lg.lineWidth = grow * 2;
    lg.stroke(path);
  } else if (grow < 0) {
    lg.globalCompositeOperation = 'destination-out';
    lg.lineWidth = -grow * 2;
    lg.stroke(path);
  }
  // Подкладываем обводку под рисунок
  g.save();
  g.globalCompositeOperation = 'destination-over';
  g.drawImage(layer, 0, 0);
  g.restore();
}

// Ширина родной внешней обводки картинки (в пикселях canvas): тёмная полоса от края внутрь
// по строкам и столбцам; берём нижнюю треть (косые срезы дают более длинные отрезки)
export function nativeBand(g, w, h) {
  const d = g.getImageData(0, 0, w, h).data;
  const solid = (x, y) => d[(y * w + x) * 4 + 3] > 128;
  const dark = (x, y) => {
    const i = (y * w + x) * 4;
    return d[i + 3] > 128 && 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] < 80;
  };
  const runs = [];
  const scan = (x, y, dx, dy) => {
    while (x >= 0 && y >= 0 && x < w && y < h && !solid(x, y)) { x += dx; y += dy; }
    let k = 0;
    while (x >= 0 && y >= 0 && x < w && y < h && dark(x, y)) { k++; x += dx; y += dy; }
    if (k) runs.push(k);
  };
  for (let y = 0; y < h; y += 2) { scan(0, y, 1, 0); scan(w - 1, y, -1, 0); }
  for (let x = 0; x < w; x += 2) { scan(x, 0, 0, 1); scan(x, h - 1, 0, -1); }
  if (!runs.length) return 0;
  runs.sort((p, q) => p - q);
  return runs[Math.floor(runs.length * 0.35)];
}

// Запасной вариант без векторного контура: то же самое по пикселям (через карту расстояний)
export function uniformOutlineRaster(g, w, h, t, band) {
  const px = g.getImageData(0, 0, w, h);
  const d = px.data;
  const n = w * h;
  const solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) solid[i] = d[i * 4 + 3] > 128 ? 1 : 0;
  const din = distanceTo(solid, w, h);
  const outside = new Uint8Array(n);
  for (let i = 0; i < n; i++) outside[i] = din[i] > band ? 0 : 1;
  const toContent = distanceTo(outside, w, h);
  const oc = parseInt(OUTLINE_COLOR.slice(1), 16);
  const or = oc >> 16;
  const ogr = (oc >> 8) & 255;
  const ob = oc & 255;
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    const ca = Math.min(1, Math.max(0, din[i] - band + 0.5));
    const oa = outside[i] ? Math.min(1, Math.max(0, t + 0.5 - toContent[i])) : 1;
    const a = ca + oa * (1 - ca);
    if (a <= 0) {
      d[j + 3] = 0;
      continue;
    }
    d[j] = (d[j] * ca + or * oa * (1 - ca)) / a;
    d[j + 1] = (d[j + 1] * ca + ogr * oa * (1 - ca)) / a;
    d[j + 2] = (d[j + 2] * ca + ob * oa * (1 - ca)) / a;
    d[j + 3] = a * 255;
  }
  g.putImageData(px, 0, 0);
}

// Лучи из точки (cx, cy): на каждом — расстояние до самой дальней непрозрачной точки силуэта
export function castRays(data, w, h, cx, cy, n) {
  const maxR = Math.hypot(w, h);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let r = maxR;
    for (; r > 0; r -= 0.5) {
      const x = Math.round(cx + dx * r);
      const y = Math.round(cy + dy * r);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if (data[(y * w + x) * 4 + 3] > 128) break;
    }
    out[i] = Math.max(1, r);
  }
  return out;
}

export const centroid = (poly) => {
  let A = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    const c = x0 * y1 - x1 * y0;
    A += c;
    x += (x0 + x1) * c;
    y += (y0 + y1) * c;
  }
  return Math.abs(A) < 1 ? null : [x / (3 * A), y / (3 * A)];
};

// Выпуклая оболочка силуэта (непрозрачные пиксели), упрощённая до SHAPE_POINTS вершин,
// и центр масс получившегося многоугольника. Возвращает { pts: [[x, y]…], cx, cy } или null.
export function buildShape(data, w, h) {
  const pts = [];
  for (let y = 0; y < h; y++) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 128) {
        if (first < 0) first = x;
        last = x;
      }
    }
    // для оболочки достаточно крайних точек каждой строки
    if (first >= 0) pts.push([first, y], [last + 1, y], [first, y + 1], [last + 1, y + 1]);
  }
  if (pts.length < 3) return null;
  // Выпуклая оболочка (монотонная цепочка)
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  let hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  // Упрощение: убираем вершины, которые меньше всего меняют форму, пока не останется SHAPE_POINTS
  const triArea = (a, b, c) => Math.abs(cross(a, b, c)) / 2;
  while (hull.length > SHAPE_POINTS) {
    let mi = 0;
    let ma = Infinity;
    for (let i = 0; i < hull.length; i++) {
      const ar = triArea(hull[(i - 1 + hull.length) % hull.length], hull[i], hull[(i + 1) % hull.length]);
      if (ar < ma) { ma = ar; mi = i; }
    }
    hull.splice(mi, 1);
  }
  // Центр масс многоугольника
  let A = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < hull.length; i++) {
    const [x0, y0] = hull[i];
    const [x1, y1] = hull[(i + 1) % hull.length];
    const c = x0 * y1 - x1 * y0;
    A += c;
    cx += (x0 + x1) * c;
    cy += (y0 + y1) * c;
  }
  if (Math.abs(A) < 1) return null;
  A /= 2;
  return { pts: hull, cx: cx / (6 * A), cy: cy / (6 * A) };
}

// Размытие массива v (w×h) квадратным окном радиуса r, passes раз по горизонтали и вертикали
export function boxBlur(v, w, h, r, passes) {
  let src = Float32Array.from(v);
  let dst = new Float32Array(v.length);
  const win = r * 2 + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      let sum = 0;
      const row = y * w;
      for (let x = -r; x <= r; x++) sum += src[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        dst[row + x] = sum / win;
        sum += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
    [src, dst] = [dst, src];
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += src[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        dst[y * w + x] = sum / win;
        sum += src[Math.min(h - 1, y + r + 1) * w + x] - src[Math.max(0, y - r) * w + x];
      }
    }
    [src, dst] = [dst, src];
  }
  return src;
}
