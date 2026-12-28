// Оформление интерфейса «как на ферме»: деревянная рамка + кремовая середина.
// Чистые функции рисования (без состояния игры): панели, карточки, кнопки, круглые кнопки.
//   woodPanel  — прямоугольная плашка с деревянной рамкой (скругление r);
//   woodCircle — круглая кнопка с деревянным ободком;
//   woodBar    — полоска прогресса в деревянном жёлобе.
// inner — цвет середины; glow — цвет свечения вокруг (или null).

export const WOOD = {
  width: 4,          // толщина рамок в единицах интерфейса
  mid: '#b06a2c',     // основной цвет рамки
  line: '#4a2810',    // тёмная обводка снаружи и внутри
  lineWidth: 1,      // толщина тёмной обводки
  cream: '#fbf0d9', // середина по умолчанию
};

const PANEL_FRAMES = {
  green: { mid: '#8bdc37', line: '#438923' },
  gold: {
    line: '#985511',
    stops: [[0, '#fff5a4'], [0.24, '#ffca32'], [0.48, '#fff18a'], [0.65, '#ed9e12'], [1, '#c7790b']],
  },
};

export const GOLD_FRAME = PANEL_FRAMES.gold;
export const GOLD_GLINT_PERIOD = 4000; // как часто по золотой рамке пробегает блик, мс
const GOLD_GLINT_RUN = 1400; // сколько идёт сам блик, мс
const REDUCE_MOTION = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

// Путь скруглённого прямоугольника (без заливки)
function rr(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function woodPanel(g, x, y, w, h, opt = {}) {
  const r = opt.r ?? 18;
  const b = opt.frameWidth ?? WOOD.width; // opt.frameWidth — своя толщина рамки (тонкая в рейтинге)
  const frame = PANEL_FRAMES[opt.frame] || WOOD;
  g.save();
  g.shadowColor = opt.glow || 'transparent';
  g.shadowBlur = opt.glowBlur ?? 22;
  g.shadowOffsetY = 0;
  rr(g, x, y, w, h, r);
  if (frame.stops) {
    const metal = g.createLinearGradient(x, y, x + w * 0.4, y + h);
    for (const [offset, color] of frame.stops) metal.addColorStop(offset, color);
    g.fillStyle = metal;
  } else {
    g.fillStyle = frame.mid;
  }
  g.fill();
  g.shadowColor = 'transparent';
  g.lineWidth = WOOD.lineWidth;
  g.strokeStyle = opt.line || frame.line; // opt.line — свой цвет тонкой обводки рамки
  g.stroke();
  // Золотая рамка блестит: раз в GOLD_GLINT_PERIOD по ней наискосок проходит полоса света.
  // Рисуем поверх всей панели, середина ниже закрашивается — блик остаётся только на рамке.
  // opt.glint: false — без блика (неподвижные картинки), opt.glintOffset — сдвиг по времени, чтобы рамки блестели вразнобой
  if (opt.frame === 'gold' && opt.glint !== false && !REDUCE_MOTION.matches) {
    const t = ((performance.now() + (opt.glintOffset ?? 0)) % GOLD_GLINT_PERIOD) / GOLD_GLINT_RUN;
    if (t < 1) {
      const bw = Math.min(w, h) * 0.45;
      const s = -2 * bw + t * (w + h + 2 * bw);
      const band = g.createLinearGradient(x + s, y, x + s + bw, y + bw);
      band.addColorStop(0, 'rgba(255, 255, 255, 0)');
      band.addColorStop(0.5, 'rgba(255, 253, 225, 0.95)');
      band.addColorStop(1, 'rgba(255, 255, 255, 0)');
      rr(g, x, y, w, h, r);
      g.fillStyle = band;
      g.fill();
    }
  }
  if (opt.frameHighlight) {
    rr(g, x + b / 2, y + b / 2, w - b, h - b, r - b / 2);
    g.lineWidth = b - WOOD.lineWidth;
    g.strokeStyle = opt.frameHighlight;
    g.stroke();
  }
  // Середина
  const ix = x + b;
  const iy = y + b;
  const iw = w - 2 * b;
  const ih = h - 2 * b;
  rr(g, ix, iy, iw, ih, Math.max(4, r - b));
  if (Array.isArray(opt.inner)) {
    const inner = g.createLinearGradient(ix, iy, ix, iy + ih);
    inner.addColorStop(0, opt.inner[0]);
    inner.addColorStop(1, opt.inner[1]);
    g.fillStyle = inner;
  } else {
    g.fillStyle = opt.inner ?? WOOD.cream;
  }
  g.fill();
  if (opt.paint) {
    g.save();
    g.clip();
    opt.paint(ix, iy, iw, ih);
    g.restore();
  }
  g.lineWidth = WOOD.lineWidth;
  g.strokeStyle = opt.line || frame.line;
  g.stroke();
  g.restore();
}

export function woodFrameSparkles(g, x, y, w, h, now) {
  const points = [
    [x - 8, y + h * 0.22],
    [x + w + 12, y + h * 0.25],
    [x - 9, y + h * 0.49],
    [x + w + 9, y + h * 0.52],
    [x - 8, y + h * 0.76],
    [x + w + 12, y + h * 0.8],
  ];
  g.save();
  const alpha = g.globalAlpha;
  g.fillStyle = '#fff4b2';
  g.shadowColor = '#ffbe32';
  g.shadowBlur = 5;
  for (const [i, [cx, cy]] of points.entries()) {
    const phase = ((now + i * 480) % 2880) / 1250;
    if (phase >= 1) continue;
    const brightness = Math.sin(phase * Math.PI);
    const r = 4 + 7 * brightness;
    const waist = r * 0.23;
    g.globalAlpha = alpha * brightness;
    g.beginPath();
    g.moveTo(cx, cy - r);
    g.lineTo(cx + waist, cy - waist);
    g.lineTo(cx + r, cy);
    g.lineTo(cx + waist, cy + waist);
    g.lineTo(cx, cy + r);
    g.lineTo(cx - waist, cy + waist);
    g.lineTo(cx - r, cy);
    g.lineTo(cx - waist, cy - waist);
    g.closePath();
    g.fill();
  }
  g.restore();
}

export const ORDER_STAR_BURST_MS = 580;

export function drawOrderStarBurst(g, { x, y, w, h }, age, reduceMotion) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  g.save();
  if (age < 140) {
    const flash = age / 140;
    const radius = w * (0.06 + flash * 0.16);
    const light = g.createRadialGradient(cx, cy, 0, cx, cy, radius);
    light.addColorStop(0, `rgba(255, 245, 184, ${0.78 * (1 - flash)})`);
    light.addColorStop(1, 'rgba(255, 222, 105, 0)');
    g.fillStyle = light;
    g.fillRect(cx - radius, cy - radius, 2 * radius, 2 * radius);
  }
  if (!reduceMotion) {
    g.fillStyle = '#ffde45';
    g.strokeStyle = '#b4650d';
    g.lineWidth = 1.5;
    g.shadowColor = '#ffcb33';
    g.shadowBlur = 7;
    for (let i = 0; i < 12; i++) {
      const t = (age - (i % 4) * 27) / 490;
      if (t < 0 || t >= 1) continue;
      const travel = 1 - (1 - t) ** 2;
      const angle = i * Math.PI / 6 + (i % 2 ? 0.12 : -0.08);
      const distance = 0.38 + (i % 3) * 0.08;
      const sx = cx + Math.cos(angle) * w * (0.07 + distance * travel);
      const sy = cy + Math.sin(angle) * h * (0.08 + distance * travel);
      const radius = (9 + (i % 4) * 2) * (1 - 0.57 * t);
      g.globalAlpha = (1 - t) ** 0.6;
      g.beginPath();
      for (let point = 0; point < 10; point++) {
        const a = point * Math.PI / 5 - Math.PI / 2 + t * 0.55;
        const r = radius * (point % 2 ? 0.44 : 1);
        if (point === 0) g.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
        else g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
      g.stroke();
    }
  }
  g.restore();
}

export function woodCircle(g, cx, cy, rad, opt = {}) {
  const b = WOOD.width;
  g.save();
  g.shadowColor = opt.glow || 'transparent';
  g.shadowBlur = 30;
  g.shadowOffsetY = 0;
  g.beginPath();
  g.arc(cx, cy, rad, 0, Math.PI * 2);
  g.fillStyle = WOOD.mid;
  g.fill();
  g.shadowColor = 'transparent';
  g.lineWidth = WOOD.lineWidth;
  g.strokeStyle = WOOD.line;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, rad - b, 0, Math.PI * 2);
  g.fillStyle = opt.inner ?? WOOD.cream;
  g.fill();
  g.lineWidth = WOOD.lineWidth;
  g.strokeStyle = WOOD.line;
  g.stroke();
  g.restore();
}

// Полоска прогресса: тёмный деревянный жёлоб и цветная заливка (frac — доля 0…1)
export function woodBar(g, x, y, w, h, frac, color = '#5cb83a') {
  g.save();
  rr(g, x, y, w, h, h / 2);
  g.fillStyle = '#7a4419';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = WOOD.line;
  g.stroke();
  if (frac > 0.01) {
    const p = 2;
    rr(g, x + p, y + p, Math.max(h - 2 * p, (w - 2 * p) * Math.min(1, frac)), h - 2 * p, (h - 2 * p) / 2);
    g.fillStyle = color;
    g.fill();
  }
  g.restore();
}
