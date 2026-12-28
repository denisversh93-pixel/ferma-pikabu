// Текстура для корзинки: куски готовой картинки становятся бесшовными плитками, которыми
// заливаются доски, стойки и планка вместо гладкого градиента. Форма, обводка и гвозди — наши (кодом).
// У корзинки в config.js:
//   texture: { src, back: [x, y, w, h], post: [x, y, w, h], plank: [x, y, w, h] }
//   Может также содержать пути к отдельным картинкам: { back, post, plank }.
//   back  — кусок доски задней стенки (волокна по горизонтали),
//   post  — кусок стойки (волокна по вертикали),
//   plank — кусок нижней планки (волокна по горизонтали). Всё в пикселях картинки, без гвоздей.

const store = new Map(); // настройки текстуры → { ready, back, post, plank }

// Плитка из куска + его зеркальная копия (справа или снизу) — края совпадают, шва при повторе не видно.
// th — толщина плитки поперёк волокон (в пикселях), под неё подгоняется масштаб.
function tile(img, [x, y, w, h], vertical) {
  const c = document.createElement('canvas');
  c.width = vertical ? w : w * 2;
  c.height = vertical ? h * 2 : h;
  const g = c.getContext('2d');
  g.drawImage(img, x, y, w, h, 0, 0, w, h);
  g.save();
  if (vertical) {
    g.translate(0, h * 2);
    g.scale(1, -1);
  } else {
    g.translate(w * 2, 0);
    g.scale(-1, 1);
  }
  g.drawImage(img, x, y, w, h, 0, 0, w, h);
  g.restore();
  return { canvas: c, th: vertical ? w : h };
}

// Готовые плитки корзинки или null (нет текстуры или картинка ещё грузится)
export function crateTexture(skin) {
  const t = skin && skin.texture;
  if (!t) return null;
  let s = store.get(t);
  if (!s) {
    s = { ready: false };
    store.set(t, s);
    if (t.src) {
      const img = new Image();
      img.onload = () => {
        Object.assign(s, {
          ready: true,
          back: tile(img, t.back, false),
          post: tile(img, t.post, true),
          plank: tile(img, t.plank, false),
        });
      };
      img.src = t.src;
    } else {
      // У отдельных PNG плиткой служит вся картинка.
      const parts = ['back', 'post', 'plank'];
      let remaining = parts.length;
      for (const part of parts) {
        const img = new Image();
        img.onload = () => {
          s[part] = tile(img, [0, 0, img.naturalWidth, img.naturalHeight], part === 'post');
          remaining--;
          s.ready = remaining === 0;
        };
        img.src = t[part];
      }
    }
  }
  return s.ready ? s : null;
}

// Узор для заливки. part — плитка (tex.back / tex.post / tex.plank),
// thick — сколько единиц игры на толщину плитки поперёк волокон, ox/oy — сдвиг узора,
// slope — наклон узора (на сколько x сдвигается на 1 по y; для наклонных стоек).
export function texPattern(g, part, thick, ox, oy, slope = 0) {
  const pat = g.createPattern(part.canvas, 'repeat');
  const s = thick / part.th;
  pat.setTransform(new DOMMatrix().translate(ox, oy).skewX((Math.atan(slope) * 180) / Math.PI).scale(s));
  return pat;
}
