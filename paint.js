// Рисование на canvas: ящик-корзина, гвозди, декор, блики, скруглённые фигуры (чистые функции, без состояния игры).
import { OUTLINE_COLOR } from './config.js';
import { texPattern } from './woodtex.js';

// Осветлить/затемнить цвет #rrggbb на amt (-1…1)
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.round(Math.max(0, Math.min(255, amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const r = ch(n >> 16);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `rgb(${r}, ${g}, ${b})`;
}

// ---------- Мультяшные корзинки (векторные, в стиле овощей) ----------
// Скин со style: 'crate' задаёт crate = { kind, light, mid, dark, back, backLight, grain, stripe? }
// kind: 'wood' — доски, 'wicker' — плетёнка, 'metal' — ведро с заклёпками,
//       'candy' — карамель в полоску, 'gold' — золотые доски с искрами
// Многоугольник со скруглёнными углами
export function roundPoly(g, pts, r) {
  const n = pts.length;
  g.beginPath();
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[n - 1], pts[0]);
  g.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    g.arcTo(p[0], p[1], q[0], q[1], r);
  }
  g.closePath();
}

// Тёмная обводка как у овощей
export function crateStroke(g, w) {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = w;
  g.strokeStyle = OUTLINE_COLOR;
  g.stroke();
}

// Волнистая линия от (x0,y0) до (x1,y1) — прожилка дерева
export function wavyLine(g, x0, y0, x1, y1, amp, seed) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(2, Math.round(len / 14));
  const nx = -(y1 - y0) / len;
  const ny = (x1 - x0) / len;
  g.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const w = Math.sin(u * len * 0.04 + seed) * amp;
    const x = x0 + (x1 - x0) * u + nx * w;
    const y = y0 + (y1 - y0) * u + ny * w;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.stroke();
}

// Искра-звёздочка (для золотой корзинки)
export function sparkle(g, x, y, r) {
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.quadraticCurveTo(x, y, x, y + r);
  g.quadraticCurveTo(x, y, x - r, y);
  g.quadraticCurveTo(x, y, x, y - r);
  g.fillStyle = 'rgba(255, 255, 240, 0.95)';
  g.fill();
}

// Задняя стенка — за предметами. К краям и ко дну темнее — получается глубина
// tex — текстура из картинки (woodtex.js): доски заливаются ею вместо градиента; null — как раньше
export function paintCrateBack(g, skin, edgeL, edgeR, top, bottom, tex = null) {
  const c = skin.crate;
  const xl = edgeL(top);
  const xr = edgeR(top);
  const H = bottom - top;
  const X0 = xl - 40;
  const WW = xr - xl + 80;
  g.save();
  g.beginPath();
  g.moveTo(edgeL(top), top);
  g.lineTo(edgeR(top), top);
  g.lineTo(edgeR(bottom), bottom);
  g.lineTo(edgeL(bottom), bottom);
  g.closePath();
  g.clip();
  if (c.kind === 'wicker') {
    // Плетение — просто решётка из прутьев: горизонтальные и вертикальные пересекаются,
    // на пересечениях по очереди сверху то один, то другой. В клетках — прозрачно, видно фон
    const pw = 14;  // толщина прута
    const gapX = 22; // шаг вертикальных прутьев
    const gapY = 17; // шаг горизонтальных
    const hBar = (x0, x1, y) => {
      const gt = g.createLinearGradient(0, y - pw / 2, 0, y + pw / 2);
      gt.addColorStop(0, c.backLight);
      gt.addColorStop(0.5, c.back);
      gt.addColorStop(1, (c.backDark || c.dark));
      g.fillStyle = gt;
      g.fillRect(x0, y - pw / 2, x1 - x0, pw);
      g.fillStyle = 'rgba(50, 28, 8, 0.6)';
      g.fillRect(x0, y - pw / 2, x1 - x0, 1.4);
      g.fillRect(x0, y + pw / 2 - 1.4, x1 - x0, 1.4);
    };
    const vBar = (x, y0, y1) => {
      const gt = g.createLinearGradient(x - pw / 2, 0, x + pw / 2, 0);
      gt.addColorStop(0, (c.backDark || c.dark));
      gt.addColorStop(0.45, c.backLight);
      gt.addColorStop(1, (c.backDark || c.dark));
      g.fillStyle = gt;
      g.fillRect(x - pw / 2, y0, pw, y1 - y0);
      g.fillStyle = 'rgba(50, 28, 8, 0.6)';
      g.fillRect(x - pw / 2, y0, 1.4, y1 - y0);
      g.fillRect(x + pw / 2 - 1.4, y0, 1.4, y1 - y0);
    };
    const xs = [];
    for (let x = X0 + gapX / 2; x < X0 + WW; x += gapX) xs.push(x);
    const ys = [];
    for (let y = top + gapY / 2; y < bottom + gapY; y += gapY) ys.push(y);
    for (const y of ys) hBar(X0, X0 + WW, y);
    for (const x of xs) vBar(x, top, bottom);
    // Через одно пересечение горизонтальный прут снова сверху — получается переплетение
    ys.forEach((y, i) => xs.forEach((x, j) => {
      if ((i + j) % 2 === 0) hBar(x - pw / 2 - 1, x + pw / 2 + 1, y);
    }));
  } else if (c.kind === 'metal') {
    // Ведро: гладкий металл с бликом и обручами
    const gr = g.createLinearGradient(xl, 0, xr, 0);
    gr.addColorStop(0, c.back);
    gr.addColorStop(0.3, c.backLight);
    gr.addColorStop(0.45, c.back);
    gr.addColorStop(1, c.back);
    g.fillStyle = gr;
    g.fillRect(X0, top, WW, H);
    for (let y = top + H * 0.33; y < bottom - 20; y += H * 0.33) {
      g.fillStyle = 'rgba(20, 26, 32, 0.45)';
      g.fillRect(X0, y - 2, WW, 4);
      g.fillStyle = 'rgba(255, 255, 255, 0.22)';
      g.fillRect(X0, y + 2, WW, 3);
    }
    // Мягкие вертикальные отблески
    g.fillStyle = 'rgba(255, 255, 255, 0.12)';
    g.fillRect(xl + (xr - xl) * 0.22, top, 14, H);
    g.fillRect(xl + (xr - xl) * 0.27, top, 5, H);
  } else if (c.kind === 'candy') {
    // Карамель: розовый фон с широкими светлыми полосками по диагонали
    g.fillStyle = c.back;
    g.fillRect(X0, top, WW, H);
    g.strokeStyle = c.stripeBack;
    g.lineWidth = 26;
    for (let x = X0 - H; x < X0 + WW + H; x += 70) {
      g.beginPath();
      g.moveTo(x, top);
      g.lineTo(x + H * 0.6, bottom);
      g.stroke();
    }
  } else if (c.kind === 'gold') {
    // Золото: полированный металл с переливом и тиснёными ромбами
    const gr = g.createLinearGradient(xl, top, xr, bottom);
    gr.addColorStop(0, c.backDark);
    gr.addColorStop(0.22, c.backLight);
    gr.addColorStop(0.4, c.back);
    gr.addColorStop(0.62, c.backShine);
    gr.addColorStop(0.8, c.back);
    gr.addColorStop(1, c.backDark);
    g.fillStyle = gr;
    g.fillRect(X0, top, WW, H);
    // Ромбы: тёмная линия и светлая под ней — выглядит как тиснение
    const step = 70;
    for (const [col, dy] of [['rgba(120, 80, 0, 0.35)', 0], ['rgba(255, 250, 210, 0.35)', 2.5]]) {
      g.strokeStyle = col;
      g.lineWidth = 2;
      for (let x = X0 - H; x < X0 + WW + H; x += step) {
        g.beginPath();
        g.moveTo(x, top + dy);
        g.lineTo(x + H, bottom + dy);
        g.moveTo(x + H, top + dy);
        g.lineTo(x, bottom + dy);
        g.stroke();
      }
    }
    sparkle(g, xl + (xr - xl) * 0.72, top + H * 0.2, 10);
    sparkle(g, xl + (xr - xl) * 0.25, top + H * 0.55, 7);
  } else {
    // Доски (дерево)
    const rows = Math.max(4, Math.round(H / 64));
    const ph = H / rows;
    for (let i = 0; i < rows; i++) {
      const y0 = top + i * ph;
      const gr = g.createLinearGradient(0, y0, 0, y0 + ph);
      gr.addColorStop(0, c.backLight);
      gr.addColorStop(1, c.back);
      if (tex) {
        // Доска из текстуры (у каждой свой сдвиг узора), сверху — лёгкий градиент для объёма
        g.fillStyle = texPattern(g, tex.back, ph, X0 - i * 173, y0);
        g.fillRect(X0, y0, WW, ph);
        g.globalAlpha = 0.3;
        g.fillStyle = gr;
        g.fillRect(X0, y0, WW, ph);
        g.globalAlpha = 1;
      } else {
        g.fillStyle = gr;
        g.fillRect(X0, y0, WW, ph);
        g.strokeStyle = c.grain;
        g.lineWidth = 1.6;
        for (const f of [0.35, 0.68]) wavyLine(g, X0, y0 + ph * f, X0 + WW, y0 + ph * f, 2.2, i * 1.7 + f * 5);
      }
      g.fillStyle = 'rgba(25, 12, 4, 0.7)';
      g.fillRect(X0, y0 - 1.5, WW, 3);
      g.fillStyle = 'rgba(255, 230, 180, 0.2)';
      g.fillRect(X0, y0 + 1.5, WW, 2);
    }
  }
  // Объём: тень у стенок и у дна (у плетёнки клетки прозрачные — тень легла бы на фон, не рисуем)
  if (c.kind === 'wicker') {
    g.restore();
    return;
  }
  const sh = c.shade || 'rgba(30, 14, 4, 0.45)';
  const sl = g.createLinearGradient(xl, 0, xl + 40, 0);
  sl.addColorStop(0, sh);
  sl.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = sl;
  g.fillRect(X0, top, 80, H);
  const sr = g.createLinearGradient(xr, 0, xr - 40, 0);
  sr.addColorStop(0, sh);
  sr.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = sr;
  g.fillRect(xr - 40, top, 80, H);
  const sb = g.createLinearGradient(0, bottom, 0, bottom - H * 0.5);
  sb.addColorStop(0, sh);
  sb.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = sb;
  g.fillRect(X0, top, WW, H);
  g.restore();
}

// Гвоздик / заклёпка: тёмная шляпка с бликом
export function crateNail(g, x, y, r, c) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = c.nail || '#3a2614';
  g.fill();
  if (c.kind === 'metal') {
    g.lineWidth = 1.2;
    g.strokeStyle = OUTLINE_COLOR;
    g.stroke();
  }
  g.beginPath();
  g.arc(x - r * 0.3, y - r * 0.3, r * 0.4, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255, 245, 220, 0.75)';
  g.fill();
}

// Узор на детали рамки (стойке или дне). (ax,ay)→(bx,by) — ось детали, w — её толщина,
// nx,ny — направление поперёк (к «внешней» стороне)
export function crateDecor(g, c, ax, ay, bx, by, w, nx, ny) {
  const len = Math.hypot(bx - ax, by - ay);
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  const at = (u, v) => [ax + ux * u + nx * v, ay + uy * u + ny * v]; // u — вдоль, v — поперёк (от -w/2 до w/2)
  if (c.kind === 'wicker') {
    // Косичка: косые прутья поперёк детали
    g.strokeStyle = c.grain;
    g.lineWidth = 2;
    for (let u = -10; u < len + 10; u += 11) {
      const p = at(u, -w / 2 - 2);
      const q = at(u + 9, w / 2 + 2);
      g.beginPath();
      g.moveTo(p[0], p[1]);
      g.lineTo(q[0], q[1]);
      g.stroke();
    }
  } else if (c.kind === 'candy') {
    // Леденцовые полоски
    g.fillStyle = c.stripe;
    for (let u = -w; u < len + w; u += w * 1.4) {
      const p1 = at(u, -w);
      const p2 = at(u + w * 0.55, -w);
      const p3 = at(u + w * 0.55 + w * 0.9, w);
      const p4 = at(u + w * 0.9, w);
      g.beginPath();
      g.moveTo(p1[0], p1[1]);
      g.lineTo(p2[0], p2[1]);
      g.lineTo(p3[0], p3[1]);
      g.lineTo(p4[0], p4[1]);
      g.closePath();
      g.fill();
    }
  } else if (c.kind === 'wood') {
    // Прожилки дерева
    g.strokeStyle = c.grain;
    g.lineWidth = 1.4;
    for (const f of [-0.18, 0.15]) {
      const p = at(0, w * f);
      const q = at(len, w * f);
      wavyLine(g, p[0], p[1], q[0], q[1], 1.6, f * 9 + ax * 0.01);
    }
  }
}

// Прямоугольник со скруглёнными углами
export function rrect(g, x, y, w, h, r) {
  roundPoly(g, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], Math.min(r, w / 2, h / 2));
}
