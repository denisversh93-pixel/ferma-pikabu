// Обучение: подсказки в нужный момент. Игра замирает, всё темнеет, кроме нужного места,
// палец показывает, куда нажать, рядом короткая надпись на деревянной плашке.
// Здесь только рисование (чистые функции). Когда и какую подсказку показать — в game.js (раздел «Обучение»).
//   hole — светлое «окошко»: { x, y, w, h, r } (прямоугольник) или { cx, cy, rad } (круг).
import { woodPanel } from './woodui.js';

export const TIP_DIM = 'rgba(20, 14, 8, 0.62)'; // цвет затемнения (такой же — вокруг поля, в styles.js)

// Затемнение всего поля с вырезом под hole и светлой пульсирующей обводкой выреза
export function drawTipDim(g, W, H, hole, now) {
  g.save();
  g.beginPath();
  g.rect(-200, -200, W + 400, H + 400);
  holePath(g, hole, 0);
  g.fillStyle = TIP_DIM;
  g.fill('evenodd');
  // Обводка выреза — мягко «дышит»
  const k = 0.5 + 0.5 * Math.sin(now / 260);
  g.beginPath();
  holePath(g, hole, 3 + 3 * k);
  g.lineWidth = 4;
  g.strokeStyle = `rgba(255, 236, 160, ${0.55 + 0.35 * k})`;
  g.shadowColor = 'rgba(255, 220, 120, 0.9)';
  g.shadowBlur = 16;
  g.stroke();
  g.restore();
}

function holePath(g, h, pad) {
  if (h.rad != null) {
    g.moveTo(h.cx + h.rad + pad, h.cy);
    g.arc(h.cx, h.cy, h.rad + pad, 0, Math.PI * 2, true);
    return;
  }
  const x = h.x - pad;
  const y = h.y - pad;
  const w = h.w + 2 * pad;
  const hh = h.h + 2 * pad;
  const r = Math.min((h.r ?? 16) + pad, w / 2, hh / 2);
  // Против часовой — чтобы с evenodd получилась дырка
  g.moveTo(x + r, y);
  g.arcTo(x, y, x, y + hh, r);
  g.arcTo(x, y + hh, x + w, y + hh, r);
  g.arcTo(x + w, y + hh, x + w, y, r);
  g.arcTo(x + w, y, x, y, r);
  g.closePath();
}

// Центр и края выреза
export function holeBox(h) {
  if (h.rad != null) return { cx: h.cx, cy: h.cy, top: h.cy - h.rad, bottom: h.cy + h.rad, left: h.cx - h.rad, right: h.cx + h.rad };
  return { cx: h.x + h.w / 2, cy: h.y + h.h / 2, top: h.y, bottom: h.y + h.h, left: h.x, right: h.x + h.w };
}

// Попадает ли точка (в координатах экрана игры) в вырез
export function inHole(h, p) {
  if (h.rad != null) return Math.hypot(p.x - h.cx, p.y - h.cy) <= h.rad + 6;
  return p.x >= h.x - 6 && p.x <= h.x + h.w + 6 && p.y >= h.y - 6 && p.y <= h.y + h.h + 6;
}

// Рука-подсказка — та же белая перчатка, что и курсор игры, только крупная.
// Кончик указательного пальца на картинке — в точке GLOVE_TIP (доли ширины и высоты).
const glove = new Image();
glove.src = new URL('./art/cursors/farm-glove-white.png', import.meta.url).href;
const GLOVE_TIP = { x: 0.14, y: 0.08 };

// Палец «нажимает» в точку (x, y). up — рука снизу и тянется вверх, иначе сверху (перевёрнута) вниз.
// swipe — на сколько рука ходит влево-вправо (для броска); 0 — просто нажимает.
// flip — зеркально: рука слева от цели (у правого края экрана)
export function drawFinger(g, x, y, now, up, size = 100, swipe = 0, flip = false) {
  const t = now / 1000;
  let fx = x;
  let press = 0;
  if (swipe) {
    // Ведёт влево-вправо, потом «отпускает» (короткий тычок)
    const cyc = (t % 2.4) / 2.4;
    fx = x + Math.sin(cyc * Math.PI * 2) * swipe;
    press = cyc > 0.82 ? Math.sin(((cyc - 0.82) / 0.18) * Math.PI) : 0;
  } else {
    press = Math.max(0, Math.sin(t * Math.PI * 1.6));
  }
  // Кончик пальца отходит от цели по диагонали и возвращается при нажатии
  const off = size * 0.06 + (1 - press) * size * 0.22;
  const tipX = flip ? fx - off : fx + off; // рука справа от цели, у правого края — слева
  const tipY = up ? y + off : y - off;
  g.save();
  // Кружок-«тап» в точке нажатия
  if (press > 0.6) {
    g.beginPath();
    g.arc(fx, y, size * (0.16 + 0.22 * (press - 0.6)), 0, Math.PI * 2);
    g.fillStyle = `rgba(255, 255, 255, ${0.5 * (press - 0.6) / 0.4})`;
    g.fill();
  }
  g.shadowColor = 'rgba(0, 0, 0, 0.45)';
  g.shadowBlur = 10;
  g.shadowOffsetY = 4;
  if (glove.complete && glove.naturalWidth) {
    const w = size;
    const h = (size * glove.naturalHeight) / glove.naturalWidth;
    g.translate(tipX, tipY);
    if (flip) g.scale(-1, 1);
    if (!up) g.rotate(-Math.PI / 2); // рука сверху — повёрнута на четверть оборота: приходит справа-сверху, палец вниз-влево
    g.drawImage(glove, -GLOVE_TIP.x * w, -GLOVE_TIP.y * h, w, h);
  } else {
    g.font = `${size * 0.7}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = up ? 'top' : 'bottom';
    g.fillText(up ? '👆' : '👇', tipX, tipY);
  }
  g.restore();
}

// Плашка с подсказкой. (x, y) — середина верхнего края (below) или нижнего (иначе); не вылезает за экран.
// text — одна или несколько строк через \n: первая крупно, остальные помельче.
// small — последняя строка мелко и бледно (например, «нажми, чтобы продолжить»).
// scale — крупнее на узком экране; строки, что не влезают по ширине, переносятся по словам (а не ужимаются)
export function drawTipBubble(g, W, H, x, y, below, text, small, font, scale = 1) {
  const s1 = Math.round(22 * scale), s2 = Math.round(17 * scale), s3 = Math.round(15 * scale);
  const F1 = `800 ${s1}px ${font}`;
  const F2 = `700 ${s2}px ${font}`;
  const F3 = `700 ${s3}px ${font}`;
  g.save();
  const width = (f, t) => {
    g.font = f;
    return g.measureText(t).width;
  };
  const maxTW = W - 20 - 44;
  const wrap = (f, t) => {
    if (width(f, t) <= maxTW) return [t];
    const out = [];
    let cur = '';
    for (const word of t.split(' ')) {
      const next = cur ? cur + ' ' + word : word;
      if (cur && width(f, next) > maxTW) {
        out.push(cur);
        cur = word;
      } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  };
  const [head0, ...rest0] = String(text).split('\n');
  const heads = wrap(F1, head0);
  const rest = rest0.flatMap((t) => wrap(F2, t));
  const smalls = small ? wrap(F3, small) : [];
  const tw = Math.max(...heads.map((t) => width(F1, t)), ...rest.map((t) => width(F2, t)), ...smalls.map((t) => width(F3, t)));
  const w = Math.min(W - 20, tw + 44);
  const g1 = s1 + 6, g2 = s2 + 6, g3 = s3 + 5;
  const h = 26 + heads.length * g1 + rest.length * g2 + smalls.length * g3 + 4;
  const bx = Math.max(10, Math.min(W - 10 - w, x - w / 2));
  const by = Math.max(10, Math.min(H - 10 - h, below ? y : y - h));
  woodPanel(g, bx, by, w, h, { r: 16, b: 6 });
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const cx = bx + w / 2;
  const line = (f, size, t, yy, color) => {
    g.font = f;
    const k = (w - 28) / g.measureText(t).width; // одно слово шире плашки — ужимаем
    if (k < 1) g.font = f.replace(`${size}px`, `${Math.max(12, size * k)}px`);
    g.fillStyle = color;
    g.fillText(t, cx, yy);
  };
  let ty = by + 13 + g1 / 2;
  for (const t of heads) {
    line(F1, s1, t, ty, '#3b2a1a');
    ty += g1;
  }
  ty += (g2 - g1) / 2;
  for (const t of rest) {
    line(F2, s2, t, ty, '#5a3d22');
    ty += g2;
  }
  ty += (g3 - g2) / 2 + 2;
  for (const t of smalls) {
    line(F3, s3, t, ty, '#8a6a48');
    ty += g3;
  }
  g.restore();
}
