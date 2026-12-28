// Раскол, пыль и искры рисуются в координатах игрового поля.
export const STONE_BREAK_MS = 665;

const CRACK = [[0.06, -2], [-0.08, -0.5], [0.22, -0.2], [-0.06, 0.08], [0.04, 0.38], [-0.2, 2]];
const PUFFS = [
  [-0.68, -0.02, 0.43], [-0.4, -0.34, 0.54], [0.02, -0.47, 0.63],
  [0.46, -0.3, 0.58], [0.74, 0.09, 0.42], [-0.28, 0.23, 0.56], [0.28, 0.19, 0.59],
];
const SPARKS = [
  [-2.65, 0.84, 0.17, 0], [-1.5, 0.8, 0.24, 0], [-0.3, 0.85, 0.18, 25],
  [-3.2, 0.99, 0.13, 10], [-2.33, 1.17, 0.16, 35], [-1.85, 1.04, 0.12, 55],
  [-0.79, 1.17, 0.16, 35], [0.02, 1, 0.13, 15],
];

export function drawStoneBreak(ctx, effect, age, drawStone, reduceMotion) {
  const { x, y, r, rewarded } = effect;
  const alpha = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x, y);

  const p = age / STONE_BREAK_MS;
  const scale = reduceMotion ? 1 : 0.86 + 0.48 * p;
  const opacity = (1 - p) ** 1.1;
  ctx.globalAlpha = alpha * opacity;
  for (const [dx, dy, size] of PUFFS) {
    const px = dx * r * scale;
    const py = dy * r * scale - p * r * 0.19;
    const radius = size * r * scale;
    const shade = ctx.createRadialGradient(px - radius * 0.28, py - radius * 0.25, radius * 0.12, px, py, radius);
    shade.addColorStop(0, '#ead9b7');
    shade.addColorStop(0.6, '#d4be9b');
    shade.addColorStop(0.86, 'rgba(164, 137, 105, 0.8)');
    shade.addColorStop(1, 'rgba(164, 137, 105, 0)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const split = age / 240;
  if (split < 1 && !reduceMotion) {
    const travel = 1 - (1 - split) ** 2;
    ctx.globalAlpha = alpha * (1 - split) ** 1.35;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * r * (0.05 + 0.38 * travel), r * (-0.16 * travel + 0.15 * split ** 2));
      ctx.rotate(-side * 0.23 * travel);
      ctx.beginPath();
      ctx.moveTo(CRACK[0][0] * r, CRACK[0][1] * r);
      for (const [cx, cy] of CRACK.slice(1)) ctx.lineTo(cx * r, cy * r);
      ctx.lineTo(side * r * 2, r * 2);
      ctx.lineTo(side * r * 2, -r * 2);
      ctx.closePath();
      ctx.clip();
      drawStone(effect);
      ctx.restore();
    }
  }

  for (const [angle, reach, size, delay] of SPARKS.slice(0, rewarded ? 8 : 3)) {
    const t = (age - delay) / 280;
    if (t < 0 || t >= 1) continue;
    const distance = r * reach * (reduceMotion ? 0.7 : 0.53 + 0.47 * (1 - (1 - t) ** 2));
    const cx = Math.cos(angle) * distance;
    const cy = Math.sin(angle) * distance;
    const radius = r * size * (rewarded ? 1.25 : 1) * (1 - 0.35 * t);
    ctx.globalAlpha = alpha * (1 - t) ** 0.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx + radius * 0.21, cy - radius * 0.25);
    ctx.lineTo(cx + radius * 0.73, cy);
    ctx.lineTo(cx + radius * 0.21, cy + radius * 0.25);
    ctx.lineTo(cx, cy + radius);
    ctx.lineTo(cx - radius * 0.21, cy + radius * 0.25);
    ctx.lineTo(cx - radius * 0.73, cy);
    ctx.lineTo(cx - radius * 0.21, cy - radius * 0.25);
    ctx.closePath();
    ctx.fillStyle = rewarded ? '#ffdf45' : '#fff0ac';
    ctx.fill();
    ctx.lineWidth = rewarded ? 1.6 : 1;
    ctx.strokeStyle = '#ba7621';
    ctx.stroke();
  }
  ctx.restore();
}
