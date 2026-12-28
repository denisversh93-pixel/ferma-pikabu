// Модуль мини-игры «Ферма: слияние» (механика в стиле Suika Game).
// Подключение:
//   import { createFermaMerge } from './game.js';
//   const game = createFermaMerge(document.getElementById('game'), {
//     onScore(score) {}, onCoins(wallet) {}, onGameOver(score) {},
//     showRewardedAd: () => Promise.resolve(true), // необязательно: настоящая реклама, true — досмотрел
//   });
// Нужен глобальный Matter (Matter.js подключается через <script> до этого модуля).
// Модуль сам создаёт canvas, стартовый экран, паузу и экран конца игры внутри контейнера
// и вписывает поле 9:16 в размер контейнера.
//
// Монеты двух видов: «за игру» (копятся во время партии, видны в плашке) и «кошелёк»
// (общий запас игрока). В конце игры монеты за игру переходят в кошелёк.

import {
  LEVELS,
  RANDOM_LEVEL_COUNT,
  NEXT_COUNT,
  TOP_MERGE_BONUS,
  OVERFLOW_TIME_MS,
  OVERFLOW_COUNTDOWN_MS,
  IDLE_PAUSE_MS,
  DROP_COOLDOWN_MS,
  FRUIT_IMPACT_SOUND,
  ORDER_COUNT,
  ORDER_MIN_LEVEL,
  NEW_CUSTOMER_WAIT_MULT,
  ORDER_GREETINGS,
  ORDER_THANKS,
  ORDER_SECOND_CUSTOMER_LEVEL,
  ORDER_CUSTOMER_IDS,
  DAILY_REWARDS,
  NEXT_ALPHA,
  NEXT_SCALE,
  ORDER_MAX_LEVEL,
  JELLY,
  BOUNCE,
  MERGE_BLAST,
  COMBO,
  BOOSTERS,
  SHAKE,
  ORDER_REPLACE_COST,
  ORDER_REPLACE_COOLDOWN,
  ORDER_SPEED_REWARD_MULT,
  ORDER_REPLACE_FLAT,
  BOOSTERS_UNLIMITED,
  STONE,
  PICK_STONE_REWARD,
  STONE_CHANCES,
  STONE_CHANCE_MORE,
  BACKGROUNDS,
  COIN_IMAGE,
  CUSTOMERS,
  SPECIAL_CUSTOMERS,
  AVATARS,
  USE_SPRITES,
  SPRITE_FIT,
  OUTLINE,
  OUTLINE_COLOR,
  TEXT_COLOR,
  PORTRAIT_OUTLINE,
  BASKETS,
  BASKET_LEVELS,
  TOOL_UPGRADES,
  SICKLE_BASE_BLADE,
  SPECIAL_ORDER,
  USE_SHAPES,
  SHAPE_POINTS,
} from './config.js';
import { gameStorage } from './progress.js';
import { createAudio } from './audio.js';
import { crateTexture, texPattern } from './woodtex.js';
import { drawTipDim, drawFinger, drawTipBubble, holeBox, inHole } from './tips.js';
import { WOOD, woodPanel, woodCircle, woodBar, woodFrameSparkles, drawOrderStarBurst, ORDER_STAR_BURST_MS } from './woodui.js';
import { drawStoneBreak, STONE_BREAK_MS } from './stonebreak.js';
import { injectStyles } from './styles.js';
import {
  distanceTo,
  uniformOutline,
  nativeBand,
  uniformOutlineRaster,
  castRays,
  centroid,
  buildShape,
  boxBlur,
} from './sprites.js';
import {
  shade,
  roundPoly,
  crateStroke,
  wavyLine,
  sparkle,
  paintCrateBack,
  crateNail,
  crateDecor,
  rrect,
} from './paint.js';

// ---------- Мир игры ----------
// Ящик, физика и предметы живут в своих координатах («мир») — одинаковых для любого экрана,
// поэтому баланс и рекорды не зависят от того, телефон это или компьютер.
// На экран мир выводится через масштаб L.k и сдвиг L.ox / L.oy текущей раскладки.
// left/right — края ящика вверху; книзу каждая стенка сходится внутрь на taper пикселей
// Ширина ящика меняется прокачкой «Шире корзинка» (left/right раздвигаются от базовых)
const BOX = { left: 18, right: 428, top: 330, bottom: 850, wall: 16, taper: 32 };
// Средний ящик (уровень 2 прокачки) — от него считаются размеры других уровней
const BOX_BASE = { left: BOX.left, right: BOX.right, top: BOX.top, bottom: BOX.bottom };
// Внутренние края ящика на высоте y (стенки наклонные, линия продолжается и выше ящика)
const boxSlope = BOX.taper / (BOX.bottom - BOX.top);
let activeBoxSlope = boxSlope;
const innerLeft = (y) => BOX.left + (y - BOX.top) * activeBoxSlope;
const innerRight = (y) => BOX.right - (y - BOX.top) * activeBoxSlope;
// Линия переполнения — чуть ниже верхнего края ящика.
// (меняется вместе с высотой ящика)
let LINE_Y = BOX.top + 12;
// Высота, на которой висит предмет перед броском.
// (на 48 выше верхнего края ящика; меняется вместе с высотой ящика)
let HOLD_Y = BOX.top - 48;

// ---------- Раскладки экрана ----------
// Расходуемые помощники стоят у переднего бортика, серп и кирка — справа.
// Масштаб и высоту игрового дна рассчитываем по самому крупному ящику.
// Так дно остаётся на одном уровне при смене размера и оформления.
const crateFrame = BASKETS.reduce((frame, skin) => {
  if (!skin.art) return frame;
  const { width, height, left, right, lipY } = skin.art;
  const span = right - left;
  frame.width = Math.max(frame.width, (2 * Math.max(left, width - right) + span) / span);
  frame.depth = Math.max(frame.depth, (height - lipY) / span);
  return frame;
}, { width: 0, depth: 0 });
const maxPlayWidth = (BOX_BASE.right - BOX_BASE.left) * BASKET_LEVELS.at(-1).width;

function crateBoosterRow(H, centerX, k, oy, art, width, height, gap) {
  const playWidth = BOX.right - BOX.left;
  const lipDepth = art ? (art.height - art.lipY) * playWidth / (art.right - art.left) : BOX.wall * 1.9 - 2;
  const rimBottom = (BOX.bottom + lipDepth) * k + oy;
  const count = BOOSTERS.filter((b) => !b.side).length;
  const rowWidth = count * width + (count - 1) * gap;
  const buttonHeight = Math.min(height, H - (BOX.bottom * k + oy) - 10);
  const y = Math.min(rimBottom - buttonHeight / 2, H - buttonHeight - 8);
  let i = 0;
  return () => ({ x: centerX - rowWidth / 2 + i++ * (width + gap) + (width - buttonHeight) / 2, y, w: buttonHeight, h: buttonHeight });
}

const ORDER_REWARD_HEIGHT = 39;
const ORDER_FRAME_BOTTOM = 12;
const ORDER_REWARD_CENTER_INSET = ORDER_FRAME_BOTTOM + WOOD.width / 2;
const ORDER_REWARD_OVERHANG = ORDER_REWARD_HEIGHT / 2 - ORDER_REWARD_CENTER_INSET;
const READY_ORDER_PALETTE = { frame: 'green', inner: '#e6f5d9' };
const SPECIAL_ORDER_PALETTE = { frame: 'gold', inner: ['#fff1af', '#ffd36b'] };
const selectionHighlightAlpha = (now) => 0.75 + 0.25 * Math.sin(now / 180);
const orderPulsePhase = (now) => (1 + Math.sin(now / 180)) / 2;

function orderSpeedButton(card) {
  const w = 130;
  const h = 32;
  return { x: card.x + (card.w - w) / 2, y: card.y + card.h - h - 2, w, h };
}

// aspect — высота окна / ширина (только для узкой раскладки: лишняя высота идёт ящику)
function makeLayout(land, art, aspect = 960 / 540) {
  const maxFrameWidth = Math.max(crateFrame.width * maxPlayWidth, maxPlayWidth + 2 * BOX.wall);
  const frameBottom = BOX_BASE.bottom + Math.max(crateFrame.depth * maxPlayWidth, BOX.wall);
  const bottomGap = 2;
  if (!land) {
    // Узкая раскладка 540×960 (телефон):
    //   сверху   — меню, очки, рекорд, монеты
    //   ряд      — два заказа и место спецзаказа справа (появляется, когда он есть)
    //   строка   — «Дальше» по центру
    //   ниже     — место для овоща перед броском и ящик по центру (масштаб — по самому большому ящику);
    //              серп и кирка — справа от ящика, если хватает места, иначе по бокам от «Дальше»
    const W = 540;
    // Высота подстраивается под вытянутый экран (от 960 до 1240): поле без пустых полос сверху и снизу
    const H = Math.round(Math.min(1240, Math.max(960, W * aspect)));
    const gap = 5;
    const cardW = 150;
    const specialW = W - 4 * gap - 2 * cardW; // 220 — спецзаказу нужно место под два овоща
    const cardH = 140;
    const cardsY = 100;
    const cards = Array.from({ length: ORDER_COUNT }, (_, i) => ({ x: gap + i * (cardW + gap), y: cardsY, w: cardW, h: cardH }));
    const stripY = cardsY + cardH + 24;
    const stripH = 56;
    const big = 84;   // серп
    const small = 60; // кирка
    const nextW = 312;               // «Дальше» по центру
    // Масштаб ящика — по самому большому ящику: по ширине (поля по 14) и по высоте
    // (над ним остаётся место для овоща перед броском: самый крупный бросок — морковь)
    const largestTop = Math.min(
      BOX_BASE.bottom - (BOX_BASE.bottom - BOX_BASE.top) * BASKET_LEVELS.at(-1).height,
      BOX_BASE.bottom - maxPlayWidth * (893 / 950) - 12,
    );
    const holdTop = largestTop - 48 - 41; // верх самого крупного овоща перед броском (в мире)
    const freeTop = stripY + stripH + 14;  // ниже строки «Дальше»
    // Ящик крупный и по центру: самый большой — почти на всю ширину (поля по 14)
    const k = Math.min((W - 2 * 14) / maxFrameWidth, (H - bottomGap - freeTop) / (frameBottom - holdTop));
    const boxCx = W / 2;
    const ox = boxCx - ((BOX.left + BOX.right) / 2) * k;
    const oy = H - bottomGap - frameBottom * k;
    const nextRimButton = crateBoosterRow(H, boxCx, k, oy, art, 96, 70, 9);
    // Серп и кирка: есть место справа от текущего ящика — сбоку у дна (кирка над серпом), как на широком экране;
    // нет места (самый большой ящик) — в строке «Дальше»: кирка слева от неё, серп справа
    const playWidth = BOX.right - BOX.left;
    const frameW = (art ? crateFrame.width * playWidth : playWidth + 2 * BOX.wall) * k;
    const boxRight = boxCx + frameW / 2;
    const fieldRight = boxCx + playWidth * k / 2; // правый край поля с овощами (рамку кнопкам можно чуть закрывать)
    const side = W - 6 - big >= fieldRight + 4;
    // Сбоку: вплотную к ящику (можно немного на рамку), но не дальше края экрана
    const sickleX = side ? Math.min(W - 6 - big, Math.max(fieldRight + 4, boxRight - big * 0.25))
      : (W + nextW) / 2 + ((W - nextW) / 2 - big) / 2;
    const sickleY = side ? BOX.bottom * k + oy - big : stripY + (stripH - big) / 2;
    const pickX = side ? sickleX + (big - small) / 2 : ((W - nextW) / 2 - small) / 2;
    const pickY = side ? sickleY - 14 - small : stripY + (stripH - small) / 2;
    return {
      land, W, H, k, ox, oy,
      cards,
      replace: cards.map(orderSpeedButton),
      cardIcon: { dx: cardW * 0.73, dy: 66, size: 58 },
      next: { x: (W - nextW) / 2, y: stripY, w: nextW, h: stripH, row: true, compact: true, slot: 20 }, // по центру, по размеру трёх овощей
      buttons: BOOSTERS.map((b) => {
        if (b.id === 'remove') return { x: sickleX, y: sickleY, w: big, h: big };
        if (b.id === 'pick') return { x: pickX, y: pickY, w: small, h: small };
        return nextRimButton();
      }),
      // Верхняя строка: меню · крупная аватарка · очки · рекорд · заработано за игру
      hud: { scoreX: 178, recX: 304, labelY: 32, scoreY: 80, recY: 74, coinsX: 460, coinsY: 52, coinsW: 154 },
      scorePos: { x: 218, y: 60 },
      player: { x: 128, y: 52, r: 38 }, // аватарка 76×76; слева кнопка меню того же размера (styles.js)
      panels: [],
      special: { x: W - gap - specialW, y: cardsY, w: specialW, h: cardH }, // спецзаказ — третьей карточкой в ряду заказов
      hint: null,
      popupFont: 32,
    };
  }
  // Широкая раскладка 1600×900:
  //   слева  — игрок (аватар и имя), «Заработано», заказы с покупателями
  //   центр  — «Дальше» над ящиком, ящик (мир × 1.12), помощники у бортика
  //   справа — очки за игру, топ-10
  const W = 1600;
  const H = 900;
  // Крупный ящик (×1.12); если после прокачки он шире места между колонками помощников (680) — чуть отдаляем
  const k = Math.min(1.12, 680 / maxFrameWidth);
  const ox = 800 - ((BOX.left + BOX.right) / 2) * k;
  const oy = H - bottomGap - frameBottom * k;
  const playWidth = BOX.right - BOX.left;
  const frameWidth = art ? crateFrame.width * playWidth : playWidth + 2 * BOX.wall;
  const boxR = 800 + frameWidth * k / 2;
  const nextRimButton = crateBoosterRow(H, 800, k, oy, art, 112, 84, 10);
  // Панели слева и справа узкие: между ними и ящиком остаётся место (фон, будущая прокачка и расширение ящика)
  const topY = 14;
  const playerPanel = { x: 116, y: topY, w: 372, h: 92, r: 18 }; // левее — крупная кнопка меню (styles.js)
  const avatarR = playerPanel.h / 2 - WOOD.width;
  const coinsCard = { x: playerPanel.x, y: playerPanel.y + playerPanel.h + 5, w: 264, h: 44 };
  const ordersY = coinsCard.y + coinsCard.h + 14;
  const cardW = 232;
  const cardStep = 181;
  const cardsX = playerPanel.x;
  const cards = Array.from({ length: ORDER_COUNT }, (_, i) => ({ x: cardsX, y: ordersY + i * cardStep, w: cardW, h: 167 }));
  const rw = 337;
  const rx = W - 20 - rw;
  const scoreCard = { x: rx, y: topY, w: rw, h: 94 };
  return {
    land, W, H, k, ox, oy,
    cards,
    replace: cards.map(orderSpeedButton),
    cardIcon: { dx: cardW * 0.73, dy: 82, size: 91 },
    next: { x: 800 - 170, y: topY, w: 340, h: 62, row: true, compact: true, slot: 22 },
    buttons: BOOSTERS.map((b) => {
      const big = 116;
      const small = Math.round(big * 0.7);
      if (b.id === 'remove') return { x: boxR + 14, y: 654, w: big, h: big };
      if (b.id === 'pick') return { x: boxR + 14, y: 654 - small - 14, w: small, h: small };
      return nextRimButton();
    }),
    hud: null,
    player: { x: playerPanel.x + playerPanel.h / 2, y: playerPanel.y + playerPanel.h / 2, r: avatarR },
    playerPanel,
    coinsCard,                                     // «Заработано»
    scoreCard,
    board: { x: rx, y: scoreCard.y + scoreCard.h + 12, w: rw, h: 434 },
    scorePos: { x: rx + rw / 2, y: scoreCard.y + scoreCard.h / 2 },
    panels: [],
    special: { x: cardsX, y: ordersY + ORDER_COUNT * cardStep, w: 318, h: cards[0].h },
    hint: null,
    popupFont: 34,
  };
}
// Текущая раскладка и логический размер экрана (меняются при повороте/изменении окна)
let L = makeLayout(false);
let layoutAspect = 960 / 540; // высота/ширина окна для узкой раскладки
let W = L.W;
let H = L.H;
// Мир → экран и обратно
const toScreen = (x, y) => ({ x: x * L.k + L.ox, y: y * L.k + L.oy });
const toWorld = (p) => ({ x: (p.x - L.ox) / L.k, y: (p.y - L.oy) / L.k });
// Фиксированный шаг физики, мс.
const STEP = 1000 / 60;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// Плавные кривые для анимаций
const easeOut = (t) => 1 - (1 - t) * (1 - t);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export function createFermaMerge(container, options = {}) {
  const Matter = window.Matter;
  if (!Matter) throw new Error('Matter.js не подключён: добавьте <script> с matter.min.js до game.js');
  const { Engine, Bodies, Body, Composite, Events, Query } = Matter;
  // Вогнутые формы (по контуру картинки) Matter разбивает на выпуклые части с помощью poly-decomp
  if (window.decomp && Matter.Common.setDecomp) Matter.Common.setDecomp(window.decomp);

  const levels = options.levels || LEVELS;
  // Камни хранятся как особые «уровни» 's0'…'s3' (номер — размер камня);
  // info() отдаёт описание и для овощей, и для камней.
  const STONE_ID = 's0';                       // камень, который падает сверху
  const STONE_MAX = STONE.sizes.length - 1;    // самый большой камень
  const isStone = (level) => typeof level === 'string';
  const stoneSize = (level) => Number(level.slice(1));
  const stoneInfo = STONE.sizes.map((id) => ({ ...STONE, radius: levels[id].radius }));
  const info = (level) => (isStone(level) ? stoneInfo[stoneSize(level)] : levels[level]);
  // Картинки предметов: грузятся один раз; пока не загрузились — рисуем цветной круг
  // Готовые к рисованию картинки: { canvas, cx, cy } — cx, cy — центр масс рисунка в пикселях canvas.
  // Canvas нарисован в DETAIL раз крупнее размера в игре (чётко на ретине и на широком экране).
  const sprites = {};
  const orderSprites = {};
  const DETAIL = 2.5;
  // Подготовка картинки: подгонка по площади к кругу, центр масс — в центр круга, единый контур
  function prepareSprite(img, radius, path, shapePoints) {
    // 1) Силуэт исходника: площадь и центр масс непрозрачных пикселей
    const sw = img.width;
    const sh = img.height;
    const src = document.createElement('canvas');
    src.width = sw;
    src.height = sh;
    const sg = src.getContext('2d', { willReadFrequently: true });
    sg.drawImage(img, 0, 0);
    const a = sg.getImageData(0, 0, sw, sh).data;
    let area = 0;
    let mx = 0;
    let my = 0;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (a[(y * sw + x) * 4 + 3] > 128) {
          area++;
          mx += x;
          my += y;
        }
      }
    }
    if (!area) return null;
    mx /= area;
    my /= area;
    // 2) «Радиус» рисунка — по среднему удалению его точек от центра (для круга это ровно его радиус).
    //    Так круглые овощи совпадают с кругом, а ветвистые (росток, редиска с листьями) не раздуваются.
    let d2 = 0;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (a[(y * sw + x) * 4 + 3] > 128) d2 += (x - mx) * (x - mx) + (y - my) * (y - my);
      }
    }
    const eqR = Math.sqrt((2 * d2) / area);
    const f = (radius * SPRITE_FIT * DETAIL) / eqR;
    const t = OUTLINE * DETAIL; // толщина контура в пикселях canvas
    const pad = Math.ceil(t * 2 + 4);
    const w = Math.ceil(sw * f) + pad * 2;
    const h = Math.ceil(sh * f) + pad * 2;
    // 3) Рисунок в нужном размере
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const og = out.getContext('2d');
    og.imageSmoothingQuality = 'high';
    og.drawImage(img, pad, pad, sw * f, sh * f);
    // Единая обводка: срезаем родную внешнюю обводку картинки и рисуем новую одной толщины для всех
    if (OUTLINE > 0) uniformOutline(og, w, h, t, path, f, pad);
    // Форма по контуру картинки: лучи из центра до края силуэта (вогнутости — тоже, без «невидимых краёв»).
    // Центр рисунка — центр масс этой формы
    const data = og.getImageData(0, 0, w, h).data;
    const shape = buildRadialShape(data, w, h, pad + mx * f, pad + my * f, shapePoints);
    if (!shape) return { canvas: out, cx: pad + mx * f, cy: pad + my * f, hull: null };
    const hull = shape.poly.map(([x, y]) => ({ x: (x - shape.cx) / DETAIL, y: (y - shape.cy) / DETAIL }));
    return { canvas: out, cx: shape.cx, cy: shape.cy, hull };
  }




  // Форма по лучам: многоугольник из SHAPE_POINTS лучей — форма для физики
  const FINE = 96;
  function buildRadialShape(data, w, h, sx, sy, points = SHAPE_POINTS) {
    const polyAt = (cx, cy, rays) => Array.from(rays, (r, i) => {
      const a = (i / rays.length) * Math.PI * 2;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    });
    // Центр: два прохода — от центра пикселей к центру масс формы
    let cx = sx;
    let cy = sy;
    for (let k = 0; k < 2; k++) {
      const c = centroid(polyAt(cx, cy, castRays(data, w, h, cx, cy, FINE)));
      if (!c) return null;
      [cx, cy] = c;
    }
    const fine = castRays(data, w, h, cx, cy, FINE);
    // Физика: каждый SHAPE_POINTS-й луч
    const step = FINE / points;
    const phys = Array.from({ length: points }, (_, i) => fine[Math.round(i * step) % FINE]);
    const poly = polyAt(cx, cy, phys);
    const c = centroid(poly);
    if (!c) return null;
    return { poly, cx: c[0], cy: c[1] };
  }


  const spriteLoads = [];
  if (USE_SPRITES) {
    // SVG: векторный край + рисунок. Сам векторный контур (первый path в файле) берём отдельно —
    // по нему рисуется ровная обводка
    const load = (key, file) => {
      const url = new URL(`./art/sprites/${file}.svg`, import.meta.url).href;
      const img = new Image();
      const pathReady = fetch(url)
        .then((r) => r.text())
        .then((txt) => {
          const m = txt.match(/<path[^>]*\sd="([^"]+)"/);
          return m ? new Path2D(m[1]) : null;
        })
        .catch(() => null);
      const imageReady = new Promise((resolve) => {
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = url;
      });
      spriteLoads.push(Promise.all([imageReady, pathReady]).then(([loaded, path]) => {
        if (!loaded) return;
        if (typeof key === 'number') orderSprites[key] = img;
        const level = info(key);
        const p = prepareSprite(img, level.radius, path, level.shapePoints);
        if (p) sprites[key] = p;
      }));
    };
    levels.forEach((_, i) => load(i, 'lvl' + String(i).padStart(2, '0')));
    STONE.sizes.forEach((_, i) => load('s' + i, 'stone' + (i + 1)));
  }
  // Может ли предмет слиться с таким же: самый большой камень — нет
  const canMerge = (level) => !isStone(level) || stoneSize(level) < STONE_MAX;
  const storageKey = options.storageKey || 'ferma-merge-best-v2'; // v2 — новая шкала очков, старый рекорд не переносим
  const coinsKey = options.coinsKey || 'ferma-merge-coins';          // кошелёк
  const pendingKey = options.pendingKey || 'ferma-merge-coins-game'; // монеты текущей игры (на случай закрытия вкладки)
  const topKey = options.topKey || 'ferma-merge-top';                // таблица рекордов (10 лучших игр)
  const storage = gameStorage(options.storage, topKey);
  const { loadNum, saveNum } = storage;
  const sessionKey = options.sessionKey || 'ferma-merge-session';    // незаконченная партия (для «Продолжить»)
  const profileKey = options.profileKey || 'ferma-merge-profile';    // запас помощников, покупки, внешность
  const TOP_SIZE = 10;
  const RECORDS_SIZE = 50;
  const ordersKey = options.ordersKey || 'ferma-merge-orders';

  // ---------- DOM ----------
  injectStyles(FONT);
  const root = document.createElement('div');
  root.className = 'fm-root';
  const canvas = document.createElement('canvas');
  canvas.className = 'fm-canvas';
  // Экраны поверх игры (HTML): старт, пауза, конец игры, покупка помощника, реклама
  function makeScreen(html) {
    const el = document.createElement('div');
    el.className = 'fm-over fm-hidden';
    el.innerHTML = `<div class="fm-panel">${html}</div>`;
    root.appendChild(el);
    return el;
  }
  const iconUrl = (folder, name) => new URL(`./art/${folder}/ui/${name}.png`, import.meta.url).href;
  const menuIcon = (name) => `<img class="fm-ico" src="${iconUrl('menu-icons', name)}" alt="">`;
  const tools = {
    remove: ['sickle', 'sickle-steel', 'sickle-gold', 'sickle-diamond'],
    pick: ['pickaxe', 'pickaxe-iron', 'pickaxe-gold', 'pickaxe-diamond'],
    shake: ['sort'],
    stones: ['remove-stones'],
    fertilize: ['fertilizer'],
  };
  const toolIcon = (id, level = 0) => iconUrl(level ? 'upgrade-icons' : 'tools', tools[id][level]);
  const deliveryIcons = ['delivery-cart', 'delivery-wagon', 'delivery-truck'];
  const iconThumb = (src, className = '') => {
    const img = document.createElement('img');
    img.className = ['fm-thumb', 'fm-thumb-icon', className].filter(Boolean).join(' ');
    img.alt = '';
    img.src = src;
    return img;
  };
  function basketSizeThumb(level) {
    const img = iconThumb(iconUrl('upgrade-icons', 'basket-large'));
    const inset = (1 - level.height / BASKET_LEVELS.at(-1).height) * 50;
    img.style.padding = `${2 * inset}% ${inset}% 0`;
    return img;
  }
  const TOGGLES = `
    <div class="fm-row">
      <button type="button" class="fm-btn fm-small fm-alt" data-act="sound">Звук ${menuIcon('sound')}</button>
      <button type="button" class="fm-btn fm-small fm-alt" data-act="music">Музыка ${menuIcon('music')}</button>
    </div>`;
  root.append(canvas);
  // Сцена вокруг поля (на широком экране видна по бокам): небо, холмы, амбар, забор, подсказка
  const sceneCanvas = document.createElement('canvas');
  sceneCanvas.className = 'fm-scene';
  container.prepend(sceneCanvas);
  const sceneCtx = sceneCanvas.getContext('2d');
  // Компьютер с мышью — показываем подсказку по клавишам
  const isDesktop = window.matchMedia?.('(pointer: fine)').matches ?? false;
  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button';
  pauseBtn.className = 'fm-pause fm-hidden';
  pauseBtn.dataset.act = 'pause';
  pauseBtn.setAttribute('aria-label', 'Меню');
  // Крупная кнопка меню: значок и подпись, чтобы сразу было понятно, что это меню
  pauseBtn.innerHTML = '<span class="fm-pause-ico">☰</span><span class="fm-pause-label">Меню</span>';
  const quickControls = document.createElement('div');
  quickControls.className = 'fm-quick-controls fm-hidden';
  quickControls.innerHTML = `
    <button type="button" class="fm-pause fm-quick" data-act="sound" aria-label="Звук">${menuIcon('sound')}</button>
    <button type="button" class="fm-pause fm-quick" data-act="music" aria-label="Музыка">${menuIcon('music')}</button>`;
  quickControls.prepend(pauseBtn);
  root.append(quickControls);

  const menuEl = makeScreen(`
    <div class="fm-menu-head">
      <h1 class="fm-menu-heading">Ферма: слияние</h1>
      <button type="button" class="fm-close fm-hidden" data-act="continue" aria-label="Вернуться в игру">✕</button>
      <div class="fm-menu-stats">
        <span>Рекорд <b data-f="best"></b></span>
        <span class="fm-menu-wallet" aria-label="Монеты"><span class="fm-coin" aria-hidden="true"></span><b data-f="wallet"></b></span>
      </div>
    </div>
    <button type="button" class="fm-btn fm-hidden" data-act="continue">▶ Продолжить</button>
    <button type="button" class="fm-btn" data-act="play">Играть</button>
    <button type="button" class="fm-btn fm-alt fm-hidden" data-act="exit-run">Выйти в меню</button>
    <button type="button" class="fm-btn fm-alt" data-act="daily">Награды за вход</button>
    <div class="fm-menu-grid">
      <button type="button" class="fm-btn fm-alt fm-mid" data-act="shop">${menuIcon('shop')} Магазин</button>
      <button type="button" class="fm-btn fm-alt fm-mid" data-act="char">${menuIcon('backpack')} Рюкзак</button>
      <button type="button" class="fm-btn fm-alt fm-mid" data-act="top">${menuIcon('records')} Рекорды</button>
    </div>
    ${TOGGLES}`);
  const confirmEl = makeScreen(`
    <div class="fm-title fm-run-title">Игра будет завершена.<br>Вы уверены?</div>
    <button type="button" class="fm-btn fm-ad fm-run-choice" data-act="confirm-double">Завершить и удвоить выигрыш - <span data-f="doubleCoins"></span> <span class="fm-coin" role="img" aria-label="монет"></span> 📺</button>
    <button type="button" class="fm-btn fm-run-choice" data-act="confirm-run">Завершить и забрать выигрыш - <span data-f="takeCoins"></span> <span class="fm-coin" role="img" aria-label="монет"></span></button>
    <button type="button" class="fm-btn fm-alt" data-act="cancel-run">Отмена</button>`);
  let endRunAction;
  const dailyEl = makeScreen(`
    <button type="button" class="fm-close" data-act="back" aria-label="Закрыть">✕</button>
    <div class="fm-title">Награды за вход</div>
    <ol class="fm-daily-days" aria-label="Награды по дням"></ol>
    <button type="button" class="fm-btn" data-act="claim-daily"></button>
    <button type="button" class="fm-btn fm-alt" data-act="back">Назад</button>`);
  dailyEl.querySelector('.fm-panel').classList.add('fm-daily-panel');
  // Первый вход: выбор аватарки (только игровые: Фермер или Фермерша)
  const pickEl = makeScreen(`
    <div class="fm-pick-row"></div>
    <div class="fm-pick-hint">Сменить аватарку можно будет в рюкзаке</div>`);
  pickEl.querySelector('.fm-panel').classList.add('fm-pick-panel'); // панель по размеру карточек
  const overEl = makeScreen(`
    <div class="fm-title">Ящик переполнен!</div>
    <div class="fm-record fm-hidden">Новый рекорд!</div>
    <div class="fm-res">Очки: <b data-f="score"></b></div>
    <div class="fm-best">Рекорд: <span data-f="best"></span></div>
    <button type="button" class="fm-btn fm-ad fm-run-choice" data-act="double">Удвоить выигрыш - <span data-f="doubleCoins"></span> <span class="fm-coin" role="img" aria-label="монет"></span> 📺</button>
    <button type="button" class="fm-btn fm-run-choice" data-act="menu">Забрать <span data-f="takeCoins"></span> <span class="fm-coin" role="img" aria-label="монет"></span></button>`);
  const buyEl = makeScreen(`
    <div class="fm-title" data-f="buyTitle"></div>
    <div class="fm-best">Закончились. Запас пополняется в магазине - в меню.</div>
    <button type="button" class="fm-btn fm-ad" data-act="buyAd">📺 Получить за рекламу</button>
    <button type="button" class="fm-btn fm-alt" data-act="cancel">Отмена</button>`);
  const shopEl = makeScreen(`
    <button type="button" class="fm-close" data-act="back" aria-label="Закрыть">✕</button>
    <div class="fm-title">${menuIcon('shop')} Магазин</div>
    <div class="fm-res"><span class="fm-coin"></span> <b data-f="wallet"></b></div>
    <div class="fm-tabs">
      <button type="button" class="fm-tab" data-act="tab" data-arg="upgrade">Прокачка</button>
      <button type="button" class="fm-tab" data-act="tab" data-arg="boosters">Инструменты</button>
      <button type="button" class="fm-tab" data-act="tab" data-arg="basket">Корзинки</button>
      <button type="button" class="fm-tab" data-act="tab" data-arg="bg">Фоны</button>
      <button type="button" class="fm-tab" data-act="tab" data-arg="avatar">Аватарки</button>
    </div>
    <div class="fm-shop"></div>
    <button type="button" class="fm-btn" data-act="back">Назад</button>`);
  shopEl.querySelector('.fm-panel').classList.add('fm-wide', 'fm-fixed'); // fm-fixed — постоянная высота
  const charEl = makeScreen(`
    <button type="button" class="fm-close" data-act="back" aria-label="Закрыть">✕</button>
    <div class="fm-title">${menuIcon('backpack')} Рюкзак</div>
    <div class="fm-char-wrap">
      <div>
        <div class="fm-tabs">
          <button type="button" class="fm-tab" data-act="btab" data-arg="basket">Корзинка</button>
          <button type="button" class="fm-tab" data-act="btab" data-arg="bg">Фон</button>
          <button type="button" class="fm-tab" data-act="btab" data-arg="avatar">Аватарка</button>
          <button type="button" class="fm-tab" data-act="btab" data-arg="tools">Снаряжение</button>
        </div>
        <div class="fm-char"></div>
      </div>
    </div>
    <button type="button" class="fm-btn" data-act="back">Назад</button>`);
  charEl.querySelector('.fm-panel').classList.add('fm-wide');
  const rescueAdEl = makeScreen(`
    <div class="fm-title">Спасти корзинку?</div>
    <div class="fm-best" data-f="rescueAdHint" role="status"></div>
    <button type="button" class="fm-btn fm-ad" data-act="rescueAd">📺 Посмотреть рекламу</button>
    <button type="button" class="fm-btn fm-alt" data-act="rescueLose">Проиграть</button>`);
  const adEl = makeScreen(`
    <div class="fm-title">Реклама недоступна</div>
    <div class="fm-best">Попробуй ещё раз позже</div>
    <button type="button" class="fm-btn" data-act="ad-back">Вернуться</button>`);
  const topEl = makeScreen(`
    <button type="button" class="fm-close" data-act="back" aria-label="Закрыть">✕</button>
    <div class="fm-title">${menuIcon('records')} Рекорды</div>
    <div class="fm-tabs fm-hidden" data-records-tabs>
      <button type="button" class="fm-tab" data-act="records-global">Общий рейтинг</button>
      <button type="button" class="fm-tab" data-act="records-local">На устройстве</button>
    </div>
    <button type="button" class="fm-tab fm-hidden" data-act="platform-rating">Рейтинг площадки</button>
    <ol class="fm-top"></ol>
    <button type="button" class="fm-btn" data-act="back">Назад</button>`);
  const upgradeTooltip = document.createElement('div');
  upgradeTooltip.className = 'fm-upgrade-tooltip fm-hidden';
  upgradeTooltip.setAttribute('role', 'tooltip');
  root.append(upgradeTooltip);
  const hideUpgradeTooltip = () => upgradeTooltip.classList.add('fm-hidden');
  shopEl.addEventListener('scroll', hideUpgradeTooltip, true);
  charEl.addEventListener('scroll', hideUpgradeTooltip, true);
  root.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.fm-upgrade-info')) hideUpgradeTooltip();
  });

  function showUpgradeTooltip(rect, text) {
    upgradeTooltip.textContent = text;
    upgradeTooltip.classList.remove('fm-hidden');
    const { offsetWidth: width, offsetHeight: height } = upgradeTooltip;
    const margin = 8;
    const left = Math.max(margin, Math.min(rect.left + (rect.width - width) / 2, window.innerWidth - width - margin));
    const above = rect.top - height - margin;
    const top = above >= margin ? above : Math.min(rect.bottom + margin, window.innerHeight - height - margin);
    upgradeTooltip.style.left = left + 'px';
    upgradeTooltip.style.top = Math.max(margin, top) + 'px';
  }

  const pickDropChance = (upgradeIndex) => PICK_STONE_REWARD.chanceByLevel[upgradeIndex];
  function pickUpgradeEffect(upgradeIndex) {
    const chance = Math.round(pickDropChance(upgradeIndex) * 100);
    const cooldown = Math.round(TOOL_UPGRADES.cut * upgradeIndex * 100);
    const chanceText = `Шанс выпадения монет: ${chance}%`;
    return cooldown > 0 ? `${chanceText}. Перезарядка на ${cooldown}% короче` : chanceText;
  }

  function coinUpgradeEffect(kind, steps) {
    if (!steps) return '';
    const cooldown = Math.round(TOOL_UPGRADES.cut * steps * 100);
    const bonus = TOOL_UPGRADES.coinBonusPct[kind] * steps;
    const timer = kind === 'delivery' ? 'Ожидание' : 'Перезарядка';
    const reward = kind === 'delivery' ? 'к награде за заказы' : 'к монетам за сбор';
    return `${timer} на ${cooldown}% короче. +${bonus}% ${reward}`;
  }

  function upgradeInfo(kind, effect = '') {
    if (kind === 'basket') {
      const size = effect || 'Обычная ширина и высота корзинки';
      return `${size}. Размер можно выбрать в рюкзаке.`;
    }
    const details = {
      sickle: 'Серп собирает выбранный овощ за монеты и очки.',
      pick: 'Кирка разбивает выбранный камень. Из него могут выпасть монеты.',
      delivery: 'Доставка сокращает ожидание новых обычных и специальных заказов.',
    };
    return effect ? `${details[kind]} ${effect}.` : details[kind];
  }

  const screens = [menuEl, confirmEl, dailyEl, pickEl, overEl, buyEl, adEl, topEl, shopEl, charEl, rescueAdEl];
  // Показать один экран (или ни одного — null)
  function showScreen(el) {
    hideUpgradeTooltip();
    for (const sc of screens) sc.classList.toggle('fm-hidden', sc !== el);
    const menuOpen = el === menuEl && hasSession();
    const playingNow = el === null && mode === 'play' && !paused && !gameOver;
    const controlsVisible = menuOpen || playingNow;
    quickControls.classList.toggle('fm-hidden', !controlsVisible);
    quickControls.classList.toggle('fm-menu-open', menuOpen);
    pauseBtn.classList.toggle('fm-hidden', !controlsVisible);
    pauseBtn.setAttribute('aria-expanded', String(menuOpen));
  }
  // Заполнить поля data-f="…" на экране
  function fill(el, values) {
    for (const [k, v] of Object.entries(values)) {
      el.querySelectorAll(`[data-f="${k}"]`).forEach((n) => { n.textContent = v; });
    }
  }
  container.appendChild(root);
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const portraitImages = new Map();
  const portraitIds = new Set([...CUSTOMERS, ...SPECIAL_CUSTOMERS, ...AVATARS.filter((av) => av.portrait)].map(({ id }) => id));
  for (const id of portraitIds) {
    const image = new Image();
    image.src = new URL(`./art/portraits/ui/${id}.png`, import.meta.url).href;
    portraitImages.set(id, image);
  }
  const toolImages = Object.fromEntries(Object.entries(tools).map(([id, names]) => [
    id, names.map((_, level) => {
      const image = new Image();
      image.src = toolIcon(id, level);
      return image;
    }),
  ]));
  const lockImage = new Image();
  lockImage.src = iconUrl('menu-icons', 'lock');
  const coinImage = new Image();
  coinImage.src = COIN_IMAGE;

  // ---------- Состояние ----------
  const engine = Engine.create();
  engine.positionIterations = 10; // устойчивее стопки предметов
  engine.velocityIterations = 8;
  const world = engine.world;

  let score = 0;
  let shownScore = 0;
  let lastScoreTick = -Infinity;
  let best = loadNum(storageKey);
  let bestAtStart = best;
  // Кошелёк + монеты незаконченной прошлой игры (если вкладку закрыли посреди партии)
  // Если осталась незаконченная партия — её монеты остаются в ней (вернутся по «Продолжить»),
  // иначе монеты прошлой игры (вкладку закрыли посреди партии) переходят в кошелёк
  const savedSession = loadSession();
  let wallet = loadNum(coinsKey) + (savedSession ? 0 : loadNum(pendingKey));
  saveNum(coinsKey, wallet);
  let gameCoins = savedSession ? loadNum(pendingKey) : 0; // монеты, собранные в текущей игре
  if (!savedSession) saveNum(pendingKey, 0);
  let coinsBumpAt = -1e9;   // время последнего пополнения монет (для «подпрыгивания»)
  let mode = 'menu';        // 'menu' — стартовый экран, 'play' — идёт игра
  let profile = loadProfile();
  let shopTab = 'upgrade'; // магазин открывается на первой вкладке — «Прокачка»
  let gameActive = false;   // партия начата и ещё не записана в таблицу рекордов
  let lastTopAt = 0;        // время последней записанной игры — подсвечиваем её в таблице
  let topCache = [];        // таблица рекордов в памяти (для панели «Топ-10» на широком экране)
  // Общий рейтинг игроков (например, таблица лидеров Яндекс Игр).
  // Если задан через setLeaderboard — показываем его вместо рекордов этого устройства.
  let leaderboard = null;
  let leaderboardOwn = null;
  let localRecords = false;
  // Игрок: имя и фото. На Яндекс Играх их передаёт SDK (см. setPlayer / options.player),
  // иначе — «Фермер» и значок фермера.
  const player = { name: '', photo: null };
  function setPlayer(p) {
    player.name = (p && p.name) || '';
    player.photo = null;
    if (p && p.photo) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { player.photo = img; };
      img.src = p.photo;
    }
  }
  setPlayer(options.player);
  let coinsDoubled = false;     // монеты за игру уже удвоены (за рекламу) — второй раз не предлагаем
  let buyIndex = -1;            // какой помощник сейчас покупаем
  // Перезарядка инструментов с cooldownStepSec («Собрать», «Кирка»): сколько раз использовали и когда снова можно
  let coolCount = {};
  let coolReadyAt = {};
  let replaceCount = 0;         // сколько раз за игру нажимали «Заменить»
  const audio = createAudio();
  let current = 0;          // уровень предмета в руке
  let queue = [];           // уровни следующих предметов: queue[0] — ближайший
  let holdX = (BOX.left + BOX.right) / 2; // позиция руки по X
  let canDrop = true;
  let dropReadyAt = 0;
  let simTime = 0;          // игровое время, мс
  // Спецзаказ: два предмета за ×2, золотая карточка, ограниченное время. Появляется случайно
  let expiredSpecial = null;
  const thanks = new Map(); // «спасибо» после сдачи: номер карточки (null — спецзаказ) → облачко (висит на месте, карточка улетает)
  let special = null;       // { levels: [a, b], reward, endsAt, bornAt, shakeAt }
  let nextSpecialAt = 0;    // игровое время, когда появится следующий
  let specialWaitMs = 1;    // сколько всего ждать следующего (для полоски)
  let lineContactTimers = new WeakMap();
  let overTimer = 0;        // самое долгое текущее касание линии
  let gameOver = false;
  let paused = false;
  let platformPaused = false;
  let acc = 0;
  let lastTs = null;
  let rafId = 0;
  let destroyed = false;
  let freeUses = BOOSTERS.map((b) => b.free); // сколько бесплатных использований осталось в этой игре
  const buttonShakeAt = BOOSTERS.map(() => -1e9); // «нельзя» — кнопка покачивается
  let targeting = false;    // инструмент с выбором предмета (id), пока ждём нажатия на предмет; false — нет
  let sorting = [];         // сортировка при «Отсортировать»: { body, sx, sy, tx, ty }
  let sortStart = 0;        // когда (simTime) началась сортировка
  let shakeVisualAt = -1e9; // начало анимации тряски ящика
  let graceUntil = 0;       // до этого момента (simTime) переполнение не проверяем
  let rescue = false;       // переполнение: 'menu' — всё серое, светятся помощники; 'pick' — выбор предмета серпом; 'ad' — выбор рекламы или проигрыша
  let rescueIdx = [];       // какие помощники (номера в BOOSTERS) светятся зелёным
  const mergeQueue = [];
  const popups = [];        // всплывающие «+очки» и «+монеты»
  let specialBurstAt = -Infinity;
  const flashes = [];       // вспышки слияния
  let goldFlashAt = -1e9;   // золотая вспышка на весь экран (две золотые тыквы)
  const particles = [];     // частицы слияния
  const stoneBreaks = [];
  const coinFlights = [];
  const fertilizerFlights = [];
  const avatarFlights = [];
  const pendingMeets = []; // знакомство после первого спецзаказа ждёт подсказку про удобрение
  let meetCard = null;      // карточка знакомства с заказчиком на экране (полёт аватарки на стадии 'card')
  const fertilizerButtonIndex = BOOSTERS.findIndex(({ id }) => id === 'fertilize');

  function availableBoosterStock(id) {
    const stock = profile.inv[id] || 0;
    if (id !== 'fertilize') return stock;
    return stock - fertilizerFlights.reduce((sum, flight) => sum + flight.amount, 0);
  }
  const orderDeliveries = new Map();
  const flyers = [];        // предметы, улетающие в заказ
  // Текущие заказы: { level, waitLeft, cooldownMs, cooling, bornAt, shakeAt, who }.
  // waitLeft — сколько мс ещё ждать новый заказ. Таймер идёт ТОЛЬКО во время игры:
  // в меню, на паузе, в магазине, на рекламе и при закрытой игре он стоит.
  let orders = [];
  let scale = 1;
  let dpr = 1;

  // ---------- Стены ящика ----------
  // Физические стенки намного толще нарисованных (T) — быстрый предмет не «проскочит» сквозь них.
  // Боковые стенки идут до самого верха экрана, сверху — невидимый потолок по краю экрана:
  // предмет не может вылететь за пределы ящика.
  const T = 200;
  const wallOpts = { isStatic: true, friction: 0.3, restitution: BOUNCE, label: 'wall' };
  // Боковые стенки и потолок без трения: иначе предмет «прилипает» к стенке и медленно сползает
  const sideOpts = { ...wallOpts, friction: 0, frictionStatic: 0 };
  // Наклонная стенка: толстый прямоугольник, внутренняя грань которого идёт по краю ящика
  // от самого верха экрана до низа (ниже дна)
  function slantWall(edgeX, outward) {
    const y1 = -T;
    const y2 = BOX.bottom + T;
    const x1 = edgeX(y1);
    const x2 = edgeX(y2);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const dx = (x2 - x1) / len;
    const dy = (y2 - y1) / len;
    // Нормаль наружу: для левой стенки влево, для правой — вправо
    const nx = outward * dy;
    const ny = -outward * dx;
    return Bodies.rectangle((x1 + x2) / 2 + nx * T / 2, (y1 + y2) / 2 + ny * T / 2, T, len, {
      ...sideOpts,
      angle: -Math.asin(dx),
    });
  }
  let walls = [];
  function buildWalls() {
    if (walls.length) Composite.remove(world, walls);
    const floorL = innerLeft(BOX.bottom);
    const floorR = innerRight(BOX.bottom);
    const topW = innerRight(-T) - innerLeft(-T);
    walls = [
      slantWall(innerLeft, -1),                                                                       // левая
      slantWall(innerRight, 1),                                                                       // правая
      Bodies.rectangle((floorL + floorR) / 2, BOX.bottom + T / 2, floorR - floorL + 2 * T, T, wallOpts), // дно
      Bodies.rectangle((BOX.left + BOX.right) / 2, -T / 2, topW + 2 * T, T, sideOpts),                 // потолок
    ];
    Composite.add(world, walls);
  }
  buildWalls();
  // Размер ящика по уровню прокачки: ширина и высота от среднего ящика; дно и центр на месте
  let boxLevel = 0;
  const SIZE_LABELS = ['S', 'M', 'L']; // подписи размеров корзинки в рюкзаке
  function applyBoxLevel(level) {
    boxLevel = Math.max(0, Math.min(BASKET_LEVELS.length - 1, level | 0));
    const lv = BASKET_LEVELS[boxLevel];
    const cx = (BOX_BASE.left + BOX_BASE.right) / 2;
    const halfW = ((BOX_BASE.right - BOX_BASE.left) * lv.width) / 2;
    BOX.left = cx - halfW;
    BOX.right = cx + halfW;
    const art = currentBasket().art;
    activeBoxSlope = art ? 0 : boxSlope;
    if (art) {
      BOX.top = BOX.bottom - (BOX.right - BOX.left) * art.playHeight - 12;
    } else {
      BOX.top = BOX.bottom - (BOX_BASE.bottom - BOX_BASE.top) * lv.height;
    }
    LINE_Y = BOX.top + 12;
    HOLD_Y = BOX.top - 48;
    buildWalls();
    L = makeLayout(L.land, art, layoutAspect);
    W = L.W;
    H = L.H;
    holdX = Math.max(BOX.left, Math.min(BOX.right, holdX));
    if (typeof drawScene === 'function' && scale) drawScene();
  }

  // Страховка: если предмет всё же вылетел из ящика, возвращаем его внутрь.
  // Срабатывает, только когда центр предмета оказался за стенкой/полом/потолком.
  // Обычное лёгкое «вдавливание» при ударе не трогаем — иначе гасится отскок.
  function keepInside() {
    for (const b of fruits()) {
      const { x, y } = b.position;
      const escaped = !Number.isFinite(x + y) || x < innerLeft(y) || x > innerRight(y) || y > BOX.bottom || y < 0;
      if (!escaped) continue;
      const r = b.r;
      Body.setPosition(b, {
        x: Number.isFinite(x) ? Math.max(innerLeft(y) + r, Math.min(innerRight(y) - r, x)) : (BOX.left + BOX.right) / 2,
        y: Number.isFinite(y) ? Math.max(r, Math.min(BOX.bottom - r, y)) : BOX.top,
      });
      Body.setVelocity(b, { x: 0, y: 0 });
    }
  }

  // ---------- Столкновения: слияния и «желе» ----------
  // Отмечаем пары одинаковых предметов; само слияние — после шага физики.
  function markMerges(pairs) {
    for (const pair of pairs) {
      const a = pair.bodyA.parent; // у составной формы столкнулась её часть — берём сам предмет
      const b = pair.bodyB.parent;
      if (a.isFruit && b.isFruit && a.level === b.level && canMerge(a.level) && !a.merging && !b.merging) {
        a.merging = b.merging = true;
        mergeQueue.push({ a, b });
      }
    }
  }
  let lastImpactAt = -Infinity;
  function onCollisionStart(e) {
    markMerges(e.pairs);
    let strongestImpact = 0;
    let impactSound = 'fruitImpact';
    const [leftWall, rightWall, floor] = walls;
    // Удар: толкаем «пружину» сплющивания пропорционально скорости сближения
    for (const pair of e.pairs) {
      const a = pair.bodyA.parent; // у составной формы столкнулась её часть — берём сам предмет
      const b = pair.bodyB.parent;
      const n = pair.collision.normal;
      const aNormalSpeed = a.velocity.x * n.x + a.velocity.y * n.y;
      const bNormalSpeed = b.velocity.x * n.x + b.velocity.y * n.y;
      const speed = Math.abs(aNormalSpeed - bNormalSpeed);
      kickJelly(a, n, speed);
      kickJelly(b, n, speed);
      // Для предметов, которые сейчас сольются, прозвучит эффект слияния.
      if (a.merging || b.merging) continue;
      if (speed > strongestImpact && (
        (a.isFruit && (b.isFruit || b === floor)) ||
        (b.isFruit && a === floor) ||
        (a.isFruit && isStone(a.level) && (b === leftWall || b === rightWall)) ||
        (b.isFruit && isStone(b.level) && (a === leftWall || a === rightWall))
      )) {
        strongestImpact = speed;
        // Тембр задаёт предмет, который сильнее движется вдоль линии удара.
        const strikingBody = Math.abs(aNormalSpeed) >= Math.abs(bNormalSpeed) ? a : b;
        impactSound = isStone(strikingBody.level) ? 'soft' : 'fruitImpact';
      }
    }
    if (strongestImpact >= FRUIT_IMPACT_SOUND.minSpeed) {
      const now = performance.now();
      if (now - lastImpactAt >= FRUIT_IMPACT_SOUND.intervalMs) {
        lastImpactAt = now;
        audio.play(impactSound);
      }
    }
  }
  function onCollisionActive(e) {
    markMerges(e.pairs);
  }
  Events.on(engine, 'collisionStart', onCollisionStart);
  Events.on(engine, 'collisionActive', onCollisionActive);

  // «Желейность»: у каждого предмета есть пружина sq (доля сплющивания вдоль sqAng).
  // Физическое тело остаётся кругом — деформация только при отрисовке.
  function kickJelly(body, n, speed) {
    if (!body.isFruit) return;
    const v = Math.min(2.2, speed * 0.25);
    if (v < 0.15) return; // лёгкие касания не дёргают предмет
    body.sqAng = Math.atan2(n.y, n.x);
    body.sqV += v;
    body.sqV2 -= v * JELLY.wobble.share; // поперёк — в другую сторону: предмет «переливается»
  }
  function updateJelly(dt) {
    for (const b of fruits()) {
      if (b.sq === 0 && b.sqV === 0) continue;
      b.sqV += (-JELLY.stiffness * b.sq - JELLY.damping * b.sqV) * dt;
      b.sq += b.sqV * dt;
      if (b.sq > JELLY.max) { b.sq = JELLY.max; b.sqV = Math.min(b.sqV, 0); }
      if (b.sq < -JELLY.max) { b.sq = -JELLY.max; b.sqV = Math.max(b.sqV, 0); }
      if (Math.abs(b.sq) < 0.001 && Math.abs(b.sqV) < 0.01) { b.sq = 0; b.sqV = 0; }
    }
    // Второе, мягкое покачивание
    const W = JELLY.wobble;
    for (const b of fruits()) {
      if (b.sq2 === 0 && b.sqV2 === 0) continue;
      b.sqV2 += (-W.stiffness * b.sq2 - W.damping * b.sqV2) * dt;
      b.sq2 += b.sqV2 * dt;
      const m = JELLY.max * 0.6;
      if (b.sq2 > m) { b.sq2 = m; b.sqV2 = Math.min(b.sqV2, 0); }
      if (b.sq2 < -m) { b.sq2 = -m; b.sqV2 = Math.max(b.sqV2, 0); }
      if (Math.abs(b.sq2) < 0.001 && Math.abs(b.sqV2) < 0.01) { b.sq2 = 0; b.sqV2 = 0; }
    }
  }

  // Придавливание: кто на ком лежит — по текущим контактам. Вес передаётся вниз по стопке:
  // предмет несёт свой вес и всё, что лежит на нём, и делит это между опорами под собой.
  function updatePress() {
    const list = fruits().filter((b) => b.isAlive);
    const below = new Map(); // предмет → те, на кого он опирается
    for (const pair of engine.pairs.list) {
      if (!pair.isActive || pair.isSensor) continue;
      const a = pair.bodyA.parent; // у составной формы столкнулась её часть — берём сам предмет
      const b = pair.bodyB.parent;
      if (!a.isFruit || !b.isFruit) continue;
      const dy = b.position.y - a.position.y;
      const dx = b.position.x - a.position.x;
      if (Math.abs(dy) < Math.abs(dx) * 0.6) continue; // бок о бок — не давят
      const [up, down] = dy > 0 ? [a, b] : [b, a];
      if (!below.has(up)) below.set(up, []);
      below.get(up).push(down);
    }
    for (const b of list) b.carry = 0;
    // Сверху вниз: верхние отдают свой вес нижним
    list.sort((p, q) => p.position.y - q.position.y);
    for (const b of list) {
      const sup = below.get(b);
      if (!sup) continue;
      const share = (b.mass + b.carry) / sup.length;
      for (const d of sup) d.carry += share;
    }
    const P = JELLY.press;
    for (const b of list) {
      const target = Math.min(P.max, (P.k * b.carry) / b.mass);
      b.press += (target - b.press) * 0.2; // плавно, без рывков
      if (b.press < 0.0005 && target === 0) b.press = 0;
    }
  }

  // Камень тянет на дно: падает быстрее и почти не подпрыгивает.
  // Упругость пары в движке берётся по более упругому телу, поэтому отскок гасим здесь:
  // каждый кадр у камня остаётся только часть скорости вверх.
  function weighStones() {
    for (const b of fruits()) {
      if (!isStone(b.level) || !b.isAlive || sorting.some((s) => s.body === b)) continue;
      const vy = b.velocity.y < 0 ? b.velocity.y * STONE.upDamp : b.velocity.y;
      Body.setVelocity(b, { x: b.velocity.x * 0.96, y: vy + STONE.gravity });
    }
  }

  // Отменить ждущие слияния (поле меняется целиком): предметы снова обычные
  function clearMerges() {
    for (const { a, b } of mergeQueue) a.merging = b.merging = false;
    mergeQueue.length = 0;
  }
  // ---------- Комбо ----------
  let combo = 0;            // длина текущей цепочки слияний
  let lastMergeAt = -1e9;   // игровое время последнего слияния
  // Новое слияние: продлеваем комбо (или начинаем новое)
  function onMerge() {
    combo = simTime - lastMergeAt < COMBO.windowMs ? combo + 1 : 1;
    lastMergeAt = simTime;
    return combo;
  }
  // Очки за слияние: в комбо (со второго слияния подряд) — в COMBO.scoreMul раз больше
  const comboPoints = (points, cmb) => (cmb >= 2 ? Math.round(points * COMBO.scoreMul) : points);
  function processMerges() {
    for (const { a, b } of mergeQueue) {
      // Предмет мог уже уйти в заказ — тогда слияния нет
      if (!a.isAlive || !b.isAlive) {
        a.merging = b.merging = false;
        continue;
      }
      const cmb = onMerge();
      const x = (a.position.x + b.position.x) / 2;
      const y = (a.position.y + b.position.y) / 2;
      const lvl = a.level;
      removeFruit(a);
      removeFruit(b);

      // Два одинаковых камня — камень следующего размера
      if (isStone(lvl)) {
        const next = 's' + (stoneSize(lvl) + 1);
        const r = info(next).radius;
        blast(x, y, r);
        const nb = makeFruit(next, clampX(x, r, y), y);
        nb.sqAng = Math.PI / 2;
        nb.sqV = 2.2;
        Body.setVelocity(nb, {
          x: (a.velocity.x + b.velocity.x) / 2,
          y: Math.min((a.velocity.y + b.velocity.y) / 2, 0) - MERGE_BLAST.lift,
        });
        Composite.add(world, nb);
        spawnMergeEffect(x, y, next, cmb);
        addScore(comboPoints(STONE.points, cmb), x, y);
        audio.play('soft'); // камни — глухой удар, без писка
        continue;
      }

      // Две золотые тыквы — обе исчезают, даём бонус.
      if (lvl >= levels.length - 1) {
        goldenBlast(x, y, levels[lvl].radius);
        addScore(comboPoints(TOP_MERGE_BONUS, cmb), x, y);
        // Монеты: ×2 от сбора серпом двух золотых тыкв (2 × 2 × цена тыквы)
        const reward = 4 * levels[lvl].coins;
        addGameCoins(reward);
        const sp = toScreen(x, y);
        popups.push({ x: sp.x, y: sp.y - 20, text: '+' + reward, t0: performance.now() + 250, color: '#ffd23f', coin: true, size: 2, dur: 1600 });
        audio.play('win');
        continue;
      }
      // Сначала расталкиваем соседей, потом добавляем новый предмет
      blast(x, y, levels[lvl + 1].radius);
      const nb = makeFruit(lvl + 1, clampX(x, levels[lvl + 1].radius, y), y);
      if (nb.level === ORDER_SECOND_CUSTOMER_LEVEL && hasUnlockedTomatoCustomer()) {
        secondCustomerUnlocked = true;
      }
      // Новый предмет «вздрагивает» и подпрыгивает вверх
      nb.sqAng = Math.PI / 2;
      nb.sqV = 2.2;
      Body.setVelocity(nb, {
        x: (a.velocity.x + b.velocity.x) / 2,
        y: Math.min((a.velocity.y + b.velocity.y) / 2, 0) - MERGE_BLAST.lift,
      });
      Composite.add(world, nb);
      spawnMergeEffect(x, y, lvl + 1, cmb);
      addScore(comboPoints(levels[lvl + 1].points, cmb), x, y);
      audio.play('merge', lvl + 1);
    }
    mergeQueue.length = 0;
  }

  // Небольшой взрыв: соседи получают толчок от точки слияния (с уклоном вверх).
  // Чем ближе предмет, тем сильнее толчок; тяжёлые (крупные) толкаются слабее.
  function blast(x, y, r) {
    const R = r * MERGE_BLAST.radiusMul;
    for (const b of fruits()) {
      if (!b.isAlive) continue;
      const dx = b.position.x - x;
      const dy = b.position.y - y;
      const d = Math.hypot(dx, dy);
      const reach = R + b.r;
      if (d >= reach) continue;
      // Даже дальние соседи в радиусе получают заметный толчок (не меньше 35% силы)
      const k = (0.35 + 0.65 * (1 - d / reach)) * MERGE_BLAST.power * Math.min(1, 45 / b.r + 0.35);
      const nx = d > 0.001 ? dx / d : 0;
      const ny = d > 0.001 ? dy / d : -1;
      // Случайный боковой толчок (перпендикулярно направлению) — предметы перемешиваются
      const side = (Math.random() * 2 - 1) * MERGE_BLAST.mix * k;
      Body.setVelocity(b, {
        x: b.velocity.x + nx * k - ny * side,
        y: b.velocity.y + ny * k + nx * side - k * 0.6, // и подбрасываем вверх
      });
      Body.setAngularVelocity(b, b.angularVelocity + (Math.random() * 2 - 1) * 0.15);
      // Толчок тоже «сплющивает» предмет
      b.sqAng = Math.atan2(ny, nx);
      b.sqV += Math.min(2, k * 0.3);
    }
  }

  function makeFruit(level, x, y) {
    const stone = isStone(level);
    if (!stone && level > topLevel) topLevel = level; // новый овощ открыт — на него теперь могут дать заказ
    const opts = {
      restitution: stone ? 0.05 : BOUNCE,
      friction: stone ? 0.5 : 0.2,
      frictionStatic: stone ? 0.8 : 0.4,
      density: stone ? 0.001 * STONE.density : 0.001, // камень тяжелее — его труднее сдвинуть
      label: 'fruit',
    };
    // Форма по силуэту картинки (если загрузилась), иначе круг
    const hull = USE_SHAPES && sprites[level] && sprites[level].hull;
    // minimumArea 1 — не выбрасывать мелкие части вогнутой формы (у мелких овощей они маленькие)
    const body = hull ? Bodies.fromVertices(x, y, [hull], opts, false, 0.01, 1) : Bodies.circle(x, y, info(level).radius, opts);
    body.r = info(level).radius; // «радиус» предмета (для размеров, роста, взрывов) — и для круга, и для формы
    body.isFruit = true;
    body.isAlive = true;
    body.level = level;
    body.merging = false;
    body.sq = 0;          // текущее сплющивание
    body.sqV = 0;         // скорость пружины
    body.sqAng = 0;       // направление удара
    body.sq2 = 0;         // второе покачивание (поперёк удара)
    body.sqV2 = 0;
    body.press = 0;       // придавливание весом сверху
    body.bornAt = performance.now(); // для анимации появления
    return body;
  }

  function removeFruit(body) {
    body.isAlive = false;
    Composite.remove(world, body);
  }

  function fruits() {
    return Composite.allBodies(world).filter((b) => b.isFruit);
  }

  // ---------- Эффект слияния: мягкая вспышка и 6–8 частиц ----------
  // Мощный золотой взрыв: сильнее толкает соседей, много золотых искр, золотые кольца и вспышка на весь экран
  function goldenBlast(x, y, r) {
    const now = performance.now();
    blast(x, y, r * 1.8);
    for (let k = 0; k < 3; k++) flashes.push({ x, y, r: r * (1 + k * 0.5), t0: now + k * 90, combo: 6, hue: 45, gold: true });
    const golds = ['#fff3b0', '#ffd54a', '#f2b818', '#ffe066', '#ffffff'];
    for (let i = 0; i < 70; i++) {
      const ang = Math.random() * Math.PI * 2;
      const speed = 160 + Math.random() * 320;
      particles.push({
        x: x + Math.cos(ang) * r * 0.4,
        y: y + Math.sin(ang) * r * 0.4,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 90,
        size: 4 + Math.random() * 6,
        color: golds[Math.floor(Math.random() * golds.length)],
        star: Math.random() < 0.55,
        t0: now + Math.random() * 120,
        life: 900 + Math.random() * 700,
      });
    }
    goldFlashAt = now;
  }

  // Вспышка и частицы слияния. combo — номер слияния в цепочке: чем больше, тем красочнее —
  // больше частиц, они крупнее и быстрее, появляются разноцветные искры-звёздочки и цветные кольца
  function spawnMergeEffect(x, y, level, combo = 1) {
    const now = performance.now();
    const r = info(level).radius;
    const c = Math.min(combo, 8);
    flashes.push({ x, y, r, t0: now, combo: c, hue: Math.random() * 360 });
    const count = 6 + Math.floor(Math.random() * 3) + (c - 1) * 6;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = (70 + Math.random() * 60) * (1 + (c - 1) * 0.25); // пикселей в секунду
      const rainbow = c >= 2 && Math.random() < 0.35 + c * 0.08;
      particles.push({
        x: x + Math.cos(ang) * r * 0.6,
        y: y + Math.sin(ang) * r * 0.6,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 40,
        size: (4 + Math.random() * 3) * (1 + (c - 1) * 0.12),
        color: rainbow ? `hsl(${Math.floor(Math.random() * 360)}, 95%, 62%)` : info(level).color,
        star: rainbow && Math.random() < 0.6, // часть цветных — звёздочки
        t0: now,
        life: 550 + Math.random() * 200 + (c - 1) * 60,
      });
    }
    // Надпись «Комбо ×N!» начиная со второго слияния подряд
    if (combo >= 2) {
      const sp = toScreen(x, y);
      popups.push({
        x: sp.x, y: sp.y - 40, text: `Комбо ×${combo}!`, t0: now,
        color: `hsl(${(combo * 47) % 360}, 95%, 65%)`, size: Math.min(1.9, 1.1 + combo * 0.12), dur: 1100,
      });
    }
  }

  // ---------- Очки, монеты, рекорд ----------
  function addScore(points, x, y, showPopup = true, popupAt = performance.now()) {
    score += points;
    if (showPopup) {
      const sp = toScreen(x, y);
      popups.push({ x: sp.x, y: sp.y, text: '+' + points, t0: popupAt, color: '#fff', points: true });
    }
    if (score > best) {
      best = score;
      saveNum(storageKey, best);
    }
    options.onScore?.(score);
  }

  // Монеты за игру (сдача заказов). Сохраняем отдельно — если вкладку закроют, не пропадут.
  function addGameCoins(amount, bump = true, coinSoundDelay = 0, coinSound = 'coin') {
    gameCoins += amount;
    if (amount > 0) audio.play(coinSound, 0, coinSoundDelay);
    if (bump) coinsBumpAt = performance.now();
    saveNum(pendingKey, gameCoins);
  }
  const COIN_FLIGHT_MS = 500;
  const COIN_COUNT_MS = 900;

  function rewardCoins(amount, now, origin, { hold = 0, duration = COIN_FLIGHT_MS, count = COIN_COUNT_MS, coinSoundDelay = 0, coinSound = 'coin' } = {}) {
    addGameCoins(amount, false, coinSoundDelay, coinSound);
    coinFlights.push({ amount, now, origin, hold, duration, count, arrived: false });
  }

  const ORDER_FRUIT_FLIGHT_MS = 450;
  const ORDER_FRUIT_LANDING_MS = 120;

  function animateOrderDelivery(order, index, reward, arrivals) {
    const landedAt = arrivals.at(-1);
    // Карточка улетает сразу; «спасибо» — при нажатии (пока летит овощ), остаётся на месте и тает само
    const coinAt = landedAt + ORDER_FRUIT_LANDING_MS;
    const saidAt = arrivals[0] - ORDER_FRUIT_FLIGHT_MS;
    thanks.set(index, {
      greet: ORDER_THANKS[Math.floor(Math.random() * ORDER_THANKS.length)],
      bornAt: saidAt, greetFor: saidAt, who: order.who,
    });
    if (unlockCustomerAvatar(order.who)) {
      const flight = { order, index, start: landedAt, stage: 'toCenter' }; // в центр → карточка знакомства → в нашу аватарку
      // Первый спецзаказ: сначала удобрение летит в инструменты и подсказка о нём, знакомство — потом
      if (index === null && FERT_I >= 0 && !seenTip('fertTool')) pendingMeets.push(flight);
      else avatarFlights.push(flight);
    }
    audio.play('sickleHarvest');
    const endsAt = coinAt + COIN_FLIGHT_MS;
    orderDeliveries.set(index, { order, reward, arrivals, coinAt, endsAt });
    rewardOrderCoins(reward, index, coinAt);
    return endsAt;
  }

  function rewardOrderCoins(amount, orderIndex, now) {
    rewardCoins(amount, now, () => {
      const card = orderIndex === null ? L.special : L.cards[orderIndex];
      const { coinX, coinR } = orderRewardMetrics(amount, card, orderIndex === null ? SPECIAL_ORDER.fertilizer : 0);
      return { x: card.x + card.w / 2 + coinX, y: card.y + card.h - ORDER_REWARD_CENTER_INSET, r: coinR };
    }, { coinSound: 'orderCoin', coinSoundDelay: Math.max(0, (now - performance.now()) / 1000) });
  }

  function showCoinReward(amount, x, y, now) {
    if (amount > 0) popups.push({ x, y: y - 25, text: '+' + amount, t0: now, color: '#ffdc43', coin: true, size: 1.35, dur: 1050 });
  }

  function rewardToolCoins(amount, x, y, now) {
    const hold = 570;
    const point = toScreen(x, y);
    showCoinReward(amount, point.x, point.y, now);
    rewardCoins(amount, now, () => ({ ...toScreen(x, y), r: 23 }), { hold, coinSoundDelay: hold / 1000 });
    return now + hold + COIN_FLIGHT_MS;
  }

  function displayedGameCoins(now) {
    let pending = 0;
    for (const flight of coinFlights) {
      const sinceArrival = now - flight.now - flight.hold - flight.duration;
      const t = sinceArrival < 0 ? 0 : flight.count ? Math.min(1, sinceArrival / flight.count) : 1;
      pending += flight.amount - Math.floor(flight.amount * t);
    }
    return gameCoins - pending;
  }

  // Кошелёк: покупки (минус) и зачисление монет за игру (плюс)
  function addWallet(amount, playSound = true) {
    wallet += amount;
    if (playSound && amount !== 0) audio.play('coin');
    saveNum(coinsKey, wallet);
    options.onCoins?.(wallet);
  }
  // Конец партии: монеты за игру переходят в кошелёк
  function bankGameCoins() {
    if (gameCoins > 0) addWallet(gameCoins, false); // эти монеты уже прозвучали при начислении
    gameCoins = 0;
    coinFlights.length = 0;
    fertilizerFlights.length = 0;
    pendingMeets.length = 0;
    avatarFlights.length = 0;
    orderDeliveries.clear();
    thanks.clear();
    saveNum(pendingKey, 0);
  }

  // ---------- Заказы ----------
  // Самый крупный овощ, появившийся на поле в этой игре. Мелкие (те, что выпадают сверху) открыты сразу.
  // Заказы дают только на открытые овощи: пока тыква не появилась в ящике — заказа на тыкву нет.
  const startTopLevel = () => Math.min(RANDOM_LEVEL_COUNT, levels.length) - 1;
  let topLevel = startTopLevel();
  let secondCustomerUnlocked = false;
  const orderLimit = () => Math.min(ORDER_MAX_LEVEL, levels.length - 1); // предел из config.js
  const orderMaxLevel = () => Math.max(ORDER_MIN_LEVEL, Math.min(orderLimit(), topLevel));

  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  function randomCustomer(activeOrders) {
    const busy = activeOrders.map((order) => order.who?.id);
    const unlocked = CUSTOMERS.filter(({ id }) => profile.owned.avatar.includes(id));
    const free = unlocked.filter(({ id }) => !busy.includes(id));
    return pick(free.length ? free : unlocked);
  }

  function emptyOrder(stage = null) {
    return { level: null, stage, waitLeft: 0, cooldownMs: 0, cooling: false, bornAt: -1e9, shakeAt: -1e9 };
  }

  function hasUnlockedTomatoCustomer() {
    const customerId = ORDER_CUSTOMER_IDS[ORDER_SECOND_CUSTOMER_LEVEL - ORDER_MIN_LEVEL];
    return profile.owned.avatar.includes(customerId);
  }

  function nextCustomerStage() {
    const stage = ORDER_CUSTOMER_IDS.findIndex((id) => !profile.owned.avatar.includes(id));
    return stage < 0 ? null : stage;
  }

  function initialOrders() {
    const first = emptyOrder();
    first.who = randomCustomer([]);
    if (first.who) first.opening = ORDER_MIN_LEVEL;
    else first.stage = nextCustomerStage();
    return [first, ...Array.from({ length: ORDER_COUNT - 1 }, () => emptyOrder())];
  }

  const fixedOrderLevel = ({ stage, opening }) => opening ? opening
    : stage !== null && stage < ORDER_CUSTOMER_IDS.length - 1 ? ORDER_MIN_LEVEL + stage : null;

  function revealOrder(order) {
    if (order !== orders[0] && !secondCustomerUnlocked) return;
    const others = orders.filter((o) => o !== order);
    const busy = new Set(others.map((o) => o.level ?? fixedOrderLevel(o)));
    const who = order.stage === null
      ? order.who || randomCustomer(others.filter((o) => o.level !== null || o.opening))
      : CUSTOMERS.find(({ id }) => id === ORDER_CUSTOMER_IDS[order.stage]);
    if (!who) return;

    const wanted = fixedOrderLevel(order);
    let level;
    if (wanted !== null) {
      if (busy.has(wanted) || !fruits().some((body) => body.level === wanted && body.isAlive && !body.merging)) return;
      level = wanted;
    } else {
      const pool = [];
      for (let candidate = ORDER_MIN_LEVEL; candidate <= Math.min(orderLimit(), topLevel); candidate++) {
        if (!busy.has(candidate)) pool.push(candidate);
      }
      level = pick(pool);
    }
    if (level === undefined) return;
    order.level = level;
    order.who = who;
    if (order !== orders[0] || order.bornAt < 0) order.bornAt = Math.max(order.bornAt, performance.now());
    saveOrders();
  }

  // Заказы и их таймеры сохраняются между запусками
  function loadOrders() {
    try {
      const arr = JSON.parse(storage.getItem(ordersKey));
      const ok = Array.isArray(arr) && arr.length === ORDER_COUNT &&
        arr.every((o) => o && (o.level === null || (Number.isInteger(o.level) && o.level >= ORDER_MIN_LEVEL && o.level <= orderLimit())));
      if (ok) {
        // Таймер не длиннее самой долгой перезарядки из текущего config.js
        // (если цены поменяли, старые долгие таймеры не зависнут)
        const maxMs = Math.max(...levels.map((l) => l.cooldown || 0)) * 1000;
        const maxReplaceMs = ORDER_REPLACE_COOLDOWN * 1000 * 64; // предел для удвоенных ожиданий замены
        const occupied = new Set();
        return arr.map((o, i) => {
          const byReplace = !!o.byReplace;
          const cooldownMs = Math.min(Number(o.cooldownMs) || 0, byReplace ? maxReplaceMs : maxMs);
          // Старые сохранения хранили время по часам (readyAt).
          const left = o.waitLeft !== undefined ? Number(o.waitLeft) || 0 : Math.max(0, (Number(o.readyAt) || 0) - Date.now());
          const waitLeft = Math.max(0, Math.min(left, cooldownMs));
          const opening = i === 0 && (o.opening === true || o.opening === ORDER_MIN_LEVEL
            ? ORDER_MIN_LEVEL : o.opening === ORDER_SECOND_CUSTOMER_LEVEL ? ORDER_SECOND_CUSTOMER_LEVEL : null);
          const savedStage = Number.isInteger(o.stage) && o.stage >= 0 && o.stage < ORDER_CUSTOMER_IDS.length;
          const stage = i === 0 && !opening
            ? (savedStage ? o.stage : o.stage === null ? null : nextCustomerStage()) : null;
          const wanted = fixedOrderLevel({ stage, opening });
          const who = CUSTOMERS.find(({ id }) => stage === null
            ? id === o.who?.id && profile.owned.avatar.includes(id)
            : id === ORDER_CUSTOMER_IDS[stage]) || (opening ? randomCustomer([]) : undefined);
          const level = waitLeft > 0 || !who || occupied.has(o.level) || (wanted !== null && o.level !== wanted)
            ? null : o.level;
          if (level !== null) occupied.add(level);
          return { level, stage, opening, waitLeft, cooldownMs, byReplace, who, sped: !!o.sped, cooling: waitLeft > 0, bornAt: -1e9, shakeAt: -1e9 };
        });
      }
    } catch {
      /* испорченные данные — создадим заказы заново */
    }
    return initialOrders();
  }
  function saveOrders() {
    try {
      storage.setItem(ordersKey, JSON.stringify(
        orders.map(({ level, stage, opening, waitLeft, cooldownMs, byReplace, who, sped }) => ({ level, stage, opening, waitLeft: Math.round(waitLeft), cooldownMs, byReplace: !!byReplace, who, sped: !!sped }))
      ));
    } catch {
      /* хранилище недоступно — просто не сохраняем */
    }
  }

  const canSpeedUpOrder = (order) => order.waitLeft > 0; // ускорить можно всегда, пока ждём заказ
  // Награда за заказ: после «Ускорить» — ×2
  const orderReward = (order, level = order.level) => deliveryReward(levels[level].coins) * (order.sped ? ORDER_SPEED_REWARD_MULT : 1);

  // «Ускорить» за рекламу: ожидание нового заказа (после сдачи или замены) заканчивается сразу, награда ×2
  function speedUpOrder(i) {
    const order = orders[i];
    if (orderDeliveries.has(i) || !canSpeedUpOrder(order)) return;
    showAd(() => {
      order.waitLeft = 0; // карточка сама «выпрыгнет» с новым заказом при следующей отрисовке
      order.sped = true;  // награда за этот заказ ×2
      revealOrder(order);
      saveOrders();
      resumeGame();
      audio.play('orderReady');
    }, resumeGame);
  }

  // Сдать заказ: берём самый верхний подходящий предмет из ящика
  function deliver(i) {
    const order = orders[i];
    const now = performance.now();
    if (order.level === null || order.waitLeft > 0) return;
    const candidates = fruits().filter((b) => b.level === order.level && !b.merging);
    if (!candidates.length) {
      order.shakeAt = now; // нет такого предмета — карточка покачивается
      audio.play('soft');
      return;
    }
    const body = candidates.reduce((top, b) => (b.position.y < top.position.y ? b : top));
    removeFruit(body);

    const card = L.cards[i];
    const tx = card.x + L.cardIcon.dx;
    const ty = card.y + L.cardIcon.dy;
    const from = toScreen(body.position.x, body.position.y);
    flyers.push({ level: body.level, x0: from.x, y0: from.y, x1: tx, y1: ty, t0: now, dur: ORDER_FRUIT_FLIGHT_MS, startSize: body.r * 2 * L.k, endSize: L.cardIcon.size * 1.08 });

    // Очки за сдачу — как за этот предмет при слиянии; «+очки» всплывают в ящике
    addScore(levels[order.level].points, body.position.x, body.position.y);

    const reward = orderReward(order);
    showCoinReward(reward, from.x, from.y, now);
    const deliveredAt = animateOrderDelivery(order, i, reward, [now + ORDER_FRUIT_FLIGHT_MS]);

    // Новый заказ появится после перезарядки, зависящей от сданного предмета
    let cd = levels[order.level].cooldown * 1000 * orderCdMul();
    const unlockedSecond = !secondCustomerUnlocked && order.level === ORDER_SECOND_CUSTOMER_LEVEL;
    if (unlockedSecond) secondCustomerUnlocked = true;
    const fresh = emptyOrder(i === 0 ? nextCustomerStage() : null);
    if (i === 0 && !secondCustomerUnlocked && (fresh.stage === null || fixedOrderLevel(fresh) !== ORDER_SECOND_CUSTOMER_LEVEL)) {
      fresh.stage = null;
      fresh.opening = ORDER_SECOND_CUSTOMER_LEVEL;
      fresh.who = randomCustomer([]);
    }
    // Следом придёт новый, ещё не открытый заказчик — ждать вдвое меньше
    if (fresh.stage !== null || fresh.opening) cd *= NEW_CUSTOMER_WAIT_MULT;
    fresh.cooldownMs = cd;
    fresh.waitLeft = cd;
    fresh.cooling = cd > 0; // без перезарядки новый заказ появляется сразу
    fresh.bornAt = deliveredAt;
    orders[i] = fresh;
    if (unlockedSecond) saveSession();
    else saveOrders();
  }

  // ---------- Помощники ----------
  const hasFruits = () => fruits().some((b) => b.isAlive && !b.merging);
  function denyBooster(i) {
    buttonShakeAt[i] = performance.now();
    audio.play('soft');
  }
  function useBooster(i) {
    if (gameOver || paused) return;
    const bd = BOOSTERS[i];
    if (!toolOpen(bd.id)) return; // ещё не появился (в том числе клавиши 1–5)
    // Не куплен — ведём в магазин, во вкладку «Прокачка», где он открывается (партия сохранится)
    if (toolLocked(bd.id)) {
      audio.play('click');
      targeting = false;
      const message = bd.id === 'remove' ? 'Серп можно открыть в магазине' : 'Кирку можно открыть в магазине';
      const area = L.buttons[i];
      popups.push({ x: area.x + area.w / 2, y: area.y, text: message, t0: performance.now(), color: '#fff', size: 0.68, dur: 1500 });
      return;
    }
    if (bd.target) {
      // Повторное нажатие отменяет выбор
      if (targeting === bd.id) {
        cancelTargeting();
        return;
      }
      // Перезарядка ещё идёт или выбрать нечего
      if (!fruits().some((b) => b.isAlive && canTarget(bd.target, b)) || coolLeftOf(bd) > 0) {
        denyBooster(i);
        return;
      }
      // Покупной инструмент: должен быть в запасе (или бесплатный за игру), иначе — предложить рекламу
      if (bd.free !== Infinity && !BOOSTERS_UNLIMITED && freeUses[i] <= 0 && availableBoosterStock(bd.id) <= 0) {
        openBuy(i);
        return;
      }
      targeting = bd.id; // тратится (или уходит на перезарядку), когда игрок выберет предмет
      audio.play('click');
      return;
    }
    if (!hasFruits()) {
      denyBooster(i);
      return;
    }
    // Сначала бесплатные за игру, потом запас из магазина; когда пусто — предлагаем рекламу
    const fromFree = BOOSTERS_UNLIMITED || freeUses[i] > 0;
    const fromInv = !fromFree && (profile.inv[bd.id] || 0) > 0;
    if (fromFree || fromInv) {
      if (runBooster(bd.id)) {
        if (BOOSTERS_UNLIMITED) return;
        if (fromFree) freeUses[i]--;
        else {
          profile.inv[bd.id]--;
          saveProfile();
        }
      } else {
        denyBooster(i);
      }
      return;
    }
    openBuy(i);
  }

  // Само действие помощника; true — сработал
  function runBooster(id) {
    let ok = false;
    if (id === 'shake') ok = startShake();
    if (id === 'stones') ok = clearStones();
    if (ok) {
      if (id !== 'stones') audio.play('booster'); // камни рассыпаются со своим звуком
    }
    return ok;
  }


  function stoneCoinReward(stone, chance) {
    return Math.random() < chance ? PICK_STONE_REWARD.coins[stoneSize(stone.level)] : 0;
  }

  function clearStones() {
    const stones = fruits().filter((b) => b.isAlive && !b.merging && isStone(b.level));
    if (!stones.length) return false;
    const now = performance.now();
    for (const stone of stones) {
      const { x, y } = stone.position;
      const amount = stoneCoinReward(stone, PICK_STONE_REWARD.chance);
      const point = toScreen(x, y);
      removeFruit(stone);
      spawnMergeEffect(x, y, stone.level);
      stoneBreaks.push({ x, y, r: stone.r, level: stone.level, angle: stone.angle, now, rewarded: amount > 0 });
      addScore(info(stone.level).points, x, y, false);
      popups.push({ ...point, text: '+' + info(stone.level).points, t0: now, color: '#fff', points: true });
      if (amount) rewardToolCoins(amount, x, y, now);
    }
    audio.play('pickaxeHit');
    clearOverflow();
    return true;
  }

  function breakStone(stone, now, chance) {
    const { x, y } = stone.position;
    const amount = stoneCoinReward(stone, chance);
    stoneBreaks.push({ x, y, r: stone.r, level: stone.level, angle: stone.angle, now, rewarded: amount > 0 });
    audio.play('pickaxeHit');
    const coinLandsAt = amount ? rewardToolCoins(amount, x, y, now) : now;
    return Math.max(now + STONE_BREAK_MS, coinLandsAt);
  }

  // Что можно выбрать инструментом: collect — то, за что дают монеты; stone — камень; grow — не камень и не последняя стадия
  const canCollect = (b) => !isStone(b.level) && (levels[b.level].coins || 0) > 0;
  function canTarget(kind, b) {
    if (!b.isAlive || b.merging) return false;
    if (kind === 'collect') return canCollect(b);
    if (kind === 'stone') return isStone(b.level);
    if (kind === 'grow') return !isStone(b.level) && b.level < levels.length - 1;
    return false;
  }
  let toolAnimationEndsAt = -Infinity;
  const toolAnimating = (now = performance.now()) => now < toolAnimationEndsAt;
  const toolSelectionPaused = () => targeting === 'remove' || targeting === 'pick';

  function cancelTargeting() {
    if (toolSelectionPaused()) audio.play('click');
    targeting = false;
  }
  const targetKind = () => (BOOSTERS.find((b) => b.id === targeting) || {}).target;
  const coolLeftOf = (bd) => (bd.cooldownStepSec && !BOOSTERS_UNLIMITED ? (coolReadyAt[bd.id] || 0) - simTime : 0);
  // Инструмент сработал: перезарядка (1 мин, 2 мин, 3 мин…) или списание из бесплатных/запаса
  function spendTool(bd) {
    const i = BOOSTERS.indexOf(bd);
    if (bd.cooldownStepSec) {
      coolCount[bd.id] = (coolCount[bd.id] || 0) + 1;
      if (!BOOSTERS_UNLIMITED) coolReadyAt[bd.id] = simTime + coolCount[bd.id] * bd.cooldownStepSec * 1000 * cdMul(bd.id);
    }
    if (bd.free !== Infinity && !BOOSTERS_UNLIMITED) {
      if (freeUses[i] > 0) freeUses[i]--;
      else if (availableBoosterStock(bd.id) > 0) {
        profile.inv[bd.id]--;
        saveProfile();
      }
    }
  }
  // Нажатие по ящику в режиме выбора предмета
  function applyTarget(p) {
    const bd = BOOSTERS.find((b) => b.id === targeting);
    if (!bd) {
      targeting = false;
      return;
    }
    const hit = Query.point(fruits().filter((b) => canTarget(bd.target, b)), p)[0];
    if (!hit) {
      // Нажали мимо ящика — выходим из режима, по пустому месту в ящике — ждём дальше
      if (p.x < innerLeft(p.y) || p.x > innerRight(p.y) || p.y > BOX.bottom) cancelTargeting();
      return;
    }
    const now = performance.now();
    if (bd.target === 'collect') collectFruit(hit, now);
    else if (bd.target === 'stone') {
      removeFruit(hit);
      const { x, y } = hit.position;
      toolAnimationEndsAt = breakStone(hit, now, pickDropChance(Math.max(0, upLevel('pick') - 1)));
      addScore(info(hit.level).points, x, y, true, toolAnimationEndsAt);
    } else if (bd.target === 'grow') growFruit(hit, now);
    spendTool(bd);
    targeting = false;
    return true;
  }
  // Собрать предмет серпом: очки и монеты, как за выполненный заказ на него
  function collectFruit(hit, now) {
    removeFruit(hit);
    spawnMergeEffect(hit.position.x, hit.position.y, hit.level);
    const { x, y } = hit.position;
    const hp = toScreen(x, y);
    audio.play('sickleHarvest');
    toolAnimationEndsAt = rewardToolCoins(sickleReward(hit.level), x, y, now);
    addScore(info(hit.level).points, x, y, true, toolAnimationEndsAt);
    // Предмет «схлопывается» на месте
    flyers.push({ level: hit.level, x0: hp.x, y0: hp.y, x1: hp.x, y1: hp.y, t0: now, dur: 250, arc: 0, k: L.k });
  }
  // Удобрение: предмет становится следующей стадией и плавно подрастает со своего размера
  const GROW_TIME = 0.4;
  function growFruit(old, now) {
    const b = makeFruit(old.level + 1, old.position.x, old.position.y);
    const s0 = old.r / b.r;
    Body.scale(b, s0, s0);
    b.targetR = b.r;
    b.r = old.r;
    b.growRate = (b.targetR - b.r) / GROW_TIME;
    Body.setAngle(b, old.angle);
    Body.setVelocity(b, old.velocity);
    b.sqV = 1.5;
    removeFruit(old);
    Composite.add(world, b);
    spawnMergeEffect(b.position.x, b.position.y, b.level);
    addScore(levels[b.level].points, b.position.x, b.position.y); // как за слияние в этот уровень
    graceUntil = simTime + GROW_TIME * 1000 + 1500;
    audio.play('booster');
  }
  // Плавный рост тела до нового радиуса
  function updateGrowth(dt) {
    for (const b of fruits()) {
      if (!b.targetR || b.r >= b.targetR) continue;
      const nr = Math.min(b.targetR, b.r + b.growRate * dt);
      const sc = nr / b.r;
      Body.scale(b, sc, sc);
      b.r = nr;
      if (nr >= b.targetR) b.targetR = 0;
    }
  }

  // «Отсортировать»: ящик трясётся, все предметы подлетают и приземляются примерно по размеру —
  // крупные вниз, мелкие наверх (сортировка грубая, с долей случайности).
  function startShake() {
    shakeVisualAt = performance.now();
    graceUntil = simTime + SHAKE.sortMs + 2000;
    startSort();
    return true;
  }

  // Новые места: раскладываем предметы рядами от дна вверх. Крупные идут первыми,
  // но к размеру примешан случайный шум (SHAKE.sortNoise) — поэтому сортировка примерная.
  // Одинаковые овощи встают парами вплотную (чуть внахлёст) — приземлившись, они сразу сливаются.
  function sortLayout(list) {
    const byLevel = new Map();
    for (const b of list) {
      if (!byLevel.has(b.level)) byLevel.set(b.level, []);
      byLevel.get(b.level).push(b);
    }
    const units = [];
    for (const [level, group] of byLevel) {
      const step = isStone(level) ? 1 : 2; // камни не сливаются — по одному
      for (let k = 0; k < group.length; k += step) units.push(group.slice(k, k + step));
    }
    const TOUCH = 3; // насколько пара заходит друг в друга, чтобы точно коснуться
    const unitW = (u) => u.reduce((sum, b) => sum + b.r * 2, 0) - (u.length - 1) * TOUCH;
    const unitR = (u) => Math.max(...u.map((b) => b.r));
    const order = units
      .map((u) => ({ u, key: unitR(u) * (isStone(u[0].level) ? 3 : 1) * (1 + (Math.random() * 2 - 1) * SHAKE.sortNoise) }))
      .sort((p, q) => q.key - p.key)
      .map((o) => o.u);
    // Ряды набираем по самой узкой части (у дна) — так они точно поместятся
    const width = innerRight(BOX.bottom) - innerLeft(BOX.bottom);
    const rows = [];
    let row = [];
    let used = 0;
    for (const u of order) {
      const d = unitW(u);
      if (used + d > width && row.length) {
        rows.push(row);
        row = [];
        used = 0;
      }
      row.push(u);
      used += d;
    }
    if (row.length) rows.push(row);

    const targets = new Map();
    let base = BOX.bottom; // нижняя граница текущего ряда
    for (const r of rows) {
      // в ряду — случайный порядок групп и равные промежутки между ними
      for (let i = r.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [r[i], r[j]] = [r[j], r[i]];
      }
      const rowR = Math.max(...r.map(unitR));
      const total = r.reduce((sum, u) => sum + unitW(u), 0);
      const rowY = base - rowR;
      const rowW = innerRight(rowY) - innerLeft(rowY);
      const gap = Math.max(0, (rowW - total) / (r.length + 1));
      let x = innerLeft(rowY) + gap;
      for (const u of r) {
        u.forEach((b, k) => {
          if (k) x -= TOUCH;
          targets.set(b, { x: x + b.r, y: base - b.r });
          x += b.r * 2;
        });
        x += gap;
      }
      base -= rowR * 2 * 0.87; // ряды слегка «вкладываются» друг в друга
    }
    return targets;
  }

  function startSort() {
    endSort();
    const list = fruits().filter((b) => b.isAlive && !b.merging);
    if (!list.length) return;
    const targets = sortLayout(list);
    for (const b of list) {
      // В полёте предметы проходят сквозь друг друга, но не сквозь стенки
      b.collisionFilter.group = -1;
      const t = targets.get(b);
      sorting.push({ body: b, sx: b.position.x, sy: b.position.y, tx: t.x, ty: t.y });
    }
    sortStart = simTime;
  }

  // Каждый шаг ведём предметы по дуге: вверх (подбросили) и вниз на новое место
  function updateSort() {
    if (!sorting.length) return;
    const p = (simTime - sortStart) / SHAKE.sortMs;
    if (p >= 1) {
      endSort();
      return;
    }
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; // плавный старт и финиш
    for (const s of sorting) {
      const b = s.body;
      if (!b.isAlive) continue;
      // Мелкие подлетают выше крупных
      const toss = SHAKE.toss * (0.6 + 0.4 * Math.min(1, 40 / b.r));
      const wantX = s.sx + (s.tx - s.sx) * e;
      const wantY = s.sy + (s.ty - s.sy) * e - toss * Math.sin(Math.PI * p);
      const max = 16;
      Body.setVelocity(b, {
        x: Math.max(-max, Math.min(max, (wantX - b.position.x) * 0.35)),
        y: Math.max(-max, Math.min(max, (wantY - b.position.y) * 0.35)),
      });
      b.sqAng = Math.PI / 2;
    }
  }

  // Приземлились — снова сталкиваемся друг с другом, лёгкое «шлёп»
  function endSort() {
    for (const s of sorting) {
      s.body.collisionFilter.group = 0;
      if (s.body.isAlive) {
        Body.setVelocity(s.body, { x: 0, y: 1 });
        s.body.sqV += 1.2;
      }
    }
    sorting = [];
  }

  // ---------- Бросок ----------
  // Следующий предмет: обычно один из первых уровней, но с ростом очков иногда — камень
  function randomLevel() {
    let chance = 0;
    for (const step of STONE_CHANCES) if (score >= step.score) chance = step.chance;
    // Выше последнего порога — +STONE_CHANCE_MORE.add за каждые every очков
    const last = STONE_CHANCES[STONE_CHANCES.length - 1];
    if (last && score >= last.score + STONE_CHANCE_MORE.every) {
      const extra = Math.floor((score - last.score) / STONE_CHANCE_MORE.every);
      chance = Math.min(STONE_CHANCE_MORE.max, last.chance + extra * STONE_CHANCE_MORE.add);
    }
    if (Math.random() < chance) return STONE_ID;
    return Math.floor(Math.random() * Math.min(RANDOM_LEVEL_COUNT, levels.length));
  }

  // Не даём центру выйти за стенку на высоте y (по умолчанию — верх ящика)
  function clampX(x, r, y = BOX.top) {
    const yy = Math.min(BOX.bottom, Math.max(BOX.top, y));
    return Math.max(innerLeft(yy) + r + 1, Math.min(innerRight(yy) - r - 1, x));
  }

  function drop() {
    if (gameOver || paused || !canDrop) return;
    const x = clampX(holdX, info(current).radius);
    const dropped = makeFruit(current, x, HOLD_Y); // бросок — без звука
    Body.setAngle(dropped, (Math.random() - 0.5) * 0.6);                // чуть наклонён
    Body.setAngularVelocity(dropped, (Math.random() - 0.5) * 0.08);     // и слегка крутится в полёте
    Composite.add(world, dropped);
    canDrop = false;
    dropReadyAt = simTime + DROP_COOLDOWN_MS;
    current = queue.shift();
    queue.push(randomLevel());
  }

  // ---------- Переполнение ----------
  const countdownStartMs = OVERFLOW_TIME_MS - OVERFLOW_COUNTDOWN_MS;
  let countdownSound;

  function stopCountdownSound() {
    countdownSound?.stop();
    countdownSound = undefined;
  }

  function clearOverflow() {
    stopCountdownSound();
    lineContactTimers = new WeakMap();
    overTimer = 0;
  }

  function checkOverflow(dt) {
    // Сохраняем паузу на укладывание овощей после помощников.
    if (simTime < graceUntil) {
      if (overTimer > 0) clearOverflow();
      return;
    }
    const previousOverTimer = overTimer;
    overTimer = 0;
    for (const body of fruits()) {
      // Matter.js расширяет bounds по скорости. Для касания берём вершины самого тела.
      const touchesLine = body.bounds.min.y <= LINE_Y && body.bounds.max.y >= LINE_Y
        && body.vertices.some(({ y }) => y <= LINE_Y)
        && body.vertices.some(({ y }) => y >= LINE_Y);
      if (!touchesLine) {
        lineContactTimers.delete(body);
        continue;
      }
      const contactMs = (lineContactTimers.get(body) || 0) + dt;
      lineContactTimers.set(body, contactMs);
      overTimer = Math.max(overTimer, contactMs);
    }
    if (overTimer >= OVERFLOW_TIME_MS) {
      stopCountdownSound();
      offerRescue();
    } else if (overTimer < countdownStartMs) {
      stopCountdownSound();
    } else if (previousOverTimer < countdownStartMs) {
      countdownSound = audio.play('overflowTimer');
    }
  }

  // Спасение корзинки: чем можно помочь прямо сейчас
  const SHAKE_I = BOOSTERS.findIndex((b) => b.id === 'shake');
  const SICKLE_I = BOOSTERS.findIndex((b) => b.id === 'remove');
  // «Отсортировать» — есть бесплатное за игру или в запасе из магазина
  const canRescueSort = () => SHAKE_I >= 0 && toolOpen('shake') && hasFruits() && toolCount(SHAKE_I) > 0;
  // Серп — куплен, перезаряжен и есть что собрать
  const canRescueCut = () => toolOpen('remove') && sickleReady();
  const sickleReady = () => SICKLE_I >= 0 && !toolLocked('remove') && coolLeftOf(BOOSTERS[SICKLE_I]) <= 0 &&
    fruits().some((b) => canTarget('collect', b));
  // Сначала предлагаем доступные инструменты, затем сортировку за рекламу.
  function offerRescue() {
    // Первое переполнение: тут и появляется «Отсортировать» (подсказка про неё — в drawRescue)
    if (!toolsOpen.has('shake') && SHAKE_I >= 0 && hasFruits() && toolCount(SHAKE_I) > 0) openTool('shake');
    rescueIdx = [];
    if (canRescueSort()) rescueIdx.push(SHAKE_I);
    if (canRescueCut()) rescueIdx.push(SICKLE_I);
    rescue = rescueIdx.length ? 'menu' : 'ad';
    targeting = false;
    audio.play('soft');
    if (rescue === 'ad') showRescueAdChoice();
  }

  function showRescueAdChoice(hint = 'Посмотри рекламу, чтобы отсортировать овощи и продолжить.') {
    paused = true;
    fill(rescueAdEl, { rescueAdHint: hint });
    showScreen(rescueAdEl);
  }

  // Нажали подсвеченного помощника
  function rescueUse(i) {
    if (i === SHAKE_I) markTip('sortIntro');
    markTip('rescue');
    if (i === SHAKE_I) {
      rescue = false;
      useBooster(SHAKE_I);
      rescued();
      graceUntil = Math.max(graceUntil, simTime + SHAKE.sortMs + 2000);
    } else if (i === SICKLE_I) {
      rescue = 'pick'; // время всё ещё стоит, ждём выбора предмета
      targeting = 'remove';
      audio.play('click');
    }
  }
  // Затемнение поверх всего, кроме подсвеченных помощников
  function drawRescue(now) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(20, 14, 8, 0.62)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    drawBoosters(now, rescueIdx);
    // Первое спасение — палец на светящемся помощнике
    if (!seenTip('sortIntro') && rescueIdx.includes(SHAKE_I)) {
      // Сортировка появилась только что — рассказываем про неё
      drawTipPointer(btnHole(SHAKE_I), 'Время остановилось\nСортировка перемешает ящик, чтобы одинаковые соединились\nНажми на неё и спаси урожай\nКупить можно в магазине или получить за рекламу', now, { finger: true });
    } else if (!seenTip('rescue') && rescueIdx.length) {
      drawTipPointer(btnHole(rescueIdx[0]), 'Спаси ящик с помощью инструмента или серпа', now, { finger: true });
    }
  }
  // ---------- Обучение: подсказки в нужный момент ----------
  // Каждая подсказка — один раз (что уже показано, хранится в localStorage). Пока она на экране,
  // игра стоит, всё темнеет, кроме нужного места; палец показывает, куда нажать.
  // tap: 'target' — нажать на подсвеченное (act выполняется), 'any' — нажатие где угодно продолжает,
  //      'pass' — нажатие в подсвеченном месте идёт в игру как обычно (бросок).
  const tipsKey = 'ferma-merge-tips';
  const tipsSeen = (() => {
    try {
      return new Set(JSON.parse(storage.getItem(tipsKey)) || []);
    } catch {
      return new Set();
    }
  })();
  // Нижние инструменты появляются по одному, каждый в свой момент (что уже открыто — в localStorage):
  //   «Отсортировать» — при первом переполнении, «Убрать камни» — с первым камнем, «Удобрение» — с первым спецзаказом.
  //   Серп и кирка (side) есть всегда.
  const toolsKey = 'ferma-merge-tools';
  const toolsOpen = (() => {
    try {
      const saved = JSON.parse(storage.getItem(toolsKey));
      if (saved) return new Set(saved);
    } catch {
      /* нет сохранения */
    }
    // Старое сохранение (игрок уже видел подсказку про все инструменты) — открыто всё
    return new Set(tipsSeen.has('helpers') ? ['shake', 'stones', 'fertilize'] : []);
  })();
  const toolBornAt = {}; // когда инструмент появился (для анимации появления)
  const toolOpen = (id) => toolsOpen.has(id); // серп и кирка тоже появляются впервые с подсказкой
  function openTool(id) {
    if (toolsOpen.has(id)) return;
    toolsOpen.add(id);
    toolBornAt[id] = performance.now();
    try {
      storage.setItem(toolsKey, JSON.stringify([...toolsOpen]));
    } catch {
      /* не сохраняем */
    }
  }
  // Камни и спецзаказ впервые в игре — открыть их инструменты
  function updateToolUnlocks() {
    // «Убрать камни» и «Удобрение» появляются вместе со своей подсказкой (см. showTip); подсказку уже видели — открыть
    if (!toolsOpen.has('stones') && seenTip('stonesTool')) openTool('stones');
    if (!toolsOpen.has('remove') && seenTip('sickle')) openTool('remove');
    if (!toolsOpen.has('pick') && seenTip('stone')) openTool('pick');
    if (!toolsOpen.has('fertilize') && (seenTip('fertTool') || fertilizerFlights.some((f) => performance.now() >= f.start))) openTool('fertilize'); // удобрение полетело в инструменты
    // Подсказку про удобрение показали — теперь знакомство с заказчиком
    if (pendingMeets.length && seenTip('fertTool') && !tip && !targeting && !toolAnimating()) { // и удобрение уже применили
      for (const f of pendingMeets.splice(0)) avatarFlights.push({ ...f, start: performance.now() });
    }
  }
  const FERT_I = BOOSTERS.findIndex((b) => b.id === 'fertilize');
  const STONES_I = BOOSTERS.findIndex((b) => b.id === 'stones');
  const toolCount = (i) => (BOOSTERS_UNLIMITED ? Infinity : freeUses[i] + (profile.inv[BOOSTERS[i].id] || 0));
  let tip = null;           // подсказка на экране
  let tipNext = null;       // подсказка, которая идёт сразу следом
  let tipCooldownUntil = 0; // пауза между подсказками
  let tipClosedAt = 0;      // когда закрыли последнюю подсказку
  const PICK_I = BOOSTERS.findIndex((b) => b.id === 'pick');
  const seenTip = (id) => tipsSeen.has(id);
  function markTip(id) {
    tipsSeen.add(id);
    try {
      storage.setItem(tipsKey, JSON.stringify([...tipsSeen]));
    } catch {
      /* не сохраняем */
    }
  }
  const rectHole = (c, r = 18) => ({ x: c.x, y: c.y, w: c.w, h: c.h, r });
  const btnHole = (i) => {
    const c = L.buttons[i];
    return c.round ? { cx: c.x + c.w / 2, cy: c.y + c.h / 2, rad: c.w / 2 + 4 } : rectHole(c);
  };
  const TIP_TOOLS = { stonesTool: 'stones', fertTool: 'fertilize', sickle: 'remove', stone: 'pick' }; // инструмент появляется вместе с подсказкой о нём
  function showTip(t) {
    if (TIP_TOOLS[t.id]) openTool(TIP_TOOLS[t.id]);
    tip = { ...t, at: performance.now() };
    hideUpgradeTooltip();
    audio.play('soft');
  }
  function closeTip() {
    if (!tip) return;
    markTip(tip.id);
    tip = null;
    tipClosedAt = performance.now();
    if (tipNext) {
      const n = tipNext;
      tipNext = null;
      showTip(n);
      return;
    }
    tipCooldownUntil = performance.now() + 2500;
  }
  // Подсказки (тексты короткие, в одну строку)
  const TIPS = {
    drop: () => ({
      id: 'drop', tap: 'pass', swipe: true, text: 'Прицелься и отпусти\nСоединяй одинаковые овощи,\nчтобы получить овощ крупнее',
      hole: () => {
        const a = toScreen(BOX.left - BOX.wall, HOLD_Y - 70);
        const b = toScreen(BOX.right + BOX.wall, BOX.bottom + BOX.wall);
        return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y, r: 22 };
      },
    }),
    // Камень впервые в руке: предупреждаем заранее
    stoneHand: () => ({
      id: 'stoneHand', tap: 'any', text: 'Это камень\nДва одинаковых камня соединяются',
      hole: () => {
        const p = toScreen(clampX(holdX, info(current).radius), HOLD_Y);
        return { cx: p.x, cy: p.y, rad: info(current).radius * L.k * 1.4 };
      },
    }),
    next: () => ({ id: 'next', tap: 'any', text: 'Здесь видны следующие овощи', hole: () => rectHole(L.next) }),
    order: (i) => ({ id: 'order', tap: 'target', finger: true, text: 'Нажми на карточку заказчика\nи получишь монеты', hole: () => rectHole(L.cards[i]), act: () => deliver(i) }),
    // Спецзаказ: объясняем, как только он появился (про сдачу отдельной подсказки нет)
    specialIntro: () => ({
      id: 'specialIntro', tap: 'any', hole: () => rectHole(L.special),
      text: 'Появился спецзаказ\nНужны сразу два овоща, а время ограничено\nУспеешь - получишь двойную награду и удобрение',
    }),
    line: () => ({
      id: 'line', tap: 'any', text: `Не держи овощи выше линии\nдольше ${Math.round(OVERFLOW_TIME_MS / 1000)} секунд, иначе проиграешь`,
      hole: () => {
        const a = toScreen(BOX.left - BOX.wall, LINE_Y - 16);
        const b = toScreen(BOX.right + BOX.wall, LINE_Y + 16);
        return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y, r: 12 };
      },
    }),
    stone: () => ({ id: 'stone', tap: 'target', finger: true, text: 'Выбери кирку и разбей камень\nУлучшенная кирка иногда находит монеты', hole: () => btnHole(PICK_I), act: () => useBooster(PICK_I) }),
    sickle: () => ({ id: 'sickle', tap: 'target', finger: true, text: 'Нажми на серп, потом на овощ\nТы получишь монеты и освободишь место', hole: () => btnHole(SICKLE_I), act: () => useBooster(SICKLE_I) }),
    // Отдых серпа (сразу после первого раза): заодно — что у инструментов есть такие таймеры
    rest: () => ({
      id: 'rest', tap: 'any', finger: true, hole: () => btnHole(SICKLE_I),
      text: 'С каждым использованием серп отдыхает дольше\nУлучши его в магазине, и отдых станет короче',
    }),
    // «Убрать камни» — после подсказки про кирку
    stonesTool: () => ({
      id: 'stonesTool', tap: 'any', finger: true, hole: () => btnHole(STONES_I),
      text: '«Убрать камни»\nОчищает ящик от всех камней сразу',
    }),
    // Удобрение — после первого спецзаказа (за него и дают удобрение)
    fertTool: (canGrow) => ({
      id: 'fertTool', tap: canGrow ? 'target' : 'any', finger: true, hole: () => btnHole(FERT_I), act: () => useBooster(FERT_I),
      text: canGrow
        ? 'Нажми на удобрение\nЗатем выбери овощ, чтобы он вырос'
        : 'Удобрение сохранено\nПримени его позже, чтобы вырастить овощ',
    }),
    // Ожидание нового покупателя: можно ускорить за рекламу
    speed: (i) => ({
      id: 'speed', tap: 'any', finger: true, hole: () => { const b = L.replace[i]; return { x: b.x - 5, y: b.y - 5, w: b.w + 10, h: b.h + 10, r: b.h / 2 + 5 }; }, // светится только кнопка «Ускорить»
      text: 'Можно позвать заказчика раньше\nУскорь за рекламу, и награда за заказ будет вдвое больше',
    }),
  };
  // Каждый кадр: не пора ли показать подсказку
  const TIP_SCALE = () => (L.land && window.innerHeight > 540 ? 1 : 1.3); // на телефоне текст подсказок крупнее
  const SICKLE_TIP_LEVEL = 5; // помидор
  function checkTips(now, present) {
    if (tip || meetCard || avatarFlights.length || rescue || paused || targeting || gameOver || mode !== 'play' || toolAnimating()) return; // не поверх знакомства с заказчиком
    // Серпом только что воспользовались и пошёл таймер отдыха — объясняем его сразу, без паузы
    if (!seenTip('rest') && SICKLE_I >= 0 && coolLeftOf(BOOSTERS[SICKLE_I]) > 1500) return showTip(TIPS.rest());
    const list = fruits();
    // «Дальше» — сразу после первого броска (без общей паузы между подсказками)
    if (seenTip('drop') && !seenTip('next') && list.length && now - tipClosedAt > 700) return showTip(TIPS.next());
    if (now < tipCooldownUntil) return;
    if (!seenTip('drop') && !list.length) return showTip(TIPS.drop());
    if (!seenTip('stoneHand') && isStone(current) && canDrop) return showTip(TIPS.stoneHand());
    if (!seenTip('order')) {
      const i = orders.findIndex((o, k) => o.level !== null && o.waitLeft <= 0 && !orderDeliveries.has(k) &&
        present.has(o.level) && now - o.bornAt > 400);
      if (i >= 0) return showTip(TIPS.order(i));
    }
    if (!seenTip('specialIntro') && special && now - special.bornAt > 500) return showTip(TIPS.specialIntro());
    // Линия — только когда овощ правда застрял и пошёл отсчёт (падающий тоже касается линии)
    if (!seenTip('line') && overTimer >= countdownStartMs) return showTip(TIPS.line());
    if (!seenTip('stone') && PICK_I >= 0 && coolLeftOf(BOOSTERS[PICK_I]) <= 0 &&
      list.some((b) => b.isAlive && isStone(b.level) && b.speed < 1 && b.bounds.min.y > LINE_Y)) return showTip(TIPS.stone()); // камень улёгся в ящике
    if (!seenTip('speed')) {
      const i = orders.findIndex((o, k) => !orderDeliveries.has(k) && canSpeedUpOrder(o));
      if (i >= 0) return showTip(TIPS.speed(i));
    }
    if (!seenTip('stonesTool') && seenTip('stone') && STONES_I >= 0) return showTip(TIPS.stonesTool());
    // Удобрение долетело до инструментов — сразу про него (если вырастить нечего, просто объясняем)
    if (!seenTip('fertTool') && seenTip('special') && FERT_I >= 0 && toolCount(FERT_I) > 0 && !fertilizerFlights.length && now - fertLandedAt > 600) {
      return showTip(TIPS.fertTool(list.some((b) => canTarget('grow', b))));
    }
    // Серп — когда все заказы сданы и ждём новых (идёт таймер), а в ящике есть помидор или крупнее
    if (!seenTip('sickle') && seenTip('order') && sickleReady() && !special &&
      !orders.some((o, k) => o.level !== null && o.waitLeft <= 0 && !orderDeliveries.has(k)) && orders.some((o) => o.waitLeft > 0) &&
      list.some((b) => b.isAlive && !b.merging && !isStone(b.level) && b.level >= SICKLE_TIP_LEVEL)) return showTip(TIPS.sickle());
  }
  // Нажатие во время подсказки. true — нажатие «съедено» подсказкой
  function tipTap(p) {
    if (!tip) return false;
    if (performance.now() - tip.at < 350) return true; // случайный двойной тап
    if (tip.tap === 'any') {
      closeTip();
      return true;
    }
    if (!inHole(tip.hole(), p)) return true;
    const { tap, act } = tip;
    closeTip();
    if (tap === 'pass') return false; // бросок идёт как обычно
    act?.();
    return true;
  }
  // Палец и надпись рядом с вырезом (above — сверху, если цель в нижней части экрана)
  function drawTipPointer(h, text, now, opt = {}) {
    const hb = holeBox(h);
    const pb = opt.point ? holeBox(opt.point) : hb; // куда показывает палец (по умолчанию — центр выреза)
    const up = hb.cy < H * 0.55; // цель вверху — палец снизу смотрит вверх, надпись под ним
    if (opt.swipe) {
      const hy = toScreen(0, HOLD_Y).y;
      drawFinger(ctx, hb.cx, hy, now, true, 100, (hb.right - hb.left) * 0.22);
      drawTipBubble(ctx, W, H, hb.cx, hb.top - 12, false, text, null, FONT, TIP_SCALE());
      return;
    }
    // Рука обычно снизу, как курсор (палец вверх-влево); сверху — только если снизу не помещается
    const FINGER_ROOM = 135;
    const fingerUp = pb.bottom - 6 + FINGER_ROOM <= H;
    const flip = pb.cx > W * (L.land ? 0.6 : 0.75); // справа (серп, кирка) рука слева, зеркально — не закрывает соседнюю кнопку
    if (opt.finger) drawFinger(ctx, pb.cx, fingerUp ? pb.bottom - 6 : pb.top + 6, now, fingerUp, 100, 0, flip);
    const gap = opt.finger && fingerUp === up ? 118 : 16; // рука с той же стороны, что надпись — место под неё
    drawTipBubble(ctx, W, H, hb.cx, up ? hb.bottom + gap : hb.top - gap, up, text, opt.small, FONT, TIP_SCALE());
  }
  function drawTip(now) {
    const h = tip.hole();
    drawTipDim(ctx, W, H, h, now);
    drawTipPointer(h, tip.text, now, {
      finger: tip.finger, swipe: tip.swipe, point: tip.point?.(), small: tip.tap === 'any' ? 'нажми, чтобы продолжить' : null,
    });
  }
  // Самая дешёвая доступная прокачка (для подсказки «загляни в магазин»)
  function cheapestUpgrade() {
    const p = [
      TOOL_UPGRADES.sickle[profile.up.sickle]?.price,
      TOOL_UPGRADES.pick[profile.up.pick]?.price,
      TOOL_UPGRADES.delivery[profile.up.delivery]?.price,
      BASKET_LEVELS[profile.up.basket + 1]?.price,
    ].filter((n) => n > 0);
    return p.length ? Math.min(...p) : Infinity;
  }

  // Помощник сработал — корзинка спасена, отсчёт заново
  function rescued() {
    rescue = false;
    clearOverflow();
    graceUntil = Math.max(graceUntil, simTime + 1500); // дать предметам улечься
  }

  function endGame() {
    gameOver = true;
    clearSession(); // проигранную партию не продолжить
    targeting = false;
    saveNum(storageKey, best);
    fill(overEl, { score, best, doubleCoins: gameCoins * 2, takeCoins: gameCoins });
    overEl.querySelector('[data-act="double"]').disabled = coinsDoubled || gameCoins <= 0;
    overEl.querySelector('.fm-record').classList.toggle('fm-hidden', !(score > bestAtStart && score > 0));
    showScreen(overEl);
    audio.play('gameover');
    options.onGameOver?.(score);
  }

  // Сброс поля для новой партии (экран не меняет)
  function restart() {
    toolAnimationEndsAt = -Infinity;
    for (const b of fruits()) removeFruit(b);
    topLevel = startTopLevel();
    secondCustomerUnlocked = false;
    clearMerges();
    popups.length = 0;
    specialBurstAt = -Infinity;
    flashes.length = 0;
    stoneBreaks.length = 0;
    particles.length = 0;
    flyers.length = 0;
    coinFlights.length = 0;
    fertilizerFlights.length = 0;
    pendingMeets.length = 0;
    avatarFlights.length = 0;
    orderDeliveries.clear();
    thanks.clear();
    score = 0;
    shownScore = 0;
    lastScoreTick = -Infinity;
    bestAtStart = best;
    current = randomLevel();
    queue = Array.from({ length: NEXT_COUNT }, randomLevel);
    canDrop = true;
    simTime = 0;
    special = null;
    expiredSpecial = null;
    scheduleSpecial(SPECIAL_ORDER.firstSec);
    clearOverflow();
    acc = 0;
    gameOver = false;
    downUi = null;
    freeUses = BOOSTERS.map((b) => b.free);
    coolCount = {};
    coolReadyAt = {};
    replaceCount = 0;
    coinsDoubled = false;
    targeting = false;
    sorting = [];
    graceUntil = 0;
    tip = null;
    tipNext = null;
    meetCard = null;
    rescue = false;
    options.onScore?.(score);
  }

  // ---------- Профиль игрока: запас помощников, купленные фоны, корзинки, аватарки ----------
  function loadProfile() {
    let p = {};
    try {
      p = JSON.parse(storage.getItem(profileKey)) || {};
    } catch {
      p = {};
    }
    const freeIds = (list) => list.filter((it) => !it.price && !it.unlockOnOrder).map((it) => it.id);
    const owned = p.owned || {};
    const prof = {
      inv: { ...Object.fromEntries(BOOSTERS.filter((b) => b.price).map((b) => [b.id, 0])), ...(p.inv || {}) },
      owned: {
        bg: [...new Set([...freeIds(BACKGROUNDS), ...(owned.bg || [])])],
        avatar: [...new Set([...freeIds(AVATARS), ...(owned.avatar || [])])],
        basket: [...new Set([...freeIds(BASKETS), ...(owned.basket || [])])],
      },
      wear: { bg: BACKGROUNDS[0].id, avatar: AVATARS[0].id, basket: BASKETS[0].id, ...(p.wear || {}) },
      up: { basket: 0, sickle: 0, pick: 0, delivery: 0, ...(p.up || {}) },
      v2sickle: true,
      daily: p.daily || null,
      use: { ...(p.use || {}) }, // выбранный в рюкзаке уровень прокачки (серп, кирка, доставка); нет — самый высокий купленный // прокачка: корзинка (0 — маленькая), серп и кирка (0 — нет)
    };
    prof.up.basket = Math.min(prof.up.basket, BASKET_LEVELS.length - 1);
    if (prof.up.size != null) prof.up.size = Math.min(prof.up.size, prof.up.basket);
    // Инструмент «Собрать всё» заменён на «Убрать камни»: купленный запас переносится
    if (prof.inv.harvest) {
      prof.inv.stones = (prof.inv.stones || 0) + prof.inv.harvest;
    }
    delete prof.inv.harvest;
    // Надето только то, что куплено
    // (одежды и фермера больше нет: купленное раньше, но убранное из игры, забываем)
    const CATALOG = { bg: BACKGROUNDS, avatar: AVATARS, basket: BASKETS };
    for (const k of Object.keys(CATALOG)) {
      prof.owned[k] = prof.owned[k].filter((id) => CATALOG[k].some((it) => it.id === id));
      if (!prof.owned[k].includes(prof.wear[k])) prof.wear[k] = prof.owned[k][0];
    }
    // Раньше серп был у всех сразу (уровень 0 = простой серп). Теперь его покупают: уровень 1 = простой.
    if (p.up && !p.v2sickle) {
      prof.up.sickle = (Number(p.up.sickle) || 0) + 1;
      if (prof.use.sickle != null) prof.use.sickle = Number(prof.use.sickle) + 1;
    }
    // Серп и кирка есть у всех с самого начала (1-й уровень), в магазине — только прокачка
    prof.up.sickle = Math.max(1, Number(prof.up.sickle) || 0);
    prof.up.pick = Math.max(1, Number(prof.up.pick) || 0);
    return prof;
  }
  function saveProfile() {
    try {
      storage.setItem(profileKey, JSON.stringify(profile));
    } catch {
      /* не сохраняем */
    }
  }
  const currentBg = () => BACKGROUNDS.find((b) => b.id === profile.wear.bg) || BACKGROUNDS[0];

  // Каталог магазина по видам: фоны, аватарки, корзинки
  const SHOP_KIND = {
    bg: BACKGROUNDS,
    avatar: AVATARS,
    basket: BASKETS,
  };
  let bagTab = 'basket'; // открытая вкладка рюкзака

  function shopBuy(kind, id) {
    if (kind === 'booster') {
      const bd = BOOSTERS.find((b) => b.id === id);
      if (!bd?.price || wallet < bd.price) return audio.play('soft');
      addWallet(-bd.price);
      profile.inv[id] = (profile.inv[id] || 0) + 1;
      openTool(id); // купил в магазине — инструмент сразу на поле
    } else {
      const item = SHOP_KIND[kind].find((it) => it.id === id);
      if (!item || profile.owned[kind].includes(id)) return;
      if (wallet < item.price) return audio.play('soft');
      addWallet(-item.price);
      profile.owned[kind].push(id);
      profile.wear[kind] = id; // купил — сразу выбрано
    }
    saveProfile();
    renderShop();
  }
  // Прокачка «Шире корзинка»: следующий уровень. Если игры нет — применяем сразу.
  // Размер корзинки для игры: выбранный в рюкзаке (S/M/L), но не больше купленного
  const chosenSize = () => Math.min(profile.up.size ?? profile.up.basket, profile.up.basket);
  function buyUpgrade() {
    const lvl = profile.up.basket;
    if (lvl >= BASKET_LEVELS.length - 1) return;
    const price = BASKET_LEVELS[lvl + 1].price;
    if (wallet < price) return audio.play('soft');
    addWallet(-price);
    profile.up.basket = lvl + 1;
    profile.up.size = lvl + 1; // новый размер сразу выбран
    saveProfile();
    if (!hasSession()) applyBoxLevel(chosenSize());
    renderShop();
  }
  // Прокачка серпа или кирки: следующий уровень
  function buyToolUpgrade(track) {
    const list = TOOL_UPGRADES[track];
    const lv = profile.up[track] || 0;
    if (!list || lv >= list.length) return;
    const price = list[lv].price;
    if (wallet < price) return audio.play('soft');
    addWallet(-price);
    profile.up[track] = lv + 1;
    if (profile.use) delete profile.use[track]; // новый уровень сразу в деле
    saveProfile();
    renderShop();
  }
  function unlockCustomerAvatar(customer) {
    if (!customer || profile.owned.avatar.includes(customer.id)) return false;
    profile.owned.avatar.push(customer.id);
    saveProfile();
    return true;
  }

  function wear(kind, id) {
    if (!profile.owned[kind].includes(id)) return;
    profile.wear[kind] = id;
    saveProfile();
  }

  // Миниатюра аватарки: фото профиля или зверёк
  function avatarThumb(av) {
    if (av.portrait) {
      const img = document.createElement('img');
      img.className = 'fm-thumb fm-thumb-portrait';
      if (av.goldFrame) {
        img.classList.add('fm-thumb-gold');
        img.style.animationDelay = `-${(AVATARS.indexOf(av) * 430) % 4000}ms`; // блик у соседних карточек вразнобой
      }
      img.alt = '';
      img.src = portraitImages.get(av.id).src;
      return img;
    }
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    c.className = 'fm-thumb fm-thumb-avatar';
    paintAvatar(c.getContext('2d'), av.id, 48, 48, 44);
    return c;
  }
  function bgThumb(bg) {
    const d = document.createElement('div');
    d.className = 'fm-thumb fm-thumb-bg';
    d.style.background = bg.image
      ? `url(${bg.image}) center / cover no-repeat`
      : `linear-gradient(${bg.sky[0]}, ${bg.sky[1]} 70%, ${bg.grass} 70%)`;
    return d;
  }
  function shopCard(thumb, name, btnHtml, act, kind, id, disabled, info) {
    const card = document.createElement('div');
    card.className = 'fm-card';
    if (info) {
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'fm-upgrade-info';
      trigger.setAttribute('aria-label', `${name}. ${info}`);
      trigger.append(thumb);
      const show = () => showUpgradeTooltip(trigger.getBoundingClientRect(), info);
      card.addEventListener('pointerenter', (event) => { if (event.pointerType !== 'touch') show(); });
      card.addEventListener('pointerleave', hideUpgradeTooltip);
      card.addEventListener('focusin', show);
      card.addEventListener('focusout', (event) => { if (!card.contains(event.relatedTarget)) hideUpgradeTooltip(); });
      trigger.addEventListener('click', show);
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !upgradeTooltip.classList.contains('fm-hidden')) {
          hideUpgradeTooltip();
          event.stopPropagation();
        }
      });
      card.append(trigger);
    } else {
      card.append(thumb);
    }
    const nm = document.createElement('div');
    nm.className = 'fm-card-name';
    nm.textContent = name;
    card.append(nm);
    const isSelection = ['wear', 'size', 'useup'].includes(act);
    if (disabled && isSelection) {
      const state = document.createElement('span');
      state.className = 'fm-btn fm-card-selected';
      state.textContent = 'Выбрано';
      card.append(state);
      return card;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fm-btn fm-small' + (isSelection ? ' fm-alt' : '');
    btn.innerHTML = btnHtml;
    btn.dataset.act = act;
    btn.dataset.kind = kind;
    btn.dataset.arg = id;
    btn.disabled = !!disabled;
    card.append(btn);
    return card;
  }
  const basketSizeEffect = (level) => {
    const extra = Math.round((level.height / BASKET_LEVELS[0].height - 1) * 100);
    return extra > 0 ? `Ширина и высота на ${extra}% больше начальных` : '';
  };
  const priceHtml = (price) => `${price} <span class="fm-coin"></span>`;

  // Купленные предметы остаются в каталоге и доступны для выбора в рюкзаке.
  function renderShop() {
    hideUpgradeTooltip();
    fill(shopEl, { wallet });
    shopEl.querySelectorAll('.fm-tab').forEach((t) => t.classList.toggle('fm-tab-on', t.dataset.arg === shopTab));
    const box = shopEl.querySelector('.fm-shop');
    box.innerHTML = '';
    const grid = () => {
      const g = document.createElement('div');
      g.className = 'fm-grid';
      box.append(g);
      return g;
    };
    const catalog = (kind, thumbFor) => {
      const g = grid();
      if (kind === 'bg') g.classList.add('fm-grid-backgrounds');
      if (kind === 'basket') g.classList.add('fm-grid-baskets'); // по 3 в ряд, крупные картинки
      for (const item of SHOP_KIND[kind]) {
        if (!item.price) continue; // бесплатное (стандартное) не продаётся — оно сразу в рюкзаке
        const owned = profile.owned[kind].includes(item.id);
        const label = owned ? 'Куплено ✓' : priceHtml(item.price);
        const card = shopCard(thumbFor(item), item.name, label, 'shopbuy', kind, item.id, owned || wallet < item.price);
        if (owned && !item.goldFrame) card.classList.add('fm-done');
        g.append(card);
      }
    };
    if (shopTab === 'boosters') {
      const g = grid();
      for (const bd of BOOSTERS.filter((b) => b.price)) {
        const icon = iconThumb(toolIcon(bd.id));
        g.append(shopCard(icon, `${bd.name}\nВ запасе: ${profile.inv[bd.id] || 0}`, priceHtml(bd.price), 'shopbuy', 'booster', bd.id, wallet < bd.price, bd.description));
      }
    } else if (shopTab === 'bg') {
      catalog('bg', bgThumb);
    } else if (shopTab === 'basket') {
      catalog('basket', basketThumb);
    } else if (shopTab === 'upgrade') {
      // Прокачка: у каждой ветки все уровни отдельными карточками. Купленные — серые «Куплено ✓»,
      // следующий — за монеты, дальше — под замком, пока не куплен предыдущий
      const track = (title, items, owned, act, kind, arg) => {
        const sub = document.createElement('div');
        sub.className = 'fm-sub';
        sub.textContent = title;
        box.append(sub);
        const tg = grid();
          items.forEach((it, n) => {
          // Серп и кирка: пока не куплены — в магазине только карточка разблокировки;
          // после покупки она исчезает и остаются только прокачки
          if ((arg === 'sickle' || arg === 'pick') && (owned === 0 ? n > 0 : n === 0)) return;
          let btn;
          let state;
          if (n < owned) {
            btn = 'Куплено ✓';
            state = 'fm-done';
          } else if (n === owned) {
            btn = priceHtml(it.price);
            state = '';
          } else {
            btn = `${menuIcon('lock')} ${it.price}`;
            state = 'fm-locked';
          }
          let thumb = it.thumb();
          if (state === 'fm-locked') {
            const lockedThumb = document.createElement('div');
            lockedThumb.className = 'fm-locked-thumb';
            lockedThumb.append(thumb);
            lockedThumb.insertAdjacentHTML('beforeend', menuIcon('lock'));
            thumb = lockedThumb;
          }
          const card = shopCard(thumb, it.name, btn, act, kind, arg, n !== owned || wallet < it.price, upgradeInfo(arg, it.desc));
          if (state) card.classList.add(state);
          tg.append(card);
        });
      };
      track('Серп', TOOL_UPGRADES.sickle.map((u, n) => ({
        name: n === 0 && !profile.up.sickle ? u.buyName : u.name, price: u.price,
        desc: coinUpgradeEffect('sickle', n),
        thumb: () => iconThumb(toolIcon('remove', n)),
      })), profile.up.sickle, 'upgrade', 'tool', 'sickle');
      track('Кирка', TOOL_UPGRADES.pick.map((u, n) => ({
        name: n === 0 && !profile.up.pick ? u.buyName : u.name, price: u.price, thumb: () => iconThumb(toolIcon('pick', n)),
        desc: pickUpgradeEffect(n),
      })), profile.up.pick, 'upgrade', 'tool', 'pick');
      // Корзинка: уровни 2 и 3 (первый есть сразу)
      track('Корзинка', BASKET_LEVELS.slice(1).map((lv) => ({
        name: `${lv.name} корзинка`, price: lv.price, thumb: () => basketSizeThumb(lv),
        desc: basketSizeEffect(lv),
      })), profile.up.basket, 'upgrade', 'basket', 'basket');
      track('Доставка', TOOL_UPGRADES.delivery.map((u, n) => ({
        name: u.name, price: u.price, thumb: () => iconThumb(iconUrl('upgrade-icons', deliveryIcons[n])),
        desc: coinUpgradeEffect('delivery', n + 1),
      })), profile.up.delivery || 0, 'upgrade', 'tool', 'delivery');
    } else if (shopTab === 'avatar') {
      catalog('avatar', avatarThumb);
    }
  }
  function openShop() {
    // Первый раз с монетами на прокачку — обучение в магазине: купить улучшение и коротко про вкладки
    const tour = !seenTip('shopTour') && wallet >= cheapestUpgrade();
    if (tour) shopTab = 'upgrade';
    renderShop();
    showScreen(shopEl);
    if (tour) startShopTour();
  }

  // ---------- Обучение в магазине ----------
  // Поверх магазина: затемнение с окошком на нужном месте, рука-перчатка и плашка с кнопками.
  // Клики проходят сквозь (можно сразу нажать «Купить»). Шаги: улучшение → вкладки по очереди.
  const tourEl = document.createElement('div');
  tourEl.className = 'fm-tour fm-hidden';
  tourEl.innerHTML = `
    <div class="fm-tour-hl"></div>
    <img class="fm-tour-hand" alt="" src="${new URL('./art/cursors/farm-glove-white.png', import.meta.url).href}">
    <div class="fm-tour-box"><div class="fm-tour-text"></div><div class="fm-tour-btns"></div></div>`;
  root.append(tourEl);
  const SHOP_TOUR = [
    { find: () => shopEl.querySelector('.fm-shop button[data-act="upgrade"]:not(:disabled)')?.closest('.fm-card'),
      text: 'Скорее купи улучшение!', skip: 'Не сейчас', buy: true },
    { tab: 'boosters', text: 'Инструменты: сортировка и уборка камней про запас' },
    { tab: 'basket', text: 'Корзинки: новый вид ящика' },
    { tab: 'bg', text: 'Фоны: другая картинка вокруг фермы' },
    { tab: 'avatar', text: 'Аватарки: твоя картинка рядом с именем', last: true },
  ];
  let tourStep = -1;
  let tourRaf = 0;
  function startShopTour() {
    markTip('shopTour');
    markTip('shop');
    tourStep = -1;
    nextTourStep();
  }
  function endShopTour() {
    tourStep = -1;
    tourEl.classList.add('fm-hidden');
    cancelAnimationFrame(tourRaf);
  }
  function tourTarget() {
    const st = SHOP_TOUR[tourStep];
    if (!st) return null;
    return st.find ? st.find() : shopEl.querySelector(`.fm-tab[data-arg="${st.tab}"]`);
  }
  function nextTourStep() {
    tourStep++;
    // Нечего купить (например, уже купили) — пропускаем шаг с улучшением
    while (SHOP_TOUR[tourStep] && !tourTarget()) tourStep++;
    const st = SHOP_TOUR[tourStep];
    if (!st) return endShopTour();
    tourEl.querySelector('.fm-tour-text').textContent = st.text;
    const btns = tourEl.querySelector('.fm-tour-btns');
    btns.innerHTML = '';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fm-btn fm-small' + (st.skip ? ' fm-alt' : '');
    b.textContent = st.skip || (st.last ? 'Понятно' : 'Дальше');
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.play('click');
      nextTourStep();
    });
    btns.append(b);
    tourTarget()?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    tourEl.classList.remove('fm-hidden');
    cancelAnimationFrame(tourRaf);
    placeTour();
  }
  // Каждый кадр подгоняем окошко под цель (магазин может прокручиваться и перерисовываться)
  function placeTour() {
    if (tourStep < 0) return;
    if (shopEl.classList.contains('fm-hidden')) return endShopTour(); // магазин закрыли
    const t = tourTarget();
    if (!t) return nextTourStep();
    hideUpgradeTooltip(); // описание карточки от наведения мышью мешает плашке
    const rr = root.getBoundingClientRect();
    const r = t.getBoundingClientRect();
    const k = rr.width / root.offsetWidth || 1; // масштаб корня (если он уменьшен через transform)
    const x = (r.left - rr.left) / k;
    const y = (r.top - rr.top) / k;
    const w = r.width / k;
    const h = r.height / k;
    const hl = tourEl.querySelector('.fm-tour-hl');
    Object.assign(hl.style, { left: x - 6 + 'px', top: y - 6 + 'px', width: w + 12 + 'px', height: h + 12 + 'px' });
    const hand = tourEl.querySelector('.fm-tour-hand');
    Object.assign(hand.style, { left: x + w * 0.55 + 'px', top: y + h * 0.6 + 'px' });
    const box = tourEl.querySelector('.fm-tour-box');
    const bw = box.offsetWidth;
    const bh = box.offsetHeight;
    const W2 = root.offsetWidth;
    const H2 = root.offsetHeight;
    const below = y + h + 90 + bh < H2; // есть место под рукой — плашка снизу, иначе сверху
    Object.assign(box.style, {
      left: Math.max(8, Math.min(W2 - bw - 8, x + w / 2 - bw / 2)) + 'px',
      top: (below ? y + h + 90 : Math.max(8, y - bh - 16)) + 'px',
    });
    tourRaf = requestAnimationFrame(placeTour);
  }
  // Купили улучшение на шаге «Скорее купи» — переходим к вкладкам
  shopEl.addEventListener('click', (e) => {
    if (tourStep >= 0 && SHOP_TOUR[tourStep]?.buy && e.target.closest('[data-act="upgrade"]')) {
      const step = tourStep;
      setTimeout(() => { if (tourStep === step) nextTourStep(); }, 60); // шаг мог уже смениться сам
    }
  });

  // Рюкзак: всё, что есть у игрока — корзинки, фоны, аватарки, снаряжение
  function renderChar() {
    hideUpgradeTooltip();
    charEl.querySelectorAll('.fm-tab').forEach((t) => t.classList.toggle('fm-tab-on', t.dataset.arg === bagTab));
    const box = charEl.querySelector('.fm-char');
    box.innerHTML = '';
    const sub = (title) => {
      const h = document.createElement('div');
      h.className = 'fm-sub';
      h.textContent = title;
      box.append(h);
    };
    const grid = () => {
      const g = document.createElement('div');
      g.className = 'fm-grid';
      box.append(g);
      return g;
    };
    // Карточка вещи из рюкзака: «Выбрать» / «Выбрано»
    const ownCard = (kind, it, thumb) => {
      const on = profile.wear[kind] === it.id;
      return shopCard(thumb, it.name, 'Выбрать', 'wear', kind, it.id, on);
    };
    const owned = (kind) => SHOP_KIND[kind].filter((it) => profile.owned[kind].includes(it.id));

    if (bagTab === 'basket') {
      const g = grid();
      g.classList.add('fm-grid-baskets'); // по 3 в ряд, крупные картинки — как в магазине
      for (const bk of owned('basket')) g.append(ownCard('basket', bk, basketThumb(bk)));
    } else if (bagTab === 'tools') {
      // Купленные прокачки: можно выбрать, какой уровень сейчас в деле
      // Размер корзинки — карточками, как остальные прокачки: купленные размеры, картинка корзинки по размеру
      sub('Размер корзинки');
      {
        const g = grid();
        const cur = chosenSize();
        BASKET_LEVELS.forEach((lv, i) => {
          if (i > profile.up.basket) return;
          const on = i === cur;
          g.append(shopCard(basketSizeThumb(lv), `${SIZE_LABELS[i] || i + 1} - ${lv.name}`, 'Выбрать', 'size', 'basket', String(i), on, upgradeInfo('basket', basketSizeEffect(lv))));
        });
      }
      const tracks = [
        ['sickle', 'Серп', [null].concat(TOOL_UPGRADES.sickle.map((u, n) => ({ name: u.name, desc: coinUpgradeEffect('sickle', n), thumb: () => iconThumb(toolIcon('remove', n)) })))],
        ['pick', 'Кирка', [null].concat(TOOL_UPGRADES.pick.map((u, n) => ({ name: u.name, desc: pickUpgradeEffect(n), thumb: () => iconThumb(toolIcon('pick', n)) })))],
        ['delivery', 'Доставка', [{ name: 'Пешком', desc: 'Без ускорения', thumb: () => iconThumb(iconUrl('upgrade-icons', 'delivery-boot'), 'fm-thumb-boot') }]
          .concat(TOOL_UPGRADES.delivery.map((u, n) => ({ name: u.name, desc: coinUpgradeEffect('delivery', n + 1), thumb: () => iconThumb(iconUrl('upgrade-icons', deliveryIcons[n])) })))],
      ];
      let any = false;
      for (const [track, title, levelsList] of tracks) {
        const own = profile.up[track] || 0;
        if (!own) continue; // ничего не куплено — нечего выбирать
        any = true;
        sub(title);
        const g = grid();
        const cur = upLevel(track);
        levelsList.forEach((it, lv) => {
          if (!it || lv > own) return;
          const on = lv === cur;
          g.append(shopCard(it.thumb(), it.name, 'Выбрать', 'useup', track, String(lv), on, upgradeInfo(track, it.desc)));
        });
      }
      if (!any) {
        const e = document.createElement('div');
        e.className = 'fm-best';
        e.textContent = 'Пока выбирать нечего. Серп, кирку и доставку можно купить в магазине во вкладке «Прокачка».';
        box.append(e);
      }
    } else if (bagTab === 'avatar') {
      const g = grid();
      const avatars = owned('avatar').sort((a, b) => Number(b.id === 'photo') - Number(a.id === 'photo'));
      for (const av of avatars) g.append(ownCard('avatar', av, avatarThumb(av)));
    } else {
      const g = grid();
      g.classList.add('fm-grid-backgrounds'); // широкие картинки фонов — как в магазине
      for (const bg of owned('bg')) g.append(ownCard('bg', bg, bgThumb(bg)));
    }
  }
  function openChar() {
    renderChar();
    showScreen(charEl);
  }

  // ---------- Таблица рекордов ----------
  // Локальная: 50 лучших результатов на этом устройстве. Для общей таблицы между игроками
  // нужен сервер или таблица лидеров платформы — её можно подключить через options.onGameEnd.
  function loadTop() {
    try {
      const arr = JSON.parse(storage.getItem(topKey));
      return Array.isArray(arr) ? arr.filter((e) => Number.isFinite(e.score) && Number.isFinite(e.at)) : [];
    } catch {
      return [];
    }
  }
  // Партия закончилась (новая игра, выход в меню) — записываем результат.
  // «Второй шанс» продолжает ту же партию, поэтому записываем не в момент проигрыша, а при выходе.
  function finishGame() {
    topCache = loadTop();
    if (!gameActive) return;
    gameActive = false;
    clearSession();
    options.onGameEnd?.(score);
    if (score <= 0) return;
    lastTopAt = Date.now();
    const top = loadTop();
    top.push({ score, at: lastTopAt, name: player.name || 'Фермер', avatar: profile.wear.avatar });
    top.sort((p, q) => q.score - p.score);
    try {
      storage.setItem(topKey, JSON.stringify(top.slice(0, RECORDS_SIZE)));
    } catch {
      /* не сохраняем */
    }
    topCache = top.slice(0, RECORDS_SIZE);
  }
  function topAvatarArt(entry) {
    if (entry.photo) return { img: entry.photo.naturalWidth ? entry.photo : portraitImages.get(AVATARS[0].id) };
    return avatarArt(entry.avatar ?? profile.wear.avatar);
  }

  function paintTopAvatar(g, entry, x, y, size, goldWidth, glintOffset) {
    const { img, av } = topAvatarArt(entry);
    paintPortrait(g, img, x, y, size, av?.color, av?.icon, undefined, false, av?.goldFrame, goldWidth, glintOffset);
  }

  function topAvatarThumb(entry) {
    const c = document.createElement('canvas');
    c.className = 'fm-top-avatar';
    c.width = 96;
    c.height = 96;
    const g = c.getContext('2d');
    const redraw = () => {
      g.clearRect(0, 0, 96, 96);
      paintTopAvatar(g, entry, 48, 48, 92);
    };
    redraw();
    const img = entry.photo ?? topAvatarArt(entry).img;
    if (img && !img.complete) img.addEventListener('load', redraw, { once: true });
    return c;
  }

  function openTop() {
    topEl.querySelector('[data-act="platform-rating"]').classList.toggle('fm-hidden', !options.showRating || best <= 0);
    const list = topEl.querySelector('.fm-top');
    const global = !!leaderboard && !localRecords;
    topEl.querySelector('[data-records-tabs]').classList.toggle('fm-hidden', !leaderboard);
    topEl.querySelector('[data-act="records-global"]').classList.toggle('fm-tab-on', global);
    topEl.querySelector('[data-act="records-local"]').classList.toggle('fm-tab-on', !global);
    const top = global ? [...leaderboard, ...(leaderboardOwn ? [leaderboardOwn] : [])] : loadTop().slice(0, RECORDS_SIZE);
    list.innerHTML = '';
    if (!top.length) {
      const li = document.createElement('li');
      li.className = 'fm-top-empty';
      li.textContent = 'Пока пусто - сыграйте первую игру!';
      list.appendChild(li);
    }
    top.forEach((e, i) => {
      const li = document.createElement('li');
      if (e.own || (e.at && e.at === lastTopAt)) li.className = 'fm-top-new';
      const place = document.createElement('span');
      place.className = 'fm-top-place';
      place.textContent = String(e.rank ?? i + 1);
      const name = document.createElement('span');
      name.className = 'fm-top-name';
      name.textContent = e.name || 'Фермер'; // textContent — имя игрока не превратится в HTML
      const sc = document.createElement('b');
      sc.className = 'fm-top-score';
      sc.textContent = String(e.score);
      li.append(place, topAvatarThumb(e), name, sc);
      list.appendChild(li);
    });
    showScreen(topEl);
  }

  // ---------- Незаконченная партия: «Продолжить» ----------
  // Сохраняем всё, что нужно, чтобы вернуться в ту же игру: предметы в ящике, очки, очередь,
  // инструменты, таймеры. Монеты за игру хранятся отдельно (pendingKey), заказы — в ordersKey.
  function loadSession() {
    try {
      const d = JSON.parse(storage.getItem(sessionKey));
      return d && Array.isArray(d.fruits) ? d : null;
    } catch {
      return null;
    }
  }
  function saveSession() {
    if (!gameActive || gameOver) return;
    const data = {
      score, bestAtStart, current, queue, freeUses, replaceCount, boxLevel, topLevel, coolCount, secondCustomerUnlocked,
      coolLeft: Object.fromEntries(Object.entries(coolReadyAt).map(([k, v]) => [k, Math.max(0, v - simTime)])),
      coinsDoubled,
      special: special && { levels: special.levels, customerId: special.who.id, reward: special.reward, left: Math.max(0, special.endsAt - simTime) },
      specialIn: Math.max(0, nextSpecialAt - simTime),
      specialWait: specialWaitMs,
      fruits: fruits().filter((b) => b.isAlive).map((b) => ({
        l: b.level, x: Math.round(b.position.x * 10) / 10, y: Math.round(b.position.y * 10) / 10, a: Math.round(b.angle * 100) / 100,
      })),
    };
    try {
      storage.setItem(sessionKey, JSON.stringify(data));
    } catch {
      /* не сохраняем */
    }
    saveNum(pendingKey, gameCoins);
    saveOrders();
    lastSaveAt = performance.now();
  }
  function clearSession() {
    try {
      storage.removeItem(sessionKey);
    } catch {
      /* ничего */
    }
  }
  const validLevel = (l) => (typeof l === 'number' && !!levels[l]) || (typeof l === 'string' && /^s\d+$/.test(l) && stoneSize(l) <= STONE_MAX);
  function restoreSession(d) {
    try {
      restart();
      const savedBoxLevel = Number(d.boxLevel) || 0;
      applyBoxLevel(savedBoxLevel);
      // Партия могла быть сохранена, пока игровое дно было поднято.
      const floorShift = Number.isFinite(d.floorY) ? BOX.bottom - d.floorY : 0;
      score = Number(d.score) || 0;
      shownScore = score;
      bestAtStart = Number(d.bestAtStart) || 0;
      if (validLevel(d.current)) current = d.current;
      if (Array.isArray(d.queue) && d.queue.every(validLevel)) queue = d.queue.slice(0, NEXT_COUNT);
      if (Array.isArray(d.freeUses) && d.freeUses.length === BOOSTERS.length) freeUses = d.freeUses.map((n) => (n === null ? Infinity : Number(n) || 0));
      coolCount = { ...(d.coolCount || {}) };
      coolReadyAt = { ...(d.coolLeft || {}) };
      if (d.removeCount) coolCount.remove = Number(d.removeCount) || 0; // старое сохранение
      if (d.removeLeft) coolReadyAt.remove = Number(d.removeLeft) || 0;
      topLevel = Math.max(topLevel, Number(d.topLevel) || 0);
      const secondOrder = orders[1];
      secondCustomerUnlocked = d.secondCustomerUnlocked ?? (secondOrder.level !== null || secondOrder.waitLeft > 0);
      replaceCount = Number(d.replaceCount) || 0;
      coinsDoubled = !!d.coinsDoubled;
      if (d.special && Array.isArray(d.special.levels) && d.special.levels.every((l) => levels[l])) {
        const who = SPECIAL_CUSTOMERS.find((customer) => customer.id === d.special.customerId) || pick(SPECIAL_CUSTOMERS);
        special = { levels: d.special.levels, who, reward: Number(d.special.reward) || 0, endsAt: simTime + (Number(d.special.left) || 0), bornAt: -1e9, shakeAt: -1e9 };
      }
      if (d.specialIn != null) nextSpecialAt = simTime + Number(d.specialIn);
      if (d.specialWait) specialWaitMs = Number(d.specialWait) || specialWaitMs;
      for (const f of d.fruits) {
        if (!validLevel(f.l)) continue;
        const b = makeFruit(f.l, Number(f.x), Number(f.y) + floorShift);
        Body.setAngle(b, Number(f.a) || 0);
        if (savedBoxLevel > boxLevel) {
          const { x, y } = b.position;
          Body.setPosition(b, { x: clampX(x, b.r, y), y });
        }
        Composite.add(world, b);
      }
      gameActive = true;
      graceUntil = 2000; // дать предметам улечься, прежде чем считать переполнение
      return true;
    } catch {
      return false;
    }
  }
  // Партия начата и не закончена — в меню показываем «Продолжить»
  const hasSession = () => gameActive && !gameOver;

  // ---------- Экраны: старт, игра, пауза ----------
  // Показать главное меню, не трогая игру (из магазина, рюкзака, рекордов, из паузы)
  function dailyStatus() {
    const date = new Date();
    const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
    const last = profile.daily;
    const available = !last || day > last.day;
    const index = !last || day > last.day + 1 ? 0
      : available ? (last.index + 1) % DAILY_REWARDS.length : last.index;
    return { day, index, available, reward: DAILY_REWARDS[index] };
  }

  function openDailyRewards() {
    if (hasSession()) return;
    const { index, available } = dailyStatus();
    const list = dailyEl.querySelector('.fm-daily-days');
    list.replaceChildren(...DAILY_REWARDS.map(({ coins, tools = {} }, day) => {
      const item = document.createElement('li');
      const claimed = day < index || (day === index && !available);
      if (claimed) item.classList.add('fm-daily-claimed');
      if (day === index && available) item.setAttribute('aria-current', 'step');
      item.innerHTML = `<span>День ${day + 1}</span><b>${priceHtml(coins)}</b>
        <div class="fm-daily-tools"></div>
        <span class="fm-daily-status">${claimed ? '✓ Получено' : day === index ? 'Сегодня' : 'Впереди'}</span>`;
      const prizes = item.querySelector('.fm-daily-tools');
      for (const [id, quantity] of Object.entries(tools)) {
        const tool = BOOSTERS.find((booster) => booster.id === id);
        const prize = document.createElement('span');
        const icon = document.createElement('img');
        icon.src = toolIcon(id);
        icon.alt = tool.name;
        prize.title = tool.name;
        prize.append(icon, `×${quantity}`);
        prizes.append(prize);
      }
      return item;
    }));
    const claim = dailyEl.querySelector('[data-act="claim-daily"]');
    claim.disabled = !available;
    claim.textContent = available ? 'Забрать награду' : 'Награда получена';
    showScreen(dailyEl);
  }

  function claimDailyReward() {
    if (hasSession()) return;
    const { day, index, available, reward } = dailyStatus();
    if (!available) return;
    profile.daily = { day, index };
    for (const [id, quantity] of Object.entries(reward.tools || {})) {
      profile.inv[id] = (profile.inv[id] || 0) + quantity;
    }
    saveProfile();
    addWallet(reward.coins);
    openDailyRewards();
  }

  // Искры вокруг кнопки «Награды за вход» — те же, что у спецзаказа (woodFrameSparkles), на своём холсте
  let dailySparkRaf = 0;
  function startDailySparkles(btn) {
    let cv = btn.querySelector('.fm-daily-spark');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.className = 'fm-daily-spark';
      btn.append(cv);
    }
    cancelAnimationFrame(dailySparkRaf);
    const tick = (now) => {
      // Кнопка спрятана или награду забрали — искры больше не нужны
      if (!btn.classList.contains('fm-daily-ready') || menuEl.classList.contains('fm-hidden')) return;
      const u = parseFloat(getComputedStyle(root).getPropertyValue('--u')) || 1;
      const d = window.devicePixelRatio || 1;
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
        cv.width = Math.round(w * d);
        cv.height = Math.round(h * d);
      }
      const g = cv.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(d * u, 0, 0, d * u, 0, 0);
      const pad = 24; // поля холста вокруг кнопки (как в styles.js)
      woodFrameSparkles(g, pad, pad, w / u - 2 * pad, h / u - 2 * pad, now);
      dailySparkRaf = requestAnimationFrame(tick);
    };
    dailySparkRaf = requestAnimationFrame(tick);
  }

  function showMenu() {
    mode = 'menu';
    paused = true;
    targeting = false;
    fill(menuEl, { best, wallet });
    // Хватает монет на прокачку — кнопка «Магазин» пульсирует с подсказкой (один раз)
    const shopBtn = menuEl.querySelector('[data-act="shop"]');
    shopBtn.dataset.tip = 'Есть монеты на прокачку!';
    shopBtn.classList.toggle('fm-tip-pulse', !seenTip('shop') && !hasSession() && wallet >= cheapestUpgrade());
    // Есть незаконченная партия: «Продолжить» главная, «Новая игра» — второстепенная
    const cont = hasSession();
    menuEl.querySelector('.fm-btn[data-act="continue"]').classList.toggle('fm-hidden', !cont);
    menuEl.querySelector('.fm-close').classList.toggle('fm-hidden', !cont); // крестик — вернуться в партию
    const play = menuEl.querySelector('[data-act="play"]');
    play.textContent = cont ? 'Начать заново' : 'Начать игру';
    menuEl.querySelector('.fm-menu-grid').classList.toggle('fm-hidden', cont);
    menuEl.querySelector('[data-act="exit-run"]').classList.toggle('fm-hidden', !cont);
    const dailyBtn = menuEl.querySelector('[data-act="daily"]');
    dailyBtn.classList.toggle('fm-hidden', cont);
    // Награду за вход можно забрать — кнопка зелёная, светится и искрит (каждый день, пока не заберут)
    const dailyReady = !cont && dailyStatus().available;
    dailyBtn.classList.toggle('fm-daily-ready', dailyReady); // зелёная, с мягким свечением
    dailyBtn.classList.toggle('fm-alt', !dailyReady);        // забрали — снова обычная коричневая
    if (dailyReady) startDailySparkles(dailyBtn);
    play.classList.toggle('fm-alt', cont);
    updateToggles();
    showScreen(menuEl);
  }
  // Закончить партию (если была) и открыть меню
  function openMenu() {
    finishGame();
    bankGameCoins();
    restart();
    applyBoxLevel(chosenSize());
    showMenu();
  }
  // Выйти в меню посреди партии — партия сохраняется
  function suspendToMenu() {
    saveSession();
    showMenu();
  }
  // Вернуться в отложенную партию
  function continueGame() {
    audio.unlock();
    mode = 'play';
    paused = false;
    lastInputAt = performance.now();
    // Ушли в меню посреди спасения — при возвращении время уже вышло: окно появится снова
    if (rescue) rescue = 'menu';
    lastTs = null;
    showScreen(null);
  }
  function startGame() {
    audio.unlock(); // звук разрешён только после нажатия игрока
    finishGame();
    bankGameCoins();
    restart();
    applyBoxLevel(chosenSize()); // ширина корзинки — выбранная в рюкзаке (по прокачке)
    // Новая партия — новые заказы и покупатели, без ожидания
    orders = initialOrders();
    saveOrders();
    mode = 'play';
    gameActive = true;
    paused = false;
    lastInputAt = performance.now();
    lastTs = null;
    showScreen(null);
  }
  // Кнопка ☰, Esc, свернули вкладку — сразу главное меню, партия сохраняется («Продолжить» вернёт в неё)
  function openPause() {
    if (mode !== 'play' || gameOver || paused) return;
    suspendToMenu();
  }
  function resumeGame() {
    paused = false;
    lastInputAt = performance.now();
    lastTs = null;
    showScreen(null);
  }

  // ---------- Реклама ----------
  let adPending = false;
  let dismissAdError = null;
  async function showAd(onReward, onSkip) {
    if (adPending || dismissAdError) return;
    adPending = true;
    audio.hold('ad', true);
    paused = true;
    showScreen(null);
    let rewarded;
    try {
      rewarded = await options.showRewardedAd();
    } catch {
      if (destroyed) return;
      dismissAdError = () => onSkip?.();
      showScreen(adEl);
      return;
    } finally {
      adPending = false;
      if (!destroyed) audio.hold('ad', false);
    }
    if (destroyed) return;
    if (rewarded === true) onReward();
    else onSkip?.();
  }

  // ---------- Покупка помощника ----------
  function openBuy(i) {
    const bd = BOOSTERS[i];
    buyEl.querySelector('.fm-best').textContent = bd.id === 'fertilize'
      ? 'Удобрение можно получить за спецзаказ, вход в игру или рекламу.'
      : 'Закончились. Запас пополняется в магазине.';
    buyIndex = i;
    paused = true;
    const title = buyEl.querySelector('[data-f="buyTitle"]');
    const icon = iconThumb(toolIcon(bd.id));
    icon.className = 'fm-ico';
    title.replaceChildren(icon, ` ${bd.name}`);
    showScreen(buyEl);
  }
  function closeBuyAndRun(paidCoins) {
    const i = buyIndex;
    buyIndex = -1;
    resumeGame();
    // Инструмент с выбором предмета: даём одно использование и сразу включаем выбор
    if (BOOSTERS[i].id === 'fertilize') {
      profile.inv.fertilize = (profile.inv.fertilize || 0) + 1;
      saveProfile();
      targeting = 'fertilize';
      return;
    }
    if (BOOSTERS[i].target) {
      freeUses[i]++;
      targeting = BOOSTERS[i].id;
      return;
    }
    if (!runBooster(BOOSTERS[i].id)) {
      if (paidCoins) addWallet(paidCoins); // не сработал — возвращаем монеты
      denyBooster(i);
    }
  }

  // ---------- ×2 монеты после проигрыша (за рекламу) ----------
  // ×2 монеты на экране проигрыша: после рекламы монеты удваиваются и сразу начинается новая игра
  function doubleCoins() {
    coinsDoubled = true;
    addGameCoins(gameCoins);
    leaveGame(openMenu); // после проигрыша — в меню, как и «Забрать»
  }

  // ---------- Конец партии: монеты за игру зачисляются в кошелёк сами ----------
  // next — что дальше: startGame («Новая игра», «Ещё раз») или openMenu («В меню»).
  // Отдельного экрана «Забрать» нет: startGame/openMenu сами переводят монеты за игру в кошелёк.
  function leaveGame(next) {
    targeting = false;
    next();
  }

  // ---------- Кнопки экранов ----------
  function updateToggles() {
    for (const [action, on] of [['sound', audio.isSoundOn()], ['music', audio.isMusicOn()]]) {
      root.querySelectorAll(`[data-act="${action}"]`).forEach((button) => {
        button.setAttribute('aria-pressed', String(on));
      });
    }
  }
  function confirmEndOfRun(next) {
    endRunAction = next;
    fill(confirmEl, { doubleCoins: gameCoins * 2, takeCoins: gameCoins });
    confirmEl.querySelector('[data-act="confirm-double"]').disabled = gameCoins <= 0 || coinsDoubled;
    showScreen(confirmEl);
  }

  function settleConfirmedRun() {
    const next = endRunAction;
    endRunAction = null;
    if (next) leaveGame(next);
  }

  function onUiClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    audio.unlock();
    audio.play('click');
    if (adPending || dismissAdError) {
      if (act === 'ad-back' && dismissAdError) {
        const back = dismissAdError;
        dismissAdError = null;
        back();
      }
      return;
    }
    switch (act) {
      // Есть отложенная партия — сначала она завершается (экран монет), потом новая
      case 'play':
        if (!hasSession()) startGame();
        else confirmEndOfRun(startGame);
        break;
      case 'exit-run': confirmEndOfRun(openMenu); break;
      case 'confirm-double':
        if (!endRunAction || gameCoins <= 0 || coinsDoubled) break;
        showAd(() => {
          coinsDoubled = true;
          addGameCoins(gameCoins);
          settleConfirmedRun();
        }, () => showScreen(confirmEl));
        break;
      case 'confirm-run': settleConfirmedRun(); break;
      case 'cancel-run':
        endRunAction = null;
        showMenu();
        break;
      case 'daily': openDailyRewards(); break;
      case 'claim-daily': claimDailyReward(); break;
      case 'pickAvatar':
        wear('avatar', btn.dataset.arg);
        markTip('avatarPick');
        showMenu();
        break;
      case 'rescueAd':
        showAd(() => {
          runBooster('shake');
          rescued();
          resumeGame();
        }, () => showRescueAdChoice('Реклама не завершилась. Можно попробовать снова.'));
        break;
      case 'rescueLose':
        rescue = false;
        endGame();
        break;
      case 'continue': continueGame(); break;
      case 'pause':
        if (quickControls.classList.contains('fm-menu-open')) continueGame();
        else openPause();
        break;
      case 'menu': leaveGame(openMenu); break;
      case 'double': showAd(doubleCoins, () => showScreen(overEl)); break;
      case 'platform-rating': options.showRating?.(best); break;
      case 'top': if (!hasSession()) openTop(); break;
      case 'records-global': localRecords = false; openTop(); break;
      case 'records-local': localRecords = true; openTop(); break;
      case 'back': showMenu(); break;
      case 'shop': if (!hasSession()) { markTip('shop'); openShop(); } break;
      case 'char': if (!hasSession()) openChar(); break;
      case 'tab': shopTab = btn.dataset.arg; renderShop(); break;
      case 'btab': bagTab = btn.dataset.arg; renderChar(); break;
      case 'shopbuy': shopBuy(btn.dataset.kind, btn.dataset.arg); break;
      case 'upgrade': if (btn.dataset.kind === 'tool') buyToolUpgrade(btn.dataset.arg); else buyUpgrade(); break;
      case 'wear':
        wear(btn.dataset.kind, btn.dataset.arg);
        if (!shopEl.classList.contains('fm-hidden')) renderShop();
        else renderChar();
        break;
      case 'useup':
        profile.use = { ...(profile.use || {}), [btn.dataset.kind]: Number(btn.dataset.arg) };
        saveProfile();
        renderChar();
        break;
      case 'size':
        profile.up.size = Number(btn.dataset.arg);
        saveProfile();
        if (!hasSession()) applyBoxLevel(chosenSize()); // партии нет — сразу видно в игре
        renderChar();
        break;
      case 'sound': audio.setSound(!audio.isSoundOn()); updateToggles(); break;
      case 'music': audio.setMusic(!audio.isMusicOn()); updateToggles(); break;
      case 'buyAd': showAd(() => closeBuyAndRun(0), () => showScreen(buyEl)); break;
      case 'cancel': buyIndex = -1; resumeGame(); break;
      default: break;
    }
  }
  root.addEventListener('click', onUiClick);

  // Свернули вкладку — тишина и пауза; вернулись — звук снова (игра ждёт «Продолжить»)
  function onVisibility() {
    if (document.hidden) {
      resetInput();
      audio.hold('hidden', true);
      openPause();
      saveSession();
      storage.flush();
    } else {
      audio.hold('hidden', false);
    }
  }
  document.addEventListener('visibilitychange', onVisibility);
  // Закрывают вкладку/браузер — сохраняем партию, чтобы потом продолжить
  const onPageHide = () => { saveSession(); storage.flush(); };
  window.addEventListener('pagehide', onPageHide);
  let lastSaveAt = 0;
  let lastInputAt = performance.now();

  // ---------- Клавиатура (на компьютере) ----------
  // ← → или A D — двигать предмет, Пробел / ↓ / Enter — бросить, 1–4 — помощники, Esc / P — пауза
  const keysDown = new Set();
  const playing = () => mode === 'play' && !paused && !gameOver && !rescue && !tip && !meetCard && !toolAnimating();
  function onKeyDown(e) {
    if (platformPaused || adPending || dismissAdError) return;
    const k = e.code;
    if (k === 'Escape' || k === 'KeyP') {
      if (!confirmEl.classList.contains('fm-hidden')) {
        endRunAction = null;
        showMenu();
      } else if (rescue === 'pick') {
        cancelTargeting();
        offerRescue();
      } else if (targeting) cancelTargeting();
      else if (mode === 'menu' && !menuEl.classList.contains('fm-hidden') && hasSession()) continueGame();
      else openPause();
      e.preventDefault();
      return;
    }
    if (!playing()) return;
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(k)) {
      lastInputAt = performance.now();
      keysDown.add(k);
      e.preventDefault();
    } else if (['Space', 'ArrowDown', 'Enter'].includes(k)) {
      lastInputAt = performance.now();
      if (!e.repeat && !targeting) drop();
      e.preventDefault();
    } else if (/^Digit[1-9]$/.test(k)) {
      const i = Number(k.slice(5)) - 1;
      if (i < BOOSTERS.length) {
        lastInputAt = performance.now();
        useBooster(i);
      }
      e.preventDefault();
    }
  }
  function onKeyUp(e) {
    keysDown.delete(e.code);
  }
  // Пока клавиша зажата — рука плавно едет (≈ ширина ящика за секунду)
  function moveByKeys(dt) {
    if (!keysDown.size || !playing()) return;
    let dir = 0;
    if (keysDown.has('ArrowLeft') || keysDown.has('KeyA')) dir -= 1;
    if (keysDown.has('ArrowRight') || keysDown.has('KeyD')) dir += 1;
    holdX = Math.max(BOX.left, Math.min(BOX.right, holdX + dir * 420 * (dt / 1000)));
  }
  // Если клавишу отпустили в другом окне, браузер может пропустить keyup.
  function resetInput() {
    keysDown.clear();
    onPointerCancel();
  }
  window.addEventListener('blur', resetInput);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // ---------- Ввод (мышь и палец) ----------
  function toLogical(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  }
  function rectAt(rects, p, bottomPadding = 0) {
    return rects.findIndex((c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h + bottomPadding);
  }
  // Карточка заказа (без её кнопки «Заменить»)
  // Карточка заказа нажимается целиком, кроме видимой кнопки «Ускорить».
  function cardAt(p) {
    const i = rectAt(L.cards, p, ORDER_REWARD_OVERHANG);
    if (i < 0 || (orders[i].level === null && orders[i].waitLeft <= 0)) return -1;
    return canSpeedUpOrder(orders[i]) && rectAt([L.replace[i]], p) === 0 ? -1 : i;
  }
  // Что под пальцем: { kind: 'card' | 'speed' | 'special' | 'booster', i } или null
  // Кнопка «Ускорить» доступна только при достаточном времени ожидания.
  function speedAt(p) {
    const i = rectAt(L.replace, p);
    return i >= 0 && !orderDeliveries.has(i) && canSpeedUpOrder(orders[i]) ? i : -1;
  }
  function uiAt(p) {
    let i = speedAt(p);
    if (i >= 0) return { kind: 'speed', i };
    i = cardAt(p);
    if (i >= 0) return { kind: 'card', i };
    if (special && L.special && rectAt([L.special], p, ORDER_REWARD_OVERHANG) === 0) return { kind: 'special', i: 0 };
    i = rectAt(L.buttons, p);
    if (i >= 0 && toolOpen(BOOSTERS[i].id)) return { kind: 'booster', i };
    return null;
  }
  let downUi = null; // элемент интерфейса, на котором началось касание
  let downInBox = false; // касание началось над корзинкой — только тогда бросаем предмет
  // Точка над корзинкой или в ней (в координатах экрана): от руки с предметом до дна, по ширине — со стенками
  function overBox(sp) {
    const p = toWorld(sp);
    return p.x >= BOX.left - BOX.wall && p.x <= BOX.right + BOX.wall && p.y >= HOLD_Y - 70 && p.y <= BOX.bottom + BOX.wall;
  }
  // Рука следует за указателем только над ящиком — чтобы тянуться к заказам не мешало
  // Рука следует за указателем только над ящиком (в координатах мира)
  function moveHand(sp) {
    const p = toWorld(sp);
    const leftLimit = L.land ? BOX.left - 60 : -Infinity; // на широком экране слева — панель
    if (p.x <= BOX.right + BOX.wall && p.x >= leftLimit) holdX = p.x;
  }
  function onPointerDown(e) {
    if (paused || mode !== 'play' || toolAnimating()) return;
    lastInputAt = performance.now();
    const p = toLogical(e);
    downUi = uiAt(p);
    downInBox = !downUi && overBox(p);
    if (!downUi && !targeting && downInBox) moveHand(p);
    try { canvas.setPointerCapture(e.pointerId); } catch { /* не критично */ }
  }
  function onPointerMove(e) {
    if (playing()) lastInputAt = performance.now();
    const p = toLogical(e);
    const hit = uiAt(p);
    if (playing() && e.pointerType !== 'touch' && !e.buttons && hit?.kind === 'booster' && !toolLocked(BOOSTERS[hit.i].id)) {
      const button = L.buttons[hit.i];
      const canvasRect = canvas.getBoundingClientRect();
      const scaleX = canvasRect.width / W;
      const scaleY = canvasRect.height / H;
      showUpgradeTooltip({
        left: canvasRect.left + button.x * scaleX,
        top: canvasRect.top + button.y * scaleY,
        bottom: canvasRect.top + (button.y + button.h) * scaleY,
        width: button.w * scaleX,
      }, BOOSTERS[hit.i].description);
    } else if (playing()) {
      hideUpgradeTooltip();
    }
    if (!downUi && !targeting && !toolAnimating()) moveHand(p);
  }
  function onPointerUp(e) {
    if (paused || mode !== 'play' || toolAnimating()) {
      downInBox = false;
      downUi = null;
      return;
    }
    lastInputAt = performance.now();
    const p = toLogical(e);
    // Карточка знакомства с заказчиком: нажатие где угодно — аватарка летит к нам
    if (meetCard) {
      downUi = null;
      downInBox = false;
      if (performance.now() - meetCard.cardAt > 400) leaveMeetCard();
      return;
    }
    // Подсказка на экране: нажатие обрабатывает она
    if (tip && tipTap(p)) {
      downUi = null;
      downInBox = false;
      return;
    }
    // Время вышло: нажимать можно только подсвеченных помощников
    if (rescue === 'menu') {
      const up = uiAt(p);
      downUi = null;
      downInBox = false;
      if (up && up.kind === 'booster' && rescueIdx.includes(up.i)) rescueUse(up.i);
      return;
    }
    // Спасение серпом: время стоит, нажатие только выбирает предмет. Мимо ящика — обратно к подсветке помощников
    if (rescue === 'pick') {
      downUi = null;
      downInBox = false;
      if (!gameOver && applyTarget(toWorld(p))) rescued();
      else if (!targeting) offerRescue();
      return;
    }
    if (downUi) {
      // Тап по элементу интерфейса срабатывает, только если палец не ушёл с него
      const up = uiAt(p);
      const same = up && up.kind === downUi.kind && up.i === downUi.i;
      if (same && !gameOver && !paused) {
        if (up.kind === 'card') deliver(up.i);
        if (up.kind === 'special') deliverSpecial();
        if (up.kind === 'speed') speedUpOrder(up.i);
        if (up.kind === 'booster') useBooster(up.i);
      }
      downUi = null;
      return;
    }
    if (targeting) {
      if (!gameOver && !paused) applyTarget(toWorld(p));
      return;
    }
    // Нажатие мимо корзинки предмет не бросает
    if (!downInBox) return;
    downInBox = false;
    moveHand(p);
    drop();
  }
  function onPointerCancel() {
    downUi = null;
    downInBox = false;
  }
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', () => { if (playing()) hideUpgradeTooltip(); });

  // ---------- Масштабирование под контейнер ----------
  function resize() {
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    // Окно заметно шире, чем высота, — широкая раскладка 16:9, иначе вертикальная
    const land = cw / Math.max(1, ch) >= 1.15;
    const aspect = ch / Math.max(1, cw);
    // Широкая раскладка пересобирается только при смене ориентации; узкая — ещё и при изменении пропорций окна
    if (land !== L.land || (!land && Math.abs(aspect - layoutAspect) > 0.01)) {
      layoutAspect = aspect;
      L = makeLayout(land, currentBasket().art, aspect);
      W = L.W;
      H = L.H;
      root.classList.toggle('fm-land', land);
    }
    scale = Math.min(cw / W, ch / H) || 1;
    const cssW = Math.floor(W * scale);
    const cssH = Math.floor(H * scale);
    // Дополнительные пиксели сглаживают контуры интерфейса, в том числе на Retina.
    // Ограничиваем только дополнительное разрешение, сохраняя родное разрешение экрана.
    const nativeDpr = window.devicePixelRatio || 1;
    const extraDpr = Math.min(Math.max(2, nativeDpr * 1.35), Math.sqrt(5_000_000 / Math.max(1, cssW * cssH)));
    dpr = Math.max(nativeDpr, extraDpr);
    root.style.width = cssW + 'px';
    root.style.height = cssH + 'px';
    root.style.setProperty('--u', scale + 'px');
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    drawScene();
  }

  // ---------- Сцена вокруг поля ----------
  let sceneBgId = null; // для какого фона сцена нарисована (перерисуем, если фон сменили в магазине)
  // Сцена рисуется в двух местах:
  //   1) за полем (sceneCanvas) — видна по краям, если пропорции окна не совпадают с игрой;
  //   2) на широком экране — внутри игры как фон (sceneCache), с цветами выбранного фона.
  const sceneCache = document.createElement('canvas');
  function drawScene() {
    const bg = currentBg();
    sceneBgId = bg.id;
    root.classList.toggle('fm-seamless', !!bgImage(bg)); // фон-картинка — поле без рамки
    const cw = container.clientWidth;
    const chh = container.clientHeight;
    const d = window.devicePixelRatio || 1;
    sceneCanvas.width = Math.round(cw * d);
    sceneCanvas.height = Math.round(chh * d);
    sceneCtx.setTransform(d, 0, 0, d, 0, 0);
    const fieldW = Math.floor(W * scale);
    const side = (cw - fieldW) / 2; // ширина полей слева и справа от игры
    const pw = Math.min(side - 40, 300);
    paintScene(sceneCtx, cw, chh, {
      sunX: side > 140 ? side * 0.35 : cw * 0.12,
      left: side > 150 ? { x: 0, w: side } : null,
      right: side > 150 ? { x: side + fieldW, w: side } : null,
      hint: isDesktop && side > 240 ? { x: side + fieldW + (side - pw) / 2, y: chh * 0.08, w: pw } : null,
    });
    if (L.land) {
      // Фон внутри широкого экрана: амбар прячется за левой панелью, подсолнухи и тыквы — за фермером
      sceneCache.width = Math.round(W * scale * d);
      sceneCache.height = Math.round(H * scale * d);
      const g = sceneCache.getContext('2d');
      g.setTransform(scale * d, 0, 0, scale * d, 0, 0);
      paintScene(g, W, H, {
        sunX: 640,
        left: { x: 0, w: 360 },      // амбар — под левой панелью
        right: { x: 1250, w: 350 },  // подсолнухи и тыквы — за фермером
        hint: null,
      });
    }
  }
  // Картинки фонов (у фона в config.js поле image). Пока грузится — однотонная заливка
  const BG_LOADING_COLOR = '#e6d3ad';
  const bgImages = new Map();
  function bgImage(bg) {
    if (!bg.image) return null;
    let im = bgImages.get(bg.image);
    if (!im) {
      im = new Image();
      im.onload = () => { sceneBgId = null; }; // загрузилась — перерисовать сцену
      im.src = bg.image;
      bgImages.set(bg.image, im);
    }
    return im.complete && im.naturalWidth ? im : null;
  }
  // Картинка на всю область w×h без искажения: лишнее по краям обрезается
  function drawCover(g, im, w, h) {
    const k = Math.max(w / im.naturalWidth, h / im.naturalHeight);
    const dw = im.naturalWidth * k;
    const dh = im.naturalHeight * k;
    g.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  function paintScene(g, cw, chh, opt) {
    const bg = currentBg();
    const horizon = chh * 0.62;
    const u = Math.min(chh / 900, 1.6); // масштаб декораций
    const bgIm = bgImage(bg);
    // eslint-disable-next-line no-labels
    scene: {
    if (bgIm) {
      drawCover(g, bgIm, cw, chh); // готовая картинка вместо неба, холмов, амбара и подсолнухов
      break scene;
    }
    if (bg.image) {
      // Картинка фона ещё грузится — спокойная заливка вместо старого нарисованного кодом фона
      g.fillStyle = BG_LOADING_COLOR;
      g.fillRect(0, 0, cw, chh);
      break scene;
    }

    // Небо и земля
    const sky = g.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, bg.sky[0]);
    sky.addColorStop(1, bg.sky[1]);
    g.fillStyle = sky;
    g.fillRect(0, 0, cw, horizon + 2);
    g.fillStyle = bg.grass;
    g.fillRect(0, horizon, cw, chh - horizon);

    // Звёзды, солнце или луна
    if (bg.stars) {
      g.fillStyle = 'rgba(255, 255, 255, 0.8)';
      for (let i = 0; i < 120; i++) g.fillRect((i * 173.3) % cw, (i * 97.7) % (horizon * 0.9), 2, 2);
    }
    const sx = opt.sunX;
    const sy = chh * 0.14;
    const sr = 46 * u;
    if (bg.dark) {
      g.fillStyle = '#f4f1d8';
      g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(0, 0, 0, 0.08)';
      for (const [dx, dy, rr] of [[-0.3, -0.2, 0.22], [0.25, 0.25, 0.15], [0.1, -0.4, 0.1]]) {
        g.beginPath(); g.arc(sx + dx * sr, sy + dy * sr, rr * sr, 0, Math.PI * 2); g.fill();
      }
    } else {
      const glow = g.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 2.2);
      glow.addColorStop(0, 'rgba(255, 240, 150, 0.6)');
      glow.addColorStop(1, 'rgba(255, 240, 150, 0)');
      g.fillStyle = glow;
      g.beginPath(); g.arc(sx, sy, sr * 2.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffe066';
      g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
    }
    // Облака
    g.fillStyle = bg.dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.85)';
    for (const [fx, fy, k] of [[0.08, 0.3, 1], [0.25, 0.12, 0.8], [0.78, 0.1, 1.1], [0.92, 0.28, 0.9], [0.62, 0.22, 0.7]]) {
      const cx = fx * cw;
      const cy = fy * chh;
      const r = 26 * u * k;
      for (const [dx, dy, rr] of [[0, 0, 1], [1, 0.1, 0.8], [-1, 0.15, 0.75], [0.45, -0.45, 0.8]]) {
        g.beginPath(); g.arc(cx + dx * r * 1.3, cy + dy * r, r * rr, 0, Math.PI * 2); g.fill();
      }
    }
    // Холмы — два слоя
    for (const [lift, amt, wave] of [[0.07, 0.18, 0.004], [0.0, -0.08, 0.006]]) {
      g.fillStyle = shade(bg.grass, amt);
      g.beginPath();
      g.moveTo(0, chh);
      for (let x = 0; x <= cw + 20; x += 20) g.lineTo(x, horizon - chh * lift - Math.sin(x * wave + lift * 40) * 30 * u);
      g.lineTo(cw, chh);
      g.closePath();
      g.fill();
    }

    // Амбар — в левом поле
    if (opt.left) {
      const side = opt.left.w;
      const bw = Math.min(side * 0.6, 220 * u);
      const bh = bw * 0.75;
      const bx = opt.left.x + side / 2 - bw / 2;
      const by = horizon + chh * 0.06;
      g.fillStyle = '#b5413a';
      g.fillRect(bx, by, bw, bh);
      g.fillStyle = '#8e2f2a';
      g.beginPath(); g.moveTo(bx - bw * 0.08, by); g.lineTo(bx + bw / 2, by - bh * 0.55); g.lineTo(bx + bw * 1.08, by); g.closePath(); g.fill();
      g.fillStyle = '#f5ead6';
      g.fillRect(bx + bw * 0.32, by + bh * 0.35, bw * 0.36, bh * 0.65);
      g.strokeStyle = '#b5413a';
      g.lineWidth = 4 * u;
      g.beginPath();
      g.moveTo(bx + bw * 0.32, by + bh * 0.35); g.lineTo(bx + bw * 0.68, by + bh);
      g.moveTo(bx + bw * 0.68, by + bh * 0.35); g.lineTo(bx + bw * 0.32, by + bh);
      g.stroke();
      g.fillStyle = '#f5ead6';
      g.beginPath(); g.arc(bx + bw / 2, by - bh * 0.18, bw * 0.08, 0, Math.PI * 2); g.fill();
    }
    // Забор вдоль всей земли
    const fy = chh * 0.86;
    g.fillStyle = bg.dark ? '#8c7a62' : '#e9d3a8';
    g.strokeStyle = 'rgba(80, 50, 20, 0.5)';
    g.lineWidth = 2;
    for (let x = 8; x < cw; x += 46 * u) {
      g.fillRect(x, fy - 44 * u, 12 * u, 56 * u);
      g.strokeRect(x, fy - 44 * u, 12 * u, 56 * u);
    }
    g.fillRect(0, fy - 34 * u, cw, 8 * u);
    g.fillRect(0, fy - 12 * u, cw, 8 * u);
    // Тыквы и подсолнухи — в правом поле
    if (opt.right) {
      const side = opt.right.w;
      const base = opt.right.x;
      for (const [fx, k] of [[0.3, 1], [0.62, 0.8], [0.85, 1.1]]) {
        const x = base + side * fx;
        // подсолнух
        g.strokeStyle = '#4c8a2b';
        g.lineWidth = 5 * u;
        g.beginPath(); g.moveTo(x, fy + 4); g.lineTo(x, fy - 110 * u * k); g.stroke();
        g.fillStyle = '#ffcf33';
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2;
          g.beginPath(); g.ellipse(x + Math.cos(ang) * 16 * u * k, fy - 110 * u * k + Math.sin(ang) * 16 * u * k, 9 * u * k, 4 * u * k, ang, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#6b3f1d';
        g.beginPath(); g.arc(x, fy - 110 * u * k, 10 * u * k, 0, Math.PI * 2); g.fill();
      }
      for (const [fx, k] of [[0.18, 1], [0.5, 1.3], [0.78, 0.9]]) {
        const x = base + side * fx;
        const r = 24 * u * k;
        g.fillStyle = '#ff8f1f';
        g.beginPath(); g.ellipse(x, fy + 30 * u, r * 1.25, r, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(150, 70, 0, 0.5)';
        g.lineWidth = 2;
        g.beginPath(); g.ellipse(x, fy + 30 * u, r * 0.5, r, 0, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#4c8a2b';
        g.fillRect(x - 3, fy + 30 * u - r - 8, 6, 10);
      }
    }
    } // конец scene
    // Подсказка по клавишам — на компьютере, если сбоку достаточно места
    if (opt.hint) {
      const lines = [['← →  или  A D', 'двигать'], ['Пробел  или  ↓', 'бросить'], ['1  2  3  4', 'инструменты'], ['Esc  или  P', 'пауза']];
      const pw = opt.hint.w;
      const px = opt.hint.x;
      const py = opt.hint.y;
      const ph = 60 + lines.length * 52;
      g.fillStyle = 'rgba(255, 248, 232, 0.92)';
      g.beginPath(); g.roundRect?.(px, py, pw, ph, 18); g.fill();
      g.strokeStyle = '#9c6634';
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = TEXT_COLOR;
      g.font = `800 22px ${FONT}`;
      g.textAlign = 'center';
      g.fillText('Управление', px + pw / 2, py + 36);
      lines.forEach(([keys, what], i) => {
        const y = py + 76 + i * 52;
        g.font = `800 19px ${FONT}`;
        g.fillStyle = '#5e3a17';
        g.fillText(keys, px + pw / 2, y);
        g.font = `600 16px ${FONT}`;
        g.fillStyle = '#6b5440';
        g.fillText(what, px + pw / 2, y + 20);
      });
    }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // ---------- Игровой цикл ----------
  function frame(ts) {
    rafId = requestAnimationFrame(frame);
    if (platformPaused) return;
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(ts - lastTs, 100); // после сворачивания вкладки не «догоняем» секунды
    lastTs = ts;

    if (!playing() || keysDown.size) lastInputAt = ts;
    else if (ts - lastInputAt >= IDLE_PAUSE_MS) openPause();

    for (const [index, delivery] of orderDeliveries) {
      if (ts >= delivery.endsAt) orderDeliveries.delete(index);
    }

    if (playing() && !toolSelectionPaused()) {
      acc += dt;
      while (acc >= STEP) {
        Engine.update(engine, STEP);
        processMerges();
        updateJelly(STEP / 1000);
        updatePress();
        updateGrowth(STEP / 1000);
        weighStones();
        updateSort();
        // Ожидание новых заказов идёт только во время игры
        for (const [i, o] of orders.entries()) {
          if (orderDeliveries.has(i)) continue;
          o.waitLeft = Math.max(0, o.waitLeft - STEP);
          if (o.level === null && o.waitLeft === 0) revealOrder(o);
        }
        updateSpecial();
        simTime += STEP;
        if (!canDrop && simTime >= dropReadyAt) canDrop = true;
        keepInside();
        checkOverflow(STEP);
        acc -= STEP;
        if (gameOver || rescue) break;
      }
    }
    if (currentBg().id !== sceneBgId) drawScene();
    if (mode === 'play' && !gameOver && performance.now() - lastSaveAt > 5000) saveSession(); // автосохранение
    if (!toolSelectionPaused()) moveByKeys(dt);
    draw(performance.now());
  }

  // ---------- Отрисовка ----------
  let ink = { main: TEXT_COLOR, sub: '#5a4430' }; // цвет текста поверх неба (на тёмном фоне — светлый)
  function draw(now) {
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);

    // Небо и трава — по выбранному в магазине фону.
    // На широком экране — вся ферма (готовая картинка, перерисовывается при смене фона/размера).
    const bg = currentBg();
    ink = bg.dark ? { main: '#fff8e8', sub: '#d9d0c0' } : { main: TEXT_COLOR, sub: '#5a4430' };
    if (bgImage(bg) || bg.image) {
      // Фон-картинка (или заливка, пока она грузится) рисуется один раз на всё окно, поле прозрачное —
      // иначе две копии картинки с разным масштабом дают полоски на стыке
      ctx.clearRect(0, 0, W, H);
    } else if (L.land) {
      ctx.drawImage(sceneCache, 0, 0, W, H);
    } else {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, bg.sky[0]);
    sky.addColorStop(0.6, bg.sky[1]);
    sky.addColorStop(1, bg.grass);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    if (bg.stars) {
      // Звёзды: позиции постоянные, мерцают
      for (let i = 0; i < 40; i++) {
        const sx = (i * 137.5) % W;
        const sy = (i * 71.3) % (H * 0.55);
        ctx.globalAlpha = 0.4 + 0.4 * Math.sin(now / 600 + i);
        ctx.fillStyle = '#fff';
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
    }
    // Главное меню без начатой партии — только фон; ящик, овощи и заказы появятся с новой игрой
    if (mode !== 'play' && !gameOver && !hasSession()) return;

    const list = fruits();
    drawHud(now);

    // ---- Мир: ящик и предметы (масштаб и сдвиг текущей раскладки) ----
    ctx.save();
    ctx.translate(L.ox, L.oy);
    ctx.scale(L.k, L.k);
    const basket = currentBasket();
    drawBasketShadow(basket);
    // Тряска ящика после «Отсортировать»: ящик и предметы чуть ходят вверх-вниз
    const shT = (now - shakeVisualAt) / SHAKE.sortMs;
    ctx.save();
    if (shT >= 0 && shT < 1) {
      const fade = 1 - shT;
      // Ящик качается влево-вправо в такт толчкам и чуть подпрыгивает
      ctx.translate(-Math.sin(shT * Math.PI * SHAKE.wobbles) * 8 * fade, -Math.abs(Math.sin(shT * Math.PI * SHAKE.wobbles)) * 3 * fade);
    }

    // Внутренность ящика — задняя стенка корзинки
    crateBack(ctx, basket, innerLeft, innerRight, BOX.top, BOX.bottom);

    // Направляющая и предмет в руке
    if (!gameOver) {
      const r = info(current).radius;
      const x = clampX(holdX, r);
      const aimTop = HOLD_Y + r;
      ctx.save();
      const aim = ctx.createLinearGradient(x, aimTop, x, BOX.bottom);
      aim.addColorStop(0, '#ead1a8');
      aim.addColorStop(1, 'rgba(234, 209, 168, 0)');
      ctx.strokeStyle = aim;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.setLineDash([0, 13]);
      ctx.beginPath();
      ctx.moveTo(x, aimTop);
      ctx.lineTo(x, BOX.bottom);
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = canDrop && !targeting ? 1 : 0.4;
      drawFruit(current, x, HOLD_Y, 1);
      ctx.globalAlpha = 1;
    }

    // Предметы в ящике
    for (const b of list) {
      const age = now - b.bornAt;
      const pop = age < 150 ? 0.75 + 0.25 * (age / 150) : 1; // лёгкое «появление»
      const k = pop * (b.r / info(b.level).radius);
      // Камень твёрдый — без «желе»: не сплющивается и не пружинит
      drawFruit(b.level, b.position.x, b.position.y, k, isStone(b.level) ? 0 : b.sq, b.sqAng, b.angle, isStone(b.level) ? null : b);
      // В режиме «Собрать» предметы обведены пунктиром по контуру — их можно выбрать
      const danger = (lineContactTimers.get(b) || 0) >= 1000;
      if (danger || (targeting && canTarget(targetKind(), b))) {
        // Зелёный контур вплотную по форме предмета: тёмная подложка и яркая линия, слегка «дышит»
        ctx.save();
        ctx.lineJoin = 'round';
        contourPath(b, 2);
        ctx.lineWidth = 7;
        ctx.strokeStyle = danger ? '#701b18' : 'rgba(20, 70, 20, 0.55)';
        ctx.stroke();
        ctx.lineWidth = 4;
        ctx.strokeStyle = danger ? `rgba(255, 46, 42, ${selectionHighlightAlpha(now)})` : `rgba(90, 220, 90, ${selectionHighlightAlpha(now)})`;
        ctx.stroke();
        ctx.restore();
      }
    }

    drawBox();
    // «Собрать»: в центре каждого предмета — сколько монет за него дадут (поверх всего в ящике)
    if (targetKind() === 'collect') {
      for (const b of list) {
        if (!canTarget('collect', b)) continue;
        const coins = sickleReward(b.level);
        const fs = 25; // одинаковый размер цены у всех (как у картошки)
        const text = String(coins);
        ctx.save();
        ctx.font = `800 ${fs}px ${FONT}`;
        const tw = ctx.measureText(text).width;
        const cr = fs * 0.42;
        const w = cr * 2 + 6 + tw;
        const x0 = b.position.x - w / 2;
        const y = b.position.y;
        // Плашка под ценой
        roundRect(x0 - 8, y - fs * 0.72, w + 16, fs * 1.44, fs * 0.72);
        ctx.fillStyle = 'rgba(30, 20, 10, 0.72)';
        ctx.fill();
        drawCoin(x0 + cr, y, cr);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffe066';
        ctx.fillText(text, x0 + cr * 2 + 6, y + 1);
        ctx.restore();
      }
    }
    ctx.restore(); // конец тряски
    drawOverflowLine(now);
    drawMergeEffects(now);
    // Золотая вспышка на весь экран после взрыва двух золотых тыкв
    const gt = (now - goldFlashAt) / 700;
    if (gt >= 0 && gt < 1) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(255, 215, 80, ${0.45 * (1 - gt) * (1 - gt)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    if (targeting) drawHint({ collect: 'Выберите, что собрать', stone: 'Выберите камень', grow: 'Выберите, что вырастить' }[targetKind()] || '');
    ctx.restore(); // конец мира

    const present = new Set(list.filter((b) => !b.merging).map((b) => b.level));
    drawOrders(now, present);
    drawSpecial(now, present);
    if (L.land) drawThanks(now); // на узком экране облачков нет
    landFertilizerFlights(now);
    drawBoosters(now);
    drawNext();
    drawFlyers(now);
    const burstAge = now - specialBurstAt;
    if (burstAge >= 0 && burstAge < ORDER_STAR_BURST_MS) {
      drawOrderStarBurst(ctx, L.special, burstAge, reduceMotion.matches);
    }
    drawCoinFlights(now);
    drawFertilizerFlights(now);
    drawAvatarFlights(now);
    if (meetCard) drawMeetCard(now);
    drawPopups(now);
    if (rescue === 'menu' && !gameOver) drawRescue(now);
    if (mode === 'play' && !gameOver) updateToolUnlocks();
    checkTips(now, present);
    if (tip && !gameOver) drawTip(now);
    root.classList.toggle('fm-dimmed', mode === 'play' && !gameOver && (!!tip || !!meetCard || rescue === 'menu')); // затемнение и вокруг поля
  }

  // Подсказка поверх ящика
  function drawHint(text) {
    ctx.save();
    const cx = (BOX.left + BOX.right) / 2;
    const y = BOX.top + 50;
    roundRect(cx - 150, y - 26, 300, 52, 26);
    ctx.fillStyle = 'rgba(59, 42, 26, 0.85)';
    ctx.fill();
    drawFittedText(text, cx, y + 1, 24, 280, '#fff', false);
    ctx.restore();
  }

  // Контур предмета с отступом off (по форме для физики), сглаженный — для пунктира «Собрать»
  function contourPath(b, off) {
    const hull = sprites[b.level] && sprites[b.level].hull;
    ctx.beginPath();
    if (!hull) {
      ctx.arc(b.position.x, b.position.y, b.r + off, 0, Math.PI * 2);
      return;
    }
    const k = b.r / info(b.level).radius;
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const pts = hull.map(({ x, y }) => [b.position.x + (x * ca - y * sa) * k, b.position.y + (x * sa + y * ca) * k]);
    const n = pts.length;
    // Сдвиг наружу по нормали в каждой вершине (среднее нормалей соседних рёбер)
    const out = pts.map((p, i) => {
      const a = pts[(i - 1 + n) % n];
      const c = pts[(i + 1) % n];
      let nx = c[1] - a[1];
      let ny = -(c[0] - a[0]);
      const l = Math.hypot(nx, ny) || 1;
      nx /= l;
      ny /= l;
      // нормаль — наружу, от центра
      if ((p[0] - b.position.x) * nx + (p[1] - b.position.y) * ny < 0) {
        nx = -nx;
        ny = -ny;
      }
      return [p[0] + nx * off, p[1] + ny * off];
    });
    // Плавная кривая через середины сторон
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const m0 = mid(out[n - 1], out[0]);
    ctx.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) {
      const m = mid(out[i], out[(i + 1) % n]);
      ctx.quadraticCurveTo(out[i][0], out[i][1], m[0], m[1]);
    }
    ctx.closePath();
  }

  // Значок «Собрать»: серп — стальное лезвие-полумесяц с острым кончиком и деревянная ручка, с обводкой
  function drawSickle(x, y, s, blade = sickleBlade(), g = ctx) {
    const rr = (rx, ry, w, h, r) => {
      g.beginPath();
      g.moveTo(rx + r, ry);
      g.arcTo(rx + w, ry, rx + w, ry + h, r);
      g.arcTo(rx + w, ry + h, rx, ry + h, r);
      g.arcTo(rx, ry + h, rx, ry, r);
      g.arcTo(rx, ry, rx + w, ry, r);
      g.closePath();
    };
    g.save();
    g.translate(x, y);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const ow = Math.max(1.5, s * 0.045);
    g.lineWidth = ow;
    g.strokeStyle = OUTLINE_COLOR; // цвет обводки как у картинок
    // Ручка — наискосок вниз влево, с металлической обоймой у лезвия
    g.save();
    g.translate(-s * 0.16, s * 0.14);
    g.rotate(0.62);
    rr(-s * 0.075, 0, s * 0.15, s * 0.42, s * 0.07);
    const gh = g.createLinearGradient(-s * 0.075, 0, s * 0.075, 0);
    gh.addColorStop(0, '#e3a35c');
    gh.addColorStop(1, '#8a5222');
    g.fillStyle = gh;
    g.fill();
    g.stroke();
    rr(-s * 0.09, -s * 0.02, s * 0.18, s * 0.08, s * 0.03);
    g.fillStyle = '#9aa4ad';
    g.fill();
    g.stroke();
    g.restore();
    // Лезвие: внешняя дуга, острый кончик, внутренняя дуга обратно; цвет — по прокачке серпа
    const R = s * 0.4;
    const cx = s * 0.05;
    const cy = -s * 0.08;
    const tip = Math.PI * 2.2;
    g.beginPath();
    g.arc(cx, cy, R, Math.PI * 0.72, Math.PI * 1.98);
    g.lineTo(cx + Math.cos(tip) * R * 0.86, cy + Math.sin(tip) * R * 0.86);
    g.arc(cx + s * 0.03, cy + s * 0.1, R * 0.72, Math.PI * 1.95, Math.PI * 0.85, true);
    g.closePath();
    const gb = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    gb.addColorStop(0, blade[0]);
    gb.addColorStop(0.45, blade[1]);
    gb.addColorStop(1, blade[2]);
    g.fillStyle = gb;
    g.fill();
    g.stroke();
    g.restore();
  }
  // Лезвие серпа — по купленному уровню
  // Уровень прокачки в игре: выбранный в рюкзаке, но не выше купленного (кирка — не ниже 1, если куплена)
  function upLevel(track) {
    const own = profile.up[track] || 0;
    const sel = profile.use && profile.use[track] != null ? profile.use[track] : own;
    const max = (TOOL_UPGRADES[track] || []).length || own;
    const lv = Math.max(0, Math.min(own, sel, max));
    return (track === 'pick' || track === 'sickle') && own > 0 ? Math.max(1, lv) : lv;
  }
  const bonusCoins = (base, kind, steps) => base + Math.ceil(base * TOOL_UPGRADES.coinBonusPct[kind] * steps / 100);
  const sickleReward = (level) => bonusCoins(levels[level].coins, 'sickle', Math.max(0, upLevel('sickle') - 1));
  const deliveryReward = (base) => bonusCoins(base, 'delivery', upLevel('delivery'));

  const sickleBlade = () => (upLevel('sickle') > 0 ? TOOL_UPGRADES.sickle[upLevel('sickle') - 1].blade : SICKLE_BASE_BLADE);
  // Серп и кирка открываются первой покупкой
  const toolLocked = (id) => (id === 'remove' && !(profile.up.sickle > 0)) || (id === 'pick' && !(profile.up.pick > 0));
  // Кирка открывается первой прокачкой
  // «Доставка»: каждый уровень — новый заказ на 10% быстрее
  const orderCdMul = () => 1 - TOOL_UPGRADES.cut * upLevel('delivery');
  // Множитель перезарядки по прокачке: серп — каждый уровень −10%, кирка — уровни после первого
  function cdMul(id) {
    if (id === 'remove') return 1 - TOOL_UPGRADES.cut * Math.max(0, upLevel('sickle') - 1);
    if (id === 'pick') return 1 - TOOL_UPGRADES.cut * Math.max(0, upLevel('pick') - 1);
    return 1;
  }

  // Кнопки помощников у переднего бортика и справа от ящика
  // only — нарисовать только эти кнопки и подсветить их зелёным (спасение корзинки)
  function drawBoosters(now, only) {
    BOOSTERS.forEach((bd, i) => {
      if (only && !only.includes(i)) return;
      if (!toolOpen(bd.id)) return; // инструмент ещё не появился
      const glow = !!only;
      const locked = toolLocked(bd.id); // серп или кирка ещё не куплены — кнопка с замочком
      const c = L.buttons[i];
      const choosing = targeting === bd.id;
      const active = choosing || glow;
      const coolLeft = coolLeftOf(bd);
      const disabled = gameOver || coolLeft > 0;
      const st = (now - buttonShakeAt[i]) / 300;
      const shake = st >= 0 && st < 1 ? Math.sin(st * Math.PI * 6) * 6 * (1 - st) : 0;
      let pulse = glow ? 1 + 0.06 * Math.sin(now / 160) : active ? 1 + 0.03 * Math.sin(now / 150) : 1;
      // Только что появился — «выпрыгивает» из ничего с небольшим перелётом
      const bornAge = toolBornAt[bd.id] ? now - toolBornAt[bd.id] : Infinity;
      if (bornAge < 600) pulse *= bornAge < 360 ? easeOut(bornAge / 360) * 1.18 : 1.18 - 0.18 * ((bornAge - 360) / 240);

      ctx.save();
      ctx.translate(c.x + c.w / 2 + shake, c.y + c.h / 2);
      ctx.scale(pulse, pulse);
      ctx.globalAlpha = disabled ? 0.5 : 1;
      const level = bd.side ? Math.max(0, upLevel(bd.id === 'remove' ? 'sickle' : 'pick') - 1) : 0;
      const icon = locked ? lockImage : toolImages[bd.id][level];
      woodCircle(ctx, 0, 0, c.w / 2, { inner: active ? '#e0f4d3' : null, glow: glow ? '#7dff5c' : null });
      const size = c.w * (bd.side ? 0.76 : 0.72);
      if (icon.naturalWidth) ctx.drawImage(icon, -size / 2, -size / 2, size, size);
      else if (!locked && bd.draw === 'sickle') drawSickle(0, 0, c.w * 0.6);
      else if (!locked) {
        ctx.font = `${c.w * 0.46}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000';
        ctx.fillText(bd.icon, 0, c.w * 0.03);
      }
      ctx.globalAlpha = 1;
      if (coolLeft > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, c.w / 2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(59, 42, 26, 0.55)';
        ctx.fill();
        drawFittedText(formatTime(coolLeft / 1000), 0, 2, 26, c.w - 14, '#fff', false);
      }

      // Значок в углу: сколько есть (бесплатные за игру + запас из магазина) или «📺» — только за рекламу
      const badgeX = c.w * 0.31;
      const badgeY = -c.h * 0.31;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const free = BOOSTERS_UNLIMITED ? Infinity : freeUses[i] + availableBoosterStock(bd.id);
      if (!bd.side) {
        if (free > 0) {
          ctx.beginPath();
          ctx.arc(badgeX, badgeY, 12, 0, Math.PI * 2);
          ctx.fillStyle = '#e53935';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#fff';
          ctx.stroke();
          ctx.font = `800 17px ${FONT}`;
          ctx.fillStyle = '#fff';
          ctx.fillText(free === Infinity ? '∞' : String(free), badgeX, badgeY + 1);
        } else {
          roundRect(badgeX - 15, badgeY - 11, 30, 22, 11);
          ctx.fillStyle = '#3f8fd8';
          ctx.fill();
          ctx.font = `16px ${FONT}`;
          ctx.fillStyle = '#fff';
          ctx.fillText('📺', badgeX, badgeY + 1);
        }
      }
      ctx.restore();
    });
  }

  function paintPortrait(g, img, cx, cy, size, color = '#dff1ff', icon = '', cornerRadius, outlined = true, goldFrame = false, goldWidth = WOOD.width, glintOffset) {
    const { line } = PORTRAIT_OUTLINE;
    const width = outlined ? PORTRAIT_OUTLINE.width : 0;
    const inset = width / 2;
    const x = cx - size / 2 + inset;
    const y = cy - size / 2 + inset;
    const inner = size - width;
    const radius = cornerRadius ?? size * 0.19;
    if (goldFrame) {
      const frameWidth = goldWidth;
      woodPanel(g, x - frameWidth, y - frameWidth, inner + 2 * frameWidth, inner + 2 * frameWidth, {
        r: radius + frameWidth, frame: 'gold', inner: color, frameWidth,
        glint: g === ctx, glintOffset: glintOffset ?? (cx + cy) * 3, // блик только на живом холсте игры
      });
    }
    g.save();
    g.beginPath();
    g.roundRect(x, y, inner, inner, radius);
    g.fillStyle = color;
    g.fill();
    g.save();
    g.clip();
    if (img?.naturalWidth) {
      const scale = inner / Math.min(img.naturalWidth, img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      g.drawImage(img, cx - w / 2, cy - h / 2, w, h);
    } else if (icon) {
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `${inner * 0.65}px ${FONT}`;
      g.fillStyle = line;
      g.fillText(icon, cx, cy + inner * 0.04);
    }
    g.restore();
    if (outlined && !goldFrame) {
      g.lineWidth = width;
      g.strokeStyle = line;
      g.stroke();
    }
    g.restore();
  }

  function avatarArt(id) {
    const av = AVATARS.find((a) => a.id === id) || AVATARS[0];
    const img = av.id === 'photo' ? player.photo || portraitImages.get(AVATARS[0].id) : portraitImages.get(av.id);
    return { av, img };
  }

  // VIP-аватарка (золотая рамка) блестит: золотые искры по бокам, как у спецзаказа; мелкие аватарки — искры мельче
  function vipSparkles(g, av, cx, cy, size, now) {
    if (!av?.goldFrame || reduceMotion.matches) return;
    const k = 0.8 * Math.max(0.6, Math.min(1, size / 90)); // чуть мельче, чем у спецзаказа
    g.save();
    g.translate(cx, cy);
    g.scale(k, k);
    const h = size / k;
    woodFrameSparkles(g, -h / 2, -h / 2, h, h, now);
    g.restore();
  }
  const TOP_GOLD_WIDTH = 2.5; // золотая рамка в рейтинге тоньше обычной (4)
  function paintAvatar(g, id, cx, cy, r, cornerRadius) {
    const { av, img } = avatarArt(id);
    paintPortrait(g, img, cx, cy, r * 2, av.color, av.icon || '🧑‍🌾', cornerRadius, true, av.goldFrame);
  }

  // Широкий экран: игрок, «Заработано», очки, топ-10
  const hudNumber = new Intl.NumberFormat('ru-RU', { useGrouping: 'always' });
  const earnedCoinInset = 104;

  function drawLandHud(now) {
    // Игрок: отдельная плашка с аватаркой, именем и кошельком.
    const P = L.player;
    const panel = L.playerPanel;
    woodPanel(ctx, panel.x, panel.y, panel.w, panel.h, { r: panel.r });
    const avatarCorner = panel.r - WOOD.width - PORTRAIT_OUTLINE.width / 2;
    paintAvatar(ctx, profile.wear.avatar, P.x, P.y, P.r, avatarCorner);
    const nameX = P.x + P.r + 11;
    const right = panel.x + panel.w - 13;
    const textWidth = right - nameX;
    const walletWidth = textWidth * 0.43;
    const detailY = P.y + 16;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText(player.name || 'Фермер', nameX, P.y - 14, textWidth);

    drawCoin(nameX + 11, detailY, 12);
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = `800 23px ${FONT}`;
    ctx.fillText(hudNumber.format(wallet), nameX + 28, detailY, walletWidth - 28);
    ctx.textAlign = 'right';
    ctx.fillText('Рекорд ' + hudNumber.format(best), right, detailY, textWidth - walletWidth - 10);

    // «Заработано» — монеты за эту игру
    const cc = L.coinsCard;
    const bt = (now - coinsBumpAt) / 300;
    const bump = bt >= 0 && bt < 1 ? 1 + 0.08 * Math.sin(bt * Math.PI) : 1;
    ctx.save();
    ctx.translate(cc.x + cc.w / 2, cc.y + cc.h / 2);
    ctx.scale(bump, bump);
    woodPanel(ctx, -cc.w / 2, -cc.h / 2, cc.w, cc.h, { r: 16 });
    ctx.textAlign = 'left';
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = `800 15px ${FONT}`;
    ctx.fillText('Заработано', -cc.w / 2 + 12, 0);
    drawCoin(cc.w / 2 - earnedCoinInset, 0, 12);
    ctx.fillStyle = TEXT_COLOR;
    ctx.textAlign = 'right';
    ctx.font = `800 23px ${FONT}`;
    const amount = hudNumber.format(displayedGameCoins(now));
    const maxAmountWidth = earnedCoinInset - 30;
    const amountWidth = ctx.measureText(amount).width;
    if (amountWidth > maxAmountWidth) ctx.font = `800 ${23 * maxAmountWidth / amountWidth}px ${FONT}`;
    ctx.fillText(amount, cc.w / 2 - 12, 0);
    ctx.restore();

    const sc = L.scoreCard;
    woodPanel(ctx, sc.x, sc.y, sc.w, sc.h, { r: 18 });
    const scoreX = sc.x + sc.w / 2;
    drawFittedText('Сейчас очков:', scoreX, sc.y + 27, 20, sc.w - 36, '#6b5440', false);
    drawFittedText(hudNumber.format(shownScore), scoreX, sc.y + 60, 42, sc.w - 36, TEXT_COLOR, false);

    // В общем рейтинге показываем подтверждённые платформой места.
    const bd = L.board;
    const rows = (leaderboard || topCache).slice(0, TOP_SIZE);
    if (leaderboard) {
      const own = leaderboard.find((entry) => entry.own && entry.rank > TOP_SIZE) || leaderboardOwn;
      if (own) rows.push(own);
    } else if (mode === 'play' && score > 0) {
      rows.push({ name: player.name || 'Вы', score, avatar: profile.wear.avatar, now: true });
      rows.sort((p, q) => q.score - p.score);
      rows.length = Math.min(rows.length, TOP_SIZE);
    }
    const rowH = (bd.h - 46) / TOP_SIZE;
    woodPanel(ctx, bd.x, bd.y, bd.w, bd.h + (rows.length > TOP_SIZE ? rowH : 0), { r: 18 });
    ctx.textAlign = 'left';
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText('🏆 Топ-10', bd.x + 18, bd.y + 26);
    const maxScoreDigits = Math.max(1, ...rows.map((row) => String(row.score).length));
    const digitWidth = Math.min(82 / maxScoreDigits, Math.max(...Array.from('0123456789', (digit) => ctx.measureText(digit).width)));
    rows.forEach((e, i) => {
      const y = bd.y + 38 + i * rowH;
      if (e.now || e.own) {
        roundRect(bd.x + 10, y, bd.w - 20, rowH - 2, 10);
        ctx.fillStyle = '#d9f5cc';
        ctx.fill();
      }
      const cy = y + rowH / 2;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6b5440';
      ctx.font = `800 20px ${FONT}`;
      ctx.fillText(String(e.rank ?? i + 1), bd.x + 27, cy, 29);
      // Золотая рамка VIP шире обычной: портрет меньше на её толщину, чтобы рамки соседних строк не сходились
      const topAv = topAvatarArt(e).av;
      const avSize = topAv?.goldFrame ? rowH - 7 - 2 * TOP_GOLD_WIDTH : rowH - 5;
      paintTopAvatar(ctx, e, bd.x + 60, cy, avSize, TOP_GOLD_WIDTH, i * 430); // блик по рамке — в woodPanel
      const label = e.now ? `${e.name} · сейчас` : (e.name || 'Фермер');
      ctx.textAlign = 'left';
      ctx.fillStyle = e.now || e.own ? '#2e7d32' : TEXT_COLOR;
      ctx.fillText(label, bd.x + 85, cy, bd.w - 185);
      ctx.textAlign = 'center';
      ctx.fillStyle = TEXT_COLOR;
      const digits = String(e.score);
      const right = bd.x + bd.w - 16;
      for (let column = 0; column < digits.length; column++) {
        ctx.fillText(digits[digits.length - 1 - column], right - (column + 0.5) * digitWidth, cy, digitWidth);
      }
    });
    if (!rows.length) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#8a7560';
      ctx.font = `700 19px ${FONT}`;
      ctx.fillText('Пока пусто - сыграйте!', bd.x + bd.w / 2, bd.y + bd.h / 2);
    }
  }

  function updateShownScore(now) {
    if (toolAnimating(now)) return;
    if (reduceMotion.matches || shownScore > score) shownScore = score;
    if (shownScore < score && now - lastScoreTick >= 24) {
      shownScore = Math.min(score, shownScore + 1);
      lastScoreTick = now;
    }
  }

  function drawHud(now) {
    updateShownScore(now);
    // Искры VIP-аватарки игрока — первыми, позади аватарки и всех плашек: выглядывают из-за них
    vipSparkles(ctx, avatarArt(profile.wear.avatar).av, L.player.x, L.player.y, L.player.r * 2, now);
    if (!L.hud) {
      drawLandHud(now);
      return;
    }
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    const u = L.hud;
    const { x, y, r } = L.player;
    paintAvatar(ctx, profile.wear.avatar, x, y, r);
    const f = L.land ? 1.15 : 1;
    ctx.fillStyle = ink.sub;
    ctx.font = `700 ${20 * f}px ${FONT}`;
    ctx.fillText('Очки', u.scoreX, u.labelY);
    ctx.fillText('Рекорд', u.recX, u.labelY);
    ctx.fillStyle = ink.main;
    // Числа ужимаются, если не помещаются (например, 10 000+): очки — до «Рекорда», рекорд — до плашки монет
    const fitLeft = (text, x, y, size, maxW) => {
      ctx.font = `800 ${size}px ${FONT}`;
      const w = ctx.measureText(text).width;
      if (w > maxW) ctx.font = `800 ${Math.max(10, size * maxW / w)}px ${FONT}`;
      ctx.fillText(text, x, y);
    };
    fitLeft(String(shownScore), u.scoreX, u.scoreY, 46 * f, u.recX - u.scoreX - 12);
    fitLeft(String(best), u.recX, u.recY, 30 * f, u.coinsX - (u.coinsW || 132) / 2 - u.recX - 10);

    // Монеты за эту игру (плашка справа, «подпрыгивает» при пополнении)
    const bt = (now - coinsBumpAt) / 300;
    const bump = bt >= 0 && bt < 1 ? 1 + 0.15 * Math.sin(bt * Math.PI) : 1;
    ctx.save();
    ctx.translate(u.coinsX, u.coinsY);
    ctx.scale(bump, bump);
    const pw = u.coinsW || 132; // ширина плашки; число ужимается, чтобы не выходить за рамку
    woodPanel(ctx, -pw / 2, -28, pw, 56, { r: 22 });
    drawCoin(-pw / 2 + 28, 0, 18);
    const textL = -pw / 2 + 52;
    const textR = pw / 2 - 14;
    drawFittedText(String(displayedGameCoins(now)), (textL + textR) / 2, 2, 30, textR - textL, TEXT_COLOR, false);
    ctx.restore();
  }

  // Колонка справа от ящика: следующие три броска сверху вниз (первый — ближайший)
  function drawNext() {
    const b = L.next;
    woodPanel(ctx, b.x, b.y, b.w, b.h, { r: 18 });
    const SLOT_R = L.next.slot; // размер первого значка; следующие — меньше и прозрачнее
    if (L.next.compact) {
      // Узкая полоска над ящиком: «Дальше» и три предмета в строку
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = TEXT_COLOR;
      ctx.font = `800 22px ${FONT}`;
      ctx.fillText('Дальше', b.x + 18, b.y + b.h / 2);
      queue.slice(0, 3).forEach((lvl, i) => {
        ctx.globalAlpha = NEXT_ALPHA[i];
        drawFruit(lvl, b.x + 150 + i * 64, b.y + b.h / 2, (SLOT_R * NEXT_SCALE ** i) / info(lvl).radius);
      });
    } else if (L.next.row) {
      // Широкий экран: подпись сверху, три предмета в строку слева направо
      drawFittedText('Дальше', b.x + b.w / 2, b.y + 30, 26, b.w - 20, TEXT_COLOR, false);
      queue.slice(0, 3).forEach((lvl, i) => {
        ctx.globalAlpha = NEXT_ALPHA[i];
        drawFruit(lvl, b.x + b.w * (i + 0.5) / 3, b.y + 104, (SLOT_R * NEXT_SCALE ** i) / info(lvl).radius);
      });
    } else {
      drawFittedText('Дальше', b.x + b.w / 2, b.y + 22, 19, b.w - 10, TEXT_COLOR, false);
      queue.slice(0, 3).forEach((lvl, i) => {
        ctx.globalAlpha = NEXT_ALPHA[i];
        drawFruit(lvl, b.x + b.w / 2, b.y + 64 + i * 46, (SLOT_R * NEXT_SCALE ** i) / info(lvl).radius);
      });
    }
    ctx.globalAlpha = 1;
  }

  // sq — сплющивание (доля), ang — направление удара.
  // Сжимаем вдоль направления удара и чуть растягиваем поперёк.
  // rot — поворот предмета (угол физического тела): предметы катятся и крутятся
  function drawFruit(level, x, y, k, sq = 0, ang = 0, rot = 0, body = null) {
    const lv = info(level);
    const r = lv.radius * k;
    ctx.save();
    ctx.translate(x, y);
    // «Желе»: удар (sq), мягкое покачивание поперёк (sq2), придавливание сверху (press)
    // и вытягивание в полёте. Всё вместе — не больше JELLY.max
    let sq2 = 0;
    let press = 0;
    let st = 0;
    let stAng = 0;
    if (body) {
      sq2 = body.sq2 || 0;
      press = body.press || 0;
      const v = Math.hypot(body.velocity.x, body.velocity.y);
      st = Math.min(JELLY.max * 0.5, Math.max(0, v - 4) * JELLY.stretch);
      stAng = Math.atan2(body.velocity.y, body.velocity.x);
    }
    const total = Math.abs(sq) + Math.abs(sq2) + press + st;
    const lim = total > JELLY.max ? JELLY.max / total : 1;
    if (press) {
      // Придавленный — ниже и шире, низ остаётся на месте
      const p = press * lim;
      ctx.translate(0, p * r);
      ctx.scale(1 + p * 0.8, 1 - p);
    }
    if (st) {
      // В полёте — чуть вытянут вдоль движения
      const s2 = st * lim;
      ctx.rotate(stAng);
      ctx.scale(1 + s2, 1 - s2 * 0.8);
      ctx.rotate(-stAng);
    }
    if (sq) {
      ctx.rotate(ang);
      ctx.scale(1 - sq * lim, 1 + sq * lim * 0.8);
      ctx.rotate(-ang);
    }
    if (sq2) {
      ctx.rotate(ang + Math.PI / 2);
      ctx.scale(1 - sq2 * lim, 1 + sq2 * lim * 0.8);
      ctx.rotate(-ang - Math.PI / 2);
    }
    // Есть картинка — рисуем её по размеру круга предмета
    const sp = sprites[level];
    if (sp) {
      // Картинка подготовлена под радиус уровня; k — доп. масштаб (появление, превью, полёт)
      const sc = k / DETAIL;
      if (rot) ctx.rotate(rot);
      ctx.drawImage(sp.canvas, -sp.cx * sc, -sp.cy * sc, sp.canvas.width * sc, sp.canvas.height * sc);
      ctx.restore();
      return;
    }
    // Тело
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = lv.color;
    ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.08);
    ctx.strokeStyle = level === levels.length - 1 ? '#b8860b' : isStone(level) ? '#5c5c5c' : 'rgba(0, 0, 0, 0.25)';
    ctx.stroke();
    // У камня — тёмные крапинки, чтобы его было видно сразу
    if (isStone(level)) {
      ctx.fillStyle = 'rgba(60, 60, 60, 0.45)';
      for (const [dx, dy, rr] of [[0.35, 0.2, 0.14], [-0.25, 0.4, 0.1], [0.1, -0.45, 0.09], [-0.45, -0.05, 0.08]]) {
        ctx.beginPath();
        ctx.arc(dx * r, dy * r, rr * r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Блик
    ctx.beginPath();
    ctx.arc(-r * 0.35, -r * 0.4, r * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fill();
    // Подпись — подгоняем размер шрифта под ширину круга
    drawFittedText(lv.name, 0, 0, Math.max(10, r * 0.42), r * 1.8, TEXT_COLOR, true);
    ctx.restore();
  }

  // Текст, уменьшающийся до maxW; outline — белая обводка для читаемости
  function drawFittedText(text, x, y, size, maxW, color, outline) {
    ctx.font = `800 ${size}px ${FONT}`;
    const w = ctx.measureText(text).width;
    if (w > maxW) {
      size = Math.max(8, (size * maxW) / w);
      ctx.font = `800 ${size}px ${FONT}`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (outline) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.28;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function drawCoin(x, y, r) {
    r *= 1.1;
    if (coinImage.naturalWidth) {
      ctx.drawImage(coinImage, x - r, y - r, 2 * r, 2 * r);
      return;
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffc928';
    ctx.fill();
    ctx.lineWidth = r * 0.18;
    ctx.strokeStyle = '#b8860b';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.58, 0, Math.PI * 2);
    ctx.lineWidth = r * 0.12;
    ctx.strokeStyle = 'rgba(184, 134, 11, 0.6)';
    ctx.stroke();
  }

  function currentBasket() {
    return BASKETS.find((b) => b.id === profile.wear.basket) || BASKETS[0];
  }

  const basketArt = new Map();
  for (const skin of BASKETS) {
    if (!skin.art) continue;
    const image = new Image();
    image.src = skin.art.src;
    basketArt.set(skin.id, image);
  }

  // Тень лежит на земле под внешним краем переднего бортика.
  function drawBasketShadow(skin) {
    const left = innerLeft(BOX.bottom);
    const right = innerRight(BOX.bottom);
    const art = skin.art;
    let width = right - left + 2 * BOX.wall;
    let baseY = BOX.bottom + BOX.wall * 1.9 - 2;
    let centerX = (left + right) / 2;
    if (art && basketArt.get(skin.id)?.naturalWidth) {
      const artScale = (right - left) / (art.right - art.left);
      width = art.width * artScale;
      baseY = BOX.bottom + (art.height - art.lipY) * artScale;
      centerX = left + (art.width / 2 - art.left) * artScale;
    }

    // Каждый край выходит из своего угла бортика, как на разметке.
    const leftY = baseY - width * 0.063;
    const rightY = baseY - width * 0.12;
    const endY = Math.min(baseY + width * 0.25, (H - L.oy) / L.k);
    if (endY <= baseY) return;

    const shadowShift = width * 0.012;
    const leftX = centerX - width / 2 - shadowShift;
    const rightX = centerX + width / 2 - shadowShift;
    ctx.save();
    const shadow = ctx.createLinearGradient(0, rightY, 0, endY);
    const baseStop = (baseY - rightY) / (endY - rightY);
    shadow.addColorStop(0, 'rgba(35, 32, 15, 0.045)');
    shadow.addColorStop(baseStop, 'rgba(35, 32, 15, 0.045)');
    shadow.addColorStop(baseStop + (1 - baseStop) * 0.8, 'rgba(35, 32, 15, 0.021)');
    shadow.addColorStop(1, 'rgba(35, 32, 15, 0)');
    ctx.fillStyle = shadow;

    // Полупрозрачные скруглённые слои постепенно набирают плотность от края к середине.
    const feather = Math.min(12, width * 0.035);
    const layers = 12;
    for (let i = 0; i < layers; i++) {
      const inset = feather * (2 * i / (layers - 1) - 1);
      roundPoly(ctx, [
        [leftX + inset, leftY],
        [rightX - inset, rightY],
        [rightX + (endY - rightY) * 0.91 - inset, endY],
        [leftX + (endY - leftY) * 0.79 + inset, endY],
      ], width * 0.04);
      ctx.fill();
    }
    ctx.restore();
  }

  // Верхняя грань переднего бортика совпадает с физическим дном.
  // Задник рисуется под овощами, бортик — отдельным слоем поверх них.
  function drawBasketArt(g, skin, edgeL, edgeR, bottom, front) {
    const image = basketArt.get(skin.id);
    if (!image?.naturalWidth) return false;
    const { left, right, lipY } = skin.art;
    const artScale = (edgeR(bottom) - edgeL(bottom)) / (right - left);
    const x = edgeL(bottom) - left * artScale;
    const width = image.naturalWidth * artScale;
    if (front) {
      const height = image.naturalHeight - lipY;
      g.drawImage(image, 0, lipY, image.naturalWidth, height, x, bottom, width, height * artScale);
    } else {
      const height = lipY * artScale;
      g.drawImage(image, 0, 0, image.naturalWidth, lipY, x, bottom - height, width, height);
    }
    return true;
  }


  // Передняя часть: две стойки по краям и широкая доска-дно, с обводкой и деталями
  // Задняя стенка (с текстурой из картинки, если она есть у корзинки и уже загрузилась)
  function crateBack(g, skin, edgeL, edgeR, top, bottom) {
    if (drawBasketArt(g, skin, edgeL, edgeR, bottom, false)) return;
    paintCrateBack(g, skin, edgeL, edgeR, top, bottom, crateTexture(skin));
  }
  function paintCrateFront(g, skin, edgeL, edgeR, top, bottom, t) {
    if (drawBasketArt(g, skin, edgeL, edgeR, bottom, true)) return;
    const c = skin.crate;
    const tex = crateTexture(skin); // текстура из картинки или null — тогда градиент и прожилки кодом
    const ow = Math.max(1.5, OUTLINE || 2.5); // толщина обводки — как у овощей
    // Стойка толще физической стенки (наружу) — «пухлая», как овощи; у золотой ещё толще — под камни
    const T = t * (c.kind === 'gold' ? 2.9 : 1.8);
    const rad = c.kind === 'metal' || c.kind === 'candy' ? T * 0.5 : T * 0.35;
    const yTop = top - 12;
    const yBot = bottom + t * 0.5;
    if (c.kind === 'gold') {
      // Золотая — из массивных блоков с камнями (своя отрисовка)
      const bh = t * 3;
      for (const side of [-1, 1]) goldPost(g, side < 0 ? edgeL : edgeR, side, T, yTop, bottom + bh * 0.5, ow);
      goldBase(g, edgeL(bottom) - T - 6, edgeR(bottom) + T + 6, bottom - 2, bh, T, ow);
      return;
    }
    for (const side of [-1, 1]) {
      const edge = side < 0 ? edgeL : edgeR;
      const pts = [
        [edge(yTop) + side * T, yTop],
        [edge(yTop), yTop],
        [edge(yBot), yBot],
        [edge(yBot) + side * T, yBot],
      ];
      roundPoly(g, pts, rad);
      // Объём поперёк стойки: снаружи светлее, к ящику темнее
      // Градиент поперёк стойки, ровно вдоль её наклона: полосы идут параллельно краю
      const ym = (top + bottom) / 2;
      const ux = edge(yBot) - edge(yTop);
      const uy = yBot - yTop;
      const ul = Math.hypot(ux, uy);
      const nx = (uy / ul) * side; // нормаль к оси стойки, наружу
      const ny = (-ux / ul) * side;
      const wPerp = T * Math.abs(uy / ul); // толщина стойки поперёк наклона
      const gr = g.createLinearGradient(edge(ym) + nx * wPerp, ym + ny * wPerp, edge(ym), ym);
      if (c.kind === 'gold') {
        // Металлический перелив: светлых полос две
        gr.addColorStop(0, c.mid);
        gr.addColorStop(0.2, c.shine);
        gr.addColorStop(0.45, c.mid);
        gr.addColorStop(0.7, c.light);
        gr.addColorStop(1, c.dark);
      } else {
        gr.addColorStop(0, c.mid);
        gr.addColorStop(0.3, c.light);
        gr.addColorStop(0.65, c.mid);
        gr.addColorStop(1, c.dark);
      }
      g.fillStyle = gr;
      g.fill();
      g.save();
      g.clip();
      if (tex) {
        // Стойка из текстуры, сверху — градиент для объёма (светлее снаружи, темнее к ящику)
        const slope = (edge(yBot) - edge(yTop)) / (yBot - yTop); // узор наклонён вместе со стойкой
        g.fillStyle = texPattern(g, tex.post, T * 1.15, edge(yTop) + (side < 0 ? -T * 1.075 : -T * 0.075), yTop, slope);
        g.fill();
        g.globalAlpha = 0.35;
        g.fillStyle = gr;
        g.fill();
        g.globalAlpha = 1;
      } else {
        // Ось стойки посередине её толщины; «наружу» — в сторону side
        const ax = edge(yTop) + (side * T) / 2;
        const bx = edge(yBot) + (side * T) / 2;
        crateDecor(g, c, ax, yTop, bx, yBot, T, side, 0);
      }
      g.restore();
      roundPoly(g, pts, rad);
      crateStroke(g, ow);
      // Гвоздики / заклёпки
      const nails = c.kind === 'metal' ? [0.02, 0.35, 0.68] : c.kind === 'wood' ? [0.02] : [];
      for (const f of nails) {
        const y = top + 8 + (bottom - top) * f;
        crateNail(g, edge(y) + side * T * 0.5, y, T * 0.14, c);
      }
    }
    // Дно — широкая доска поверх стоек
    const bh = t * (c.kind === 'gold' ? 2.6 : 1.9);
    const x0 = edgeL(bottom) - T - 6;
    const x1 = edgeR(bottom) + T + 6;
    const y0 = bottom - 2;
    const pts = [[x0, y0], [x1, y0], [x1, y0 + bh], [x0, y0 + bh]];
    roundPoly(g, pts, bh * 0.4);
    const gb = g.createLinearGradient(0, y0, 0, y0 + bh);
    if (c.kind === 'gold') {
      gb.addColorStop(0, c.shine);
      gb.addColorStop(0.35, c.mid);
      gb.addColorStop(0.6, c.light);
      gb.addColorStop(1, c.dark);
    } else {
      gb.addColorStop(0, c.light);
      gb.addColorStop(0.55, c.mid);
      gb.addColorStop(1, c.dark);
    }
    g.fillStyle = gb;
    g.fill();
    g.save();
    g.clip();
    if (tex) {
      g.fillStyle = texPattern(g, tex.plank, bh, x0, y0);
      g.fill();
      g.globalAlpha = 0.3;
      g.fillStyle = gb;
      g.fill();
      g.globalAlpha = 1;
    } else crateDecor(g, c, x0, y0 + bh / 2, x1, y0 + bh / 2, bh, 0, -1);
    g.restore();
    roundPoly(g, pts, bh * 0.4);
    crateStroke(g, ow);
    if (c.kind !== 'wicker' && c.kind !== 'candy' && c.kind !== 'gold') {
      crateNail(g, x0 + T * 0.55 + 6, y0 + bh * 0.5, T * 0.14, c);
      crateNail(g, x1 - T * 0.55 - 6, y0 + bh * 0.5, T * 0.14, c);
    }
  }

  // ---------- Золотая корзинка: массивные золотые блоки, тёмные швы, купола-самоцветы ----------
  const GOLD = { shine: '#fff3b0', light: '#ffd84a', mid: '#f0a91a', dark: '#a86400', deep: '#5e3500', seam: '#0f3340' };
  // Массивный блок со скосом: светлый скос сверху-слева, тёмный снизу-справа, выпуклая лицевая грань
  function goldBlock(g, x, y, w, h, ow, stud) {
    const b = Math.min(w, h) * 0.17; // ширина скоса
    rrect(g, x, y, w, h, b * 1.1);
    const gs = g.createLinearGradient(x, y, x + w, y + h);
    gs.addColorStop(0, GOLD.shine);
    gs.addColorStop(0.45, GOLD.mid);
    gs.addColorStop(1, GOLD.deep);
    g.fillStyle = gs;
    g.fill();
    crateStroke(g, ow);
    // Лицевая грань
    const fx = x + b;
    const fy = y + b;
    const fw = w - b * 2;
    const fh = h - b * 2;
    rrect(g, fx, fy, fw, fh, b * 0.6);
    const gf = g.createLinearGradient(fx, fy, fx + fw * 0.4, fy + fh);
    gf.addColorStop(0, GOLD.light);
    gf.addColorStop(0.5, GOLD.mid);
    gf.addColorStop(1, GOLD.dark);
    g.fillStyle = gf;
    g.fill();
    g.lineWidth = Math.max(0.8, ow * 0.45);
    g.strokeStyle = 'rgba(70, 35, 0, 0.7)';
    g.stroke();
    // Отблеск на лицевой грани — короткая светлая полоска в верхнем углу
    g.beginPath();
    g.moveTo(fx + fw * 0.15, fy + fh * 0.2);
    g.lineTo(fx + fw * 0.15, fy + fh * 0.2 + Math.min(fh * 0.35, fw));
    g.lineWidth = Math.max(1, Math.min(fw, fh) * 0.09);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255, 250, 220, 0.8)';
    g.stroke();
    if (stud) goldStud(g, x + w / 2, y + h / 2, Math.min(w, h) * 0.2, ow);
  }
  // Заклёпка-полусфера
  function goldStud(g, x, y, r, ow) {
    const rg = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    rg.addColorStop(0, '#fffbe0');
    rg.addColorStop(0.5, GOLD.light);
    rg.addColorStop(1, GOLD.dark);
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = rg;
    g.fill();
    crateStroke(g, Math.max(0.8, ow * 0.55));
  }
  // Ромбовидный голубой алмаз: четыре грани разной яркости (свет сверху слева), площадка, блик
  const DIAMOND = ['#f2fbff', '#a6e4ff', '#4fb6ef', '#1c74b8', '#0c4377'];
  function blueDiamond(g, x, y, w, h, ow) {
    const T = [x, y - h / 2];
    const R = [x + w / 2, y];
    const B = [x, y + h / 2];
    const Lp = [x - w / 2, y];
    const k = 0.45; // размер площадки
    const t = [x, y - (h / 2) * k];
    const r = [x + (w / 2) * k, y];
    const b = [x, y + (h / 2) * k];
    const l = [x - (w / 2) * k, y];
    const face = (pts, col) => {
      g.beginPath();
      pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.closePath();
      g.fillStyle = col;
      g.fill();
    };
    // Грани между площадкой и краем
    face([T, R, r, t], DIAMOND[2]);
    face([R, B, b, r], DIAMOND[4]);
    face([B, Lp, l, b], DIAMOND[3]);
    face([Lp, T, t, l], DIAMOND[1]);
    // Площадка
    const gt = g.createLinearGradient(l[0], t[1], r[0], b[1]);
    gt.addColorStop(0, DIAMOND[0]);
    gt.addColorStop(1, DIAMOND[2]);
    face([t, r, b, l], gt);
    // Рёбра граней
    g.lineWidth = Math.max(0.6, w * 0.035);
    g.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    g.beginPath();
    for (const [P, q] of [[T, t], [R, r], [B, b], [Lp, l]]) {
      g.moveTo(P[0], P[1]);
      g.lineTo(q[0], q[1]);
    }
    g.stroke();
    // Блик
    g.beginPath();
    g.ellipse(x - w * 0.1, y - h * 0.12, w * 0.07, h * 0.05, -0.6, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.95)';
    g.fill();
    // Обводка
    g.beginPath();
    [T, R, B, Lp].forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
    crateStroke(g, Math.max(0.8, ow * 0.6));
  }
  // Золотой градиент поперёк детали (от «внешнего» края a к «внутреннему» b)
  function goldAcross(g, ax, ay, bx, by) {
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, GOLD.mid);
    gr.addColorStop(0.2, GOLD.shine);
    gr.addColorStop(0.45, GOLD.mid);
    gr.addColorStop(0.7, GOLD.light);
    gr.addColorStop(1, GOLD.dark);
    return gr;
  }
  // Стойка: золотая основа с переливом, на ней блоки — длинные с алмазом, короткие с заклёпкой.
  // Всё строго в пределах стойки
  function goldPost(g, edge, side, T, yTop, yBot, ow) {
    const ax = edge(yTop) + (side * T) / 2;
    const bx = edge(yBot) + (side * T) / 2;
    const len = Math.hypot(bx - ax, yBot - yTop);
    g.save();
    g.translate(ax, yTop);
    g.rotate(-Math.atan2(bx - ax, yBot - yTop)); // теперь стойка идёт строго вниз по оси y
    const gap = Math.max(2, T * 0.08);
    rrect(g, -T / 2, 0, T, len, T * 0.2);
    g.fillStyle = goldAcross(g, (side * T) / 2, 0, (-side * T) / 2, 0);
    g.fill();
    crateStroke(g, ow);
    const bw = T - gap * 2;
    let y = gap;
    let i = 0;
    while (y < len - T * 0.5) {
      const long = i % 2 === 0;
      const h = Math.min(long ? T * 2 : T * 0.8, len - y - gap);
      if (h < T * 0.4) break;
      goldBlock(g, -T / 2 + gap, y, bw, h - gap, ow, !long);
      if (long) blueDiamond(g, 0, y + (h - gap) / 2, bw * 0.62, (h - gap) * 0.62, ow);
      y += h;
      i++;
    }
    g.restore();
  }
  // Дно: золотая основа, блоки с заклёпками, по краям и в центре — блоки с алмазами. Всё в пределах дна
  function goldBase(g, x0, x1, y0, bh, T, ow) {
    const gap = Math.max(2, bh * 0.08);
    rrect(g, x0, y0, x1 - x0, bh, bh * 0.25);
    g.fillStyle = goldAcross(g, 0, y0, 0, y0 + bh);
    g.fill();
    crateStroke(g, ow);
    const ih = bh - gap * 2;
    const cw = T; // угловой блок — по ширине стойки
    const cx = (x0 + x1) / 2;
    const midW = bh * 1.4;
    const fill = (a, b) => {
      const n = Math.max(1, Math.round((b - a) / (bh * 1.5)));
      const w = (b - a) / n;
      for (let i = 0; i < n; i++) goldBlock(g, a + i * w + gap / 2, y0 + gap, w - gap, ih, ow, true);
    };
    fill(x0 + gap + cw, cx - midW / 2 - gap / 2);
    fill(cx + midW / 2 + gap / 2, x1 - gap - cw);
    for (const [bx, w] of [[x0 + gap, cw], [cx - midW / 2, midW], [x1 - gap - cw, cw]]) {
      goldBlock(g, bx, y0 + gap, w, ih, ow, false);
      blueDiamond(g, bx + w / 2, y0 + gap + ih / 2, ih * 0.75, ih * 0.62, ow);
    }
  }

  function drawBox() {
    paintCrateFront(ctx, currentBasket(), innerLeft, innerRight, BOX.top, BOX.bottom, BOX.wall);
  }
  // Миниатюра корзинки для магазина и рюкзака
  function basketThumb(skin) {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    c.className = 'fm-thumb';
    const g = c.getContext('2d');
    if (skin.art) {
      // Готовая уменьшенная копия (art/basket/ui/) — ровная, без «крошки» от сжатия большой картинки
      const img = document.createElement('img');
      img.className = 'fm-thumb fm-thumb-basket';
      img.alt = '';
      img.src = new URL(`./${skin.art.src.replace('art/basket/', 'art/basket/ui/')}`, import.meta.url).href;
      return img;
    }
    const eL = (y) => 18 + (y - 22) * (6 / 58);
    const eR = (y) => 78 - (y - 22) * (6 / 58);
    // Рисуем в масштабе игры и уменьшаем, чтобы доски и обводка были в тех же пропорциях
    const sc = 0.2;
    g.scale(sc, sc);
    const L2 = (y) => eL(y * sc) / sc;
    const R2 = (y) => eR(y * sc) / sc;
    crateBack(g, skin, L2, R2, 22 / sc, 80 / sc);
    paintCrateFront(g, skin, L2, R2, 22 / sc, 80 / sc, 16);
    return c;
  }

  function drawOverflowLine(now) {
    const remaining = OVERFLOW_TIME_MS - overTimer;
    const danger = overTimer > 0 && remaining > 0 && overTimer >= countdownStartMs;
    const blink = danger && !reduceMotion.matches ? 0.5 + 0.5 * Math.sin(now / 80) : 1;
    ctx.save();
    ctx.globalAlpha = danger ? 0.55 + 0.4 * blink : 0.62;
    ctx.strokeStyle = danger ? '#ff2929' : '#e32323';
    ctx.lineWidth = danger ? 5 : 3.5;
    ctx.lineCap = 'round';
    ctx.setLineDash([11, 9]);
    ctx.beginPath();
    ctx.moveTo(innerLeft(LINE_Y), LINE_Y);
    ctx.lineTo(innerRight(LINE_Y), LINE_Y);
    ctx.stroke();
    ctx.restore();
    if (danger && !rescue) {
      const center = (BOX.left + BOX.right) / 2;
      const y = (BOX.top + BOX.bottom) / 2;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 82px ${FONT}`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#551c17';
      const seconds = String(Math.ceil(remaining / 1000));
      ctx.strokeText(seconds, center, y);
      ctx.fillStyle = '#ff4138';
      ctx.fillText(seconds, center, y);
      ctx.restore();
    }
  }

  function drawBrokenStone(effect) {
    drawFruit(effect.level, 0, 0, effect.r / info(effect.level).radius, 0, 0, effect.angle);
  }

  function drawMergeEffects(now) {
    ctx.save();
    for (let i = stoneBreaks.length - 1; i >= 0; i--) {
      const effect = stoneBreaks[i];
      const age = now - effect.now;
      if (age >= STONE_BREAK_MS) stoneBreaks.splice(i, 1);
      else if (age >= 0) drawStoneBreak(ctx, effect, age, drawBrokenStone, reduceMotion.matches);
    }
    // Мягкая вспышка: светлый круг расширяется и тает
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      const t = (now - f.t0) / 380;
      if (t >= 1) { flashes.splice(i, 1); continue; }
      if (t < 0) continue;
      const e = easeOut(t);
      const rr = f.r * (0.9 + 0.6 * e);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rr);
      g.addColorStop(0, `rgba(255, 255, 235, ${0.55 * (1 - t)})`);
      g.addColorStop(1, 'rgba(255, 255, 235, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, rr, 0, Math.PI * 2);
      ctx.fill();
      // Ударная волна — тонкое кольцо до границы взрыва
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.7 * (1 - t)})`;
      ctx.lineWidth = 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * (1 + (MERGE_BLAST.radiusMul - 1) * e), 0, Math.PI * 2);
      ctx.stroke();
      // Комбо: дополнительные цветные кольца, их больше с каждым шагом цепочки
      for (let k = 1; k < (f.combo || 1); k++) {
        const tk = Math.max(0, t - k * 0.08);
        if (tk <= 0) continue;
        const ek = easeOut(Math.min(1, tk));
        ctx.strokeStyle = f.gold ? `hsla(${44 + (k % 2) * 8}, 100%, ${55 + (k % 3) * 8}%, ${0.9 * (1 - tk)})` : `hsla(${(f.hue + k * 55) % 360}, 95%, 62%, ${0.8 * (1 - tk)})`;
        ctx.lineWidth = 5 * (1 - tk) + 1.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.8 + (MERGE_BLAST.radiusMul * (0.6 + k * 0.15)) * ek), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Частицы: разлетаются, чуть падают и тают
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      const age = now - p.t0;
      if (age >= p.life) { particles.splice(i, 1); continue; }
      if (age < 0) continue; // ещё не вылетела
      const s = age / 1000;
      const t = age / p.life;
      const x = p.x + p.vx * s;
      const y = p.y + p.vy * s + 0.5 * 160 * s * s;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      if (p.star) {
        // Четырёхлучевая искра, слегка вращается
        const R = p.size * 1.8 * (1 - 0.4 * t);
        const a0 = age * 0.006;
        for (let k = 0; k < 8; k++) {
          const a = a0 + (k / 8) * Math.PI * 2;
          const rr = k % 2 ? R * 0.35 : R;
          if (k) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
          else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.closePath();
      } else {
        ctx.arc(x, y, p.size * (1 - 0.5 * t), 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  function orderFruitDimensions(level, size) {
    const sprite = orderSprites[level];
    if (!sprite) return { w: size, h: size };
    const scale = size / Math.max(sprite.naturalWidth, sprite.naturalHeight);
    return { w: sprite.naturalWidth * scale, h: sprite.naturalHeight * scale };
  }

  function drawOrderFruit(level, x, y, size) {
    // В карточках берём исходный SVG, чтобы не увеличивать растр для физики.
    const sprite = orderSprites[level];
    if (!sprite) {
      drawFruit(level, x, y, size / (2 * levels[level].radius));
      return;
    }
    const { w, h } = orderFruitDimensions(level, size);
    ctx.drawImage(sprite, x - w / 2, y - h / 2, w, h);
  }

  function drawOrderFruitSlot(level, x, y, size, available, landed) {
    ctx.save();
    if (!landed) {
      ctx.globalAlpha *= 0.68;
      if (!available) ctx.filter = 'grayscale(60%)';
    }
    drawOrderFruit(level, x, y, size);
    ctx.restore();
  }

  // Заказчики спецзаказов — в золотой рамке, как VIP-аватарки
  const isVipCustomer = (who) => !!who && SPECIAL_CUSTOMERS.some((c) => c.id === who.id);
  // Приветствие: заказчик появился (новый bornAt) — когда карточка прилетела, справа от имени облачко на пару секунд
  const GREET_MS = 2600;
  const GREET_DELAY_MS = 600;   // после прилёта карточки (он длится 550 мс)
  // Правый край имени на карточке (имя рисуется по центру, шрифт 22, не шире maxW)
  function nameRight(name, cx, maxW) {
    ctx.font = `800 22px ${FONT}`;
    return cx + Math.min(ctx.measureText(name).width, maxW) / 2;
  }
  function drawGreeting(holder, now, x, y, delay = GREET_DELAY_MS, dur = GREET_MS) {
    if (holder.greetFor !== holder.bornAt) {
      holder.greetFor = holder.bornAt;
      holder.greet = ORDER_GREETINGS[Math.floor(Math.random() * ORDER_GREETINGS.length)];
    }
    const age = now - holder.bornAt - delay;
    if (!holder.greet || age < 0 || age > dur) return;
    const a = Math.min(1, age / 200) * Math.min(1, (dur - age) / 350);
    const pop = reduceMotion.matches ? 1 : 0.85 + 0.15 * Math.min(1, age / 200);
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.font = `800 15px ${FONT}`;
    const w = ctx.measureText(holder.greet).width + 22;
    const h = 28;
    const bx = x + 8;
    ctx.translate(bx, y);
    ctx.scale(pop, pop);                 // чуть «выпрыгивает» от имени
    roundRect(0, -h / 2, w, h, 14);
    ctx.fillStyle = '#fff1cf';           // кремовый, как середина карточек
    ctx.shadowColor = 'rgba(60, 30, 5, 0.3)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#9a6332';         // коричневая обводка, как дерево
    ctx.stroke();
    ctx.fillStyle = '#5a3d22';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(holder.greet, 11, 1);
    ctx.restore();
  }
  // «Спасибо» — поверх карточек, на месте имени; карточка тем временем улетает
  const THANKS_MS = 1400;
  function drawThanks(now) {
    for (const [index, t] of thanks) {
      if (now - t.bornAt > THANKS_MS) {
        thanks.delete(index);
        continue;
      }
      const c = index === null ? L.special : L.cards[index];
      if (c) drawGreeting(t, now, nameRight(t.who.name, c.x + c.w / 2, c.w * 0.54), c.y + 22, 0, THANKS_MS);
    }
  }
  function drawOrderPortrait(who, x, y, size) {
    paintPortrait(ctx, portraitImages.get(who.id), x, y, size + 3, undefined, '', undefined, true, isVipCustomer(who));
  }

  function orderRewardMetrics(reward, card, fertilizer) {
    const text = '+' + reward;
    const coinR = 11.5;
    const textSize = 23;
    const gap = 5;
    const sidePadding = 13;
    ctx.font = `800 ${textSize}px ${FONT}`;
    const itemText = '+' + fertilizer;
    const itemSize = 24;
    const itemGap = 12;
    const itemTextW = fertilizer ? ctx.measureText(itemText).width : 0;
    const itemW = fertilizer ? itemGap + itemSize + gap + itemTextW : 0;
    const textW = Math.min(ctx.measureText(text).width, card.w - 2 * (coinR + sidePadding) - gap - itemW);
    const groupW = 2 * coinR + gap + textW + itemW;
    return {
      text, textSize, textW, coinR, coinX: -groupW / 2 + coinR,
      itemX: groupW / 2 - itemTextW - gap - itemSize / 2,
      itemText, itemSize, itemTextW, gap, w: Math.ceil(groupW + 2 * sidePadding),
    };
  }

  function drawOrderReward(reward, card, palette = { inner: '#fff0c6' }, fertilizer = 0) {
    const { text, textSize, textW, coinR, coinX, itemX, itemText, itemSize, itemTextW, gap, w } =
      orderRewardMetrics(reward, card, fertilizer);
    const h = ORDER_REWARD_HEIGHT;
    const y = card.h / 2 - ORDER_REWARD_CENTER_INSET;
    woodPanel(ctx, -w / 2, y - h / 2, w, h, {
      r: h / 2,
      ...palette,
    });
    drawCoin(coinX, y, coinR);
    drawFittedText(text, coinX + coinR + gap + textW / 2, y, textSize, textW, TEXT_COLOR, false);
    if (fertilizer) {
      const icon = toolImages.fertilize[0];
      if (icon.naturalWidth) ctx.drawImage(icon, itemX - itemSize / 2, y - itemSize / 2, itemSize, itemSize);
      drawFittedText(itemText, itemX + itemSize / 2 + gap + itemTextW / 2, y, textSize, itemTextW, TEXT_COLOR, false);
    }
  }

  function drawOrderCheck(x, y) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x - 2, y + 4);
    ctx.lineTo(x + 6, y - 5);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2e7d32';
    ctx.stroke();
    ctx.restore();
  }

  function transformOrderCard(card, now, bornAt, exitAt, shake, pulse) {
    const cx = card.x + card.w / 2 + shake;
    const cy = card.y + card.h / 2;
    ctx.translate(cx, cy);
    if (reduceMotion.matches) return;

    const travel = card.x + card.w + card.h / 2;
    const hitAge = now - exitAt;
    if (hitAge >= 0) {
      const hold = 120;
      const hit = Math.min(1, hitAge / hold);
      const bump = 1 + 0.06 * Math.sin(Math.PI * hit);
      const exit = Math.min(1, Math.max(0, hitAge - hold) / (COIN_FLIGHT_MS - hold));
      const slide = exit ** 2;
      ctx.translate(-travel * slide, 18 * slide);
      ctx.rotate(-0.54 * slide);
      ctx.scale(bump * (1 + 0.25 * slide), bump * (1 - 0.54 * slide));
      return;
    }

    const entry = Math.min(1, Math.max(0, now - bornAt) / 550);
    const remaining = (1 - entry) ** 3;
    const sway = Math.sin(Math.PI * entry);
    ctx.translate(-travel * remaining + 8 * sway * entry ** 3, -10 * sway);
    ctx.rotate(-0.42 * remaining);
    ctx.scale(pulse * (1 - 0.24 * remaining), pulse * (1 - 0.47 * remaining));
  }

  function drawOrders(now, present) {
    orders.forEach((currentOrder, i) => {
      const delivery = orderDeliveries.get(i);
      const o = delivery?.order ?? currentOrder;
      const c = L.cards[i];
      const left = o.waitLeft;
      const cooling = left > 0;
      const wanted = fixedOrderLevel(o);
      const preview = !cooling && o.level === null && wanted !== null;
      if (o.level === null && !cooling && !preview) return;
      const level = preview ? wanted : o.level;
      const who = preview && !o.opening ? CUSTOMERS.find(({ id }) => id === ORDER_CUSTOMER_IDS[o.stage]) : o.who;
      if (preview && o.bornAt < 0) o.bornAt = now;
      // Перезарядка закончилась — карточка с новым заказом «выпрыгивает»
      if (o.cooling && !cooling) {
        o.cooling = false;
        o.bornAt = now;
      }
      const avail = !cooling && !preview && (!!delivery || present.has(o.level)) && !gameOver;
      const age = now - o.bornAt;
      if (age < 0) return; // новая карточка ещё не появилась
      const highlight = avail && !delivery && !reduceMotion.matches ? orderPulsePhase(now) : 0;
      const pulse = 1 + 0.014 * highlight;
      const st = (now - o.shakeAt) / 300;
      const shake = st >= 0 && st < 1 ? Math.sin(st * Math.PI * 6) * 6 * (1 - st) : 0;

      ctx.save();
      transformOrderCard(c, now, o.bornAt, delivery?.coinAt ?? Infinity, shake, pulse);
      ctx.globalAlpha = Math.min(1, age / 200 + 0.3);
      const x0 = -c.w / 2;
      const y0 = -c.h / 2;
      ctx.textBaseline = 'middle';

      // Ожидание нового заказа: таймер, полоска и «Ускорить» за рекламу
      if (cooling) {
        woodPanel(ctx, x0, y0, c.w, c.h - ORDER_FRAME_BOTTOM, { inner: '#ece2d0' });
        drawFittedText('Новый заказ через', 0, y0 + c.h * 0.19, 18, c.w - 32, '#6b5440', false);
        drawFittedText(formatTime(left / 1000), 0, y0 + c.h * 0.40, 32, c.w - 32, TEXT_COLOR, false);
        const done = o.cooldownMs > 0 ? 1 - Math.min(1, left / o.cooldownMs) : 1;
        woodBar(ctx, x0 + 24, y0 + c.h * 0.57, c.w - 48, 12, done);
        if (canSpeedUpOrder(o)) {
          const button = L.replace[i];
          const buttonY = button.y - c.y + y0;
          woodPanel(ctx, -button.w / 2, buttonY, button.w, button.h, {
            r: button.h / 2, inner: '#d0eafa',
          });
          drawFittedText('📺 Ускорить', 0, buttonY + button.h / 2, 17, button.w - 18, '#234965', false);
        }
        ctx.restore();
        return;
      }

      const readyStyle = avail ? {
        inner: READY_ORDER_PALETTE.inner,
        frameHighlight: highlight ? `rgba(90, 220, 90, ${highlight})` : null,
        line: '#438923', // тонкие линии рамки — тёмно-зелёные, без тёмного контура
      } : undefined;
      woodPanel(ctx, x0, y0, c.w, c.h - ORDER_FRAME_BOTTOM, {
        ...readyStyle,
        glow: highlight ? `rgba(129, 222, 56, ${0.72 * highlight})` : null,
        glowBlur: 11,
      });

      const { dx, dy, size } = L.cardIcon;
      const rowY = y0 + dy;
      const portraitX = x0 + c.w * 0.27;
      const fruitX = x0 + dx;
      drawFittedText(who.name, 0, y0 + 22, 22, c.w * 0.54, TEXT_COLOR, false);
      if (avail) drawOrderCheck(x0 + c.w * 0.85, y0 + 22);

      drawOrderPortrait(who, portraitX, rowY, size);
      drawOrderFruitSlot(level, fruitX, rowY, size * 1.08, !!delivery || present.has(level), delivery && now >= delivery.arrivals[0]);
      if (!delivery || now < delivery.coinAt) drawOrderReward(delivery?.reward ?? orderReward(o, level), c, readyStyle);
      // Приветствие — только на широком экране («спасибо» — отдельно, drawThanks)
      if (!delivery && L.land) drawGreeting(o, now, nameRight(who.name, 0, c.w * 0.54), y0 + 22);

      ctx.restore();
    });
  }

  // ---------- Спецзаказ ----------
  // Следующий спецзаказ — через sec секунд игры (быстрее с прокачкой «Доставка»)
  function scheduleSpecial(sec) {
    specialWaitMs = Math.max(1, sec * 1000 * orderCdMul());
    nextSpecialAt = simTime + specialWaitMs;
  }
  // Каждый шаг игры: появиться вовремя и исчезнуть, когда время вышло
  function updateSpecial() {
    if (!gameActive || gameOver) return;
    if (special) {
      if (simTime >= special.endsAt) {
        expiredSpecial = { order: special, exitAt: performance.now() };
        special = null;
        scheduleSpecial(SPECIAL_ORDER.afterFailSec);
      }
      return;
    }
    if (simTime >= nextSpecialAt) spawnSpecial();
  }
  function specialOrderSlots(card, wantedLevels) {
    const size = Math.min(L.cardIcon.size, card.w / 3 - 14);
    const fruitSize = size * 1.08;
    const [firstW, secondW] = wantedLevels.map((level) => orderFruitDimensions(level, fruitSize).w);
    const portraitW = size + 3;
    const gap = (card.w - 2 * WOOD.width - portraitW - firstW - secondW) / 4;
    const portraitLeft = WOOD.width + gap;
    const firstLeft = portraitLeft + portraitW + gap;
    const secondLeft = firstLeft + firstW + gap;
    return {
      y: L.cardIcon.dy,
      size,
      fruitSize,
      portraitX: portraitLeft + portraitW / 2,
      fruitX: [firstLeft + firstW / 2, secondLeft + secondW / 2],
    };
  }

  // Два предмета из уже открытых в этой игре (по возможности разные); награда — ×2 за оба вместе
  function spawnSpecial() {
    const lo = ORDER_MIN_LEVEL;
    const hi = orderMaxLevel();
    const pickLevel = () => lo + Math.floor(Math.random() * (hi - lo + 1));
    const a = pickLevel();
    let b = pickLevel();
    for (let t = 0; t < 5 && b === a && hi > lo; t++) b = pickLevel();
    const lv = [a, b].sort((x, y) => x - y);
    special = {
      levels: lv,
      who: pick(SPECIAL_CUSTOMERS),
      reward: SPECIAL_ORDER.mult * (levels[lv[0]].coins + levels[lv[1]].coins),
      endsAt: simTime + SPECIAL_ORDER.timeSec * 1000,
      bornAt: performance.now(),
      shakeAt: -1e9,
    };
    audio.play('booster');
  }
  // Есть ли в ящике оба нужных предмета (самые верхние); если нет — null
  function specialBodies() {
    const used = new Set();
    const out = [];
    for (const lv of special.levels) {
      const c = fruits().filter((b) => b.isAlive && !b.merging && b.level === lv && !used.has(b));
      if (!c.length) return null;
      const top = c.reduce((t, b) => (b.position.y < t.position.y ? b : t));
      used.add(top);
      out.push(top);
    }
    return out;
  }
  // Сдать спецзаказ: оба предмета улетают в золотую карточку, монеты — сразу за оба
  function deliverSpecial() {
    if (!special || gameOver) return;
    const now = performance.now();
    const bodies = specialBodies();
    if (bodies) markTip('special'); // первый сданный спецзаказ — после него подсказка про удобрение
    if (!bodies) {
      special.shakeAt = now;
      audio.play('soft');
      return;
    }
    const c = L.special;
    const slots = specialOrderSlots(c, special.levels);
    const arrivals = bodies.map((_, i) => now + i * 80 + ORDER_FRUIT_FLIGHT_MS);
    bodies.forEach((b, i) => {
      removeFruit(b);
      addScore(levels[b.level].points, b.position.x, b.position.y);
      const from = toScreen(b.position.x, b.position.y);
      flyers.push({ level: b.level, x0: from.x, y0: from.y, x1: c.x + slots.fruitX[i], y1: c.y + slots.y, t0: arrivals[i] - ORDER_FRUIT_FLIGHT_MS, dur: ORDER_FRUIT_FLIGHT_MS, startSize: b.r * 2 * L.k, endSize: slots.fruitSize });
    });
    const reward = deliveryReward(special.reward);
    let paid = 0;
    bodies.forEach((body, i) => {
      const amount = i === bodies.length - 1 ? reward - paid
        : Math.round(reward * levels[body.level].coins * SPECIAL_ORDER.mult / special.reward);
      paid += amount;
      const point = toScreen(body.position.x, body.position.y);
      showCoinReward(amount, point.x, point.y, now);
    });
    animateOrderDelivery({ ...special, timeLeft: Math.max(0, special.endsAt - simTime) }, null, reward, arrivals);
    const coinAt = orderDeliveries.get(null).coinAt;
    profile.inv.fertilize = (profile.inv.fertilize || 0) + SPECIAL_ORDER.fertilizer;
    saveProfile();
    fertilizerFlights.push({ amount: SPECIAL_ORDER.fertilizer, reward, start: coinAt });
    specialBurstAt = coinAt;
    special = null;
    scheduleSpecial(SPECIAL_ORDER.afterDoneSec);
    saveSession();
  }
  // Золотая карточка спецзаказа: два предмета, общая награда ×2 и таймер
  function drawSpecial(now, present) {
    if (!L.special) return;
    const c = L.special;
    const delivery = orderDeliveries.get(null);
    if (expiredSpecial && now >= expiredSpecial.exitAt + COIN_FLIGHT_MS) expiredSpecial = null;
    const expired = !delivery && !special ? expiredSpecial : null;
    const order = delivery?.order ?? special ?? expired?.order;
    if (!order) return;
    const left = delivery ? order.timeLeft : expired ? 0 : Math.max(0, order.endsAt - simTime);
    const avail = !gameOver && (!!delivery || !!specialBodies());
    const animated = avail && !delivery && !reduceMotion.matches;
    const highlight = animated ? orderPulsePhase(now) : 0;
    const pulse = 1 + 0.02 * highlight;
    const age = now - order.bornAt;
    const st = (now - order.shakeAt) / 300;
    const shake = st >= 0 && st < 1 ? Math.sin(st * Math.PI * 6) * 6 * (1 - st) : 0;
    ctx.save();
    transformOrderCard(c, now, order.bornAt, delivery?.coinAt ?? expired?.exitAt ?? Infinity, shake, pulse);
    if (expired) ctx.globalAlpha *= 1 - Math.max(0, now - expired.exitAt) / COIN_FLIGHT_MS;
    const x0 = -c.w / 2;
    const y0 = -c.h / 2;
    if (animated || (!delivery && !expired && age < 650)) {
      woodFrameSparkles(ctx, x0, y0, c.w, c.h - ORDER_FRAME_BOTTOM, now);
    }
    const specialStyle = {
      ...SPECIAL_ORDER_PALETTE,
      frameHighlight: highlight ? `rgba(255, 242, 34, ${highlight})` : null,
    };
    woodPanel(ctx, x0, y0, c.w, c.h - ORDER_FRAME_BOTTOM, {
      ...specialStyle,
      glow: avail ? `rgba(255, 198, 62, ${0.72 * (animated ? highlight : 1)})` : null,
      glowBlur: 11,
    });
    const slots = specialOrderSlots(c, order.levels);
    const rowY = y0 + slots.y;
    const timerColor = left < 15000 ? '#d32f2f' : '#5e3a17';
    // Имя по центру; на узкой карточке — левее, чтобы не наезжать на таймер справа
    const timerLeft = x0 + c.w - 39 - 27;
    let nameEnd = nameRight(order.who.name, 0, c.w * 0.54);
    if (c.w * 0.27 > timerLeft - 4) {
      const nameLeft = x0 + WOOD.width + 6;
      nameEnd = nameRight(order.who.name, (nameLeft + timerLeft) / 2, timerLeft - nameLeft - 6);
      drawFittedText(order.who.name, (nameLeft + timerLeft) / 2, y0 + 22, 22, timerLeft - nameLeft - 6, TEXT_COLOR, false);
    } else {
      drawFittedText(order.who.name, 0, y0 + 22, 22, c.w * 0.54, TEXT_COLOR, false);
    }
    drawFittedText(formatTime(left / 1000), x0 + c.w - 39, y0 + 22, 17, 54, timerColor, false);
    drawOrderPortrait(order.who, x0 + slots.portraitX, rowY, slots.size);
    if (!delivery && !expired && L.land) drawGreeting(order, now, nameEnd, y0 + 22);
    order.levels.forEach((lv, i) => {
      drawOrderFruitSlot(lv, x0 + slots.fruitX[i], rowY, slots.fruitSize, !!delivery || present.has(lv), delivery && now >= delivery.arrivals[i]);
    });
    if (!delivery || now < delivery.coinAt) drawOrderReward(delivery?.reward ?? deliveryReward(order.reward), c, specialStyle, SPECIAL_ORDER.fertilizer);
    ctx.restore();
  }

  function drawCoinFlights(now) {
    const earned = L.coinsCard;
    const targetX = earned ? earned.x + earned.w - earnedCoinInset : L.hud.coinsX - (L.hud.coinsW || 132) / 2 + 28;
    const targetY = earned ? earned.y + earned.h / 2 : L.hud.coinsY;
    const targetR = earned ? 12 : 18;
    for (let i = coinFlights.length - 1; i >= 0; i--) {
      const flight = coinFlights[i];
      if (now < flight.now) continue;
      const elapsed = now - flight.now - flight.hold;
      if (elapsed >= flight.duration) {
        if (!flight.arrived) {
          flight.arrived = true;
          coinsBumpAt = now;
        }
        if (elapsed >= flight.duration + flight.count) coinFlights.splice(i, 1);
        continue;
      }
      const { x, y, r } = flight.origin();
      const t = easeInOut(Math.max(0, elapsed / flight.duration));
      drawCoin(x + (targetX - x) * t, y + (targetY - y) * t - 32 * Math.sin(Math.PI * t), r + (targetR - r) * t);
    }
  }

  // Карточка знакомства: где она и где на ней портрет (в координатах экрана игры).
  // Как карточка заказа: деревянная рамка, слева портрет, справа имя и история.
  function meetLayout() {
    const w = Math.min(560, W - 30);
    const h = 200;
    const ps = 150;
    const x = (W - w) / 2;
    const y = Math.max(20, (H - h) / 2 - 50);
    return { x, y, w, h, px: x + 22 + ps / 2, py: y + h / 2, ps };
  }
  // Нажали на карточке — аватарка летит к нашей
  function leaveMeetCard() {
    if (!meetCard) return;
    meetCard.stage = 'toPlayer';
    meetCard.leaveAt = performance.now();
    meetCard = null;
    markTip('meet');
    audio.play('click');
  }
  // Текст слева направо, ужимается по ширине
  function leftText(text, x, y, size, maxW, color, weight = 800) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const k = maxW / ctx.measureText(text).width;
    if (k < 1) ctx.font = `${weight} ${Math.max(12, size * k)}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  function drawMeetCard(now) {
    const f = meetCard;
    const m = meetLayout();
    const who = f.order.who;
    const info = [...CUSTOMERS, ...SPECIAL_CUSTOMERS].find((c) => c.id === who.id) || who;
    const first = !seenTip('meet');
    const age = now - f.cardAt;
    const pop = age < 260 ? 0.85 + 0.15 * easeOut(age / 260) : 1;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 14, 8, 0.62)';
    ctx.fillRect(-200, -200, W + 400, H + 400);
    ctx.save();
    ctx.translate(W / 2, m.y + m.h / 2);
    ctx.scale(pop, pop);
    ctx.translate(-W / 2, -(m.y + m.h / 2));
    // Золотое свечение и искры, как у спецзаказа; заказчик спецзаказа — ещё и в золотой рамке, как его карточка
    const vip = isVipCustomer(who);
    woodPanel(ctx, m.x, m.y, m.w, m.h, { ...(vip ? SPECIAL_ORDER_PALETTE : {}), r: 18, glow: '#ffc63e', glowBlur: 24 });
    woodFrameSparkles(ctx, m.x, m.y, m.w, m.h, now); // золотые искры по бокам — у всех
    paintPortrait(ctx, portraitImages.get(who.id), m.px, m.py, m.ps, undefined, '', undefined, true, vip); // у особых — золотая рамка
    const tx = m.px + m.ps / 2 + 22;
    const tw = m.x + m.w - 22 - tx;
    leftText(info.name, tx, m.y + 52, 32, tw, '#3b2a1a');
    String(info.story || '').split('\n').forEach((line, i) => leftText(line, tx, m.y + 98 + i * 28, 19, tw, '#5a3d22', 700));
    if (!first) leftText('нажми, чтобы продолжить', tx, m.y + m.h - 26, 15, tw, '#8a6a48', 700);
    ctx.restore();
    // Первая карточка — отдельная плашка с объяснением под ней
    if (first) {
      drawTipBubble(ctx, W, H, W / 2, m.y + m.h + 18, true,
        'Открывая новых заказчиков, открываешь их аватарки себе\nНайти их можно в рюкзаке', 'нажми, чтобы продолжить', FONT, TIP_SCALE());
    }
    ctx.restore();
  }

  function drawAvatarFlights(now) {
    const target = L.player;
    const duration = 520;
    const leadIn = 105;
    for (let i = avatarFlights.length - 1; i >= 0; i--) {
      const f = avatarFlights[i];
      const { order, index } = f;
      if (f.stage === 'card') continue; // стоит на карточке знакомства, рисует drawMeetCard
      const toPlayer = f.stage === 'toPlayer';
      const age = toPlayer ? now - f.leaveAt : now - f.start - leadIn;
      if (age < 0) continue;
      const m = meetLayout();
      if (age >= duration || reduceMotion.matches) {
        if (toPlayer) avatarFlights.splice(i, 1);
        else if (!meetCard) {
          // Долетела до центра — карточка знакомства, игра стоит
          f.stage = 'card';
          f.cardAt = now;
          meetCard = f;
        }
        continue;
      }
      const card = index === null ? L.special : L.cards[index];
      if (!card || !target) continue;
      const slots = index === null ? specialOrderSlots(card, order.levels) : null;
      // Откуда и куда: из карточки заказа в центр, потом из центра в нашу аватарку
      const x = toPlayer ? m.px : card.x + (slots?.portraitX ?? card.w * 0.27);
      const y = toPlayer ? m.py : card.y + (slots?.y ?? L.cardIcon.dy);
      const size = toPlayer ? m.ps : (slots?.size ?? L.cardIcon.size) + 3;
      const tx = toPlayer ? target.x : m.px;
      const ty2 = toPlayer ? target.y : m.py;
      const tsize = toPlayer ? target.r * 2 : m.ps;
      const progress = age / duration;
      const position = (t) => ({
        x: x + (tx - x) * t,
        y: y + (ty2 - y) * t - 34 * Math.sin(Math.PI * t),
      });
      const t = easeInOut(progress);
      const point = position(t);
      const portraitSize = size + (tsize - size) * t;
      const frameSize = portraitSize + 6;

      ctx.save();
      ctx.fillStyle = '#fff4b2';
      ctx.shadowColor = '#ffbe32';
      ctx.shadowBlur = 9;
      for (let star = 7; star >= 1; star--) {
        const lag = star * 0.065;
        if (t < lag) continue;
        const trail = position(t - lag);
        const distance = Math.hypot(point.x - trail.x, point.y - trail.y);
        if (distance < portraitSize * 0.64) continue;
        const radius = (9 - star * 0.65) * (0.8 + 0.2 * Math.sin(age / 40 + star));
        const cy = trail.y + (star % 2 ? -1 : 1) * star * 2;
        ctx.globalAlpha = 1 - star * 0.105;
        ctx.beginPath();
        for (let corner = 0; corner < 8; corner++) {
          const angle = corner * Math.PI / 4;
          const r = radius * (corner % 2 ? 0.31 : 1);
          const sx = trail.x + Math.cos(angle) * r;
          const sy = cy + Math.sin(angle) * r;
          if (corner === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      woodPanel(ctx, point.x - frameSize / 2, point.y - frameSize / 2, frameSize, frameSize, {
        ...SPECIAL_ORDER_PALETTE, r: frameSize * 0.21, glow: '#ffc63e', glowBlur: 19,
      });
      paintPortrait(ctx, portraitImages.get(order.who.id), point.x, point.y, portraitSize, undefined, '', undefined, true, isVipCustomer(order.who));
    }
  }

  function fertilizerBadge() {
    const button = L.buttons[fertilizerButtonIndex];
    return { x: button.x + button.w * 0.81, y: button.y + button.h * 0.19 };
  }

  const FERT_FLIGHT_MS = 1100; // удобрение летит в инструменты не спеша, чтобы было видно куда
  let fertLandedAt = -Infinity;
  function landFertilizerFlights(now) {
    while (fertilizerFlights.length && now >= fertilizerFlights[0].start + FERT_FLIGHT_MS) {
      fertLandedAt = now;
      const { amount } = fertilizerFlights.shift();
      const { x, y } = fertilizerBadge();
      popups.push({ x, y: y - 14, text: '+' + amount, t0: now, color: '#e0f4d3', dur: 850 });
    }
  }

  function drawFertilizerFlights(now) {
    const icon = toolImages.fertilize[0];
    if (!icon.naturalWidth || !L.special) return;
    // Летит в центр кнопки и вырастает ровно до значка на ней
    const button = L.buttons[fertilizerButtonIndex];
    const target = { x: button.x + button.w / 2, y: button.y + button.h / 2 };
    const endSize = button.w * 0.72;
    const card = L.special;
    for (const { amount, reward, start } of fertilizerFlights) {
      if (now < start) continue;
      const t = easeInOut(Math.min(1, (now - start) / FERT_FLIGHT_MS));
      const { itemX, itemSize } = orderRewardMetrics(reward, card, amount);
      const fromX = card.x + card.w / 2 + itemX;
      const fromY = card.y + card.h - ORDER_REWARD_CENTER_INSET;
      const x = fromX + (target.x - fromX) * t;
      const y = fromY + (target.y - fromY) * t - 60 * Math.sin(Math.PI * t); // дуга повыше
      const size = itemSize + (endSize - itemSize) * t + itemSize * 0.5 * Math.sin(Math.PI * t); // растёт до размера значка на кнопке
      ctx.drawImage(icon, x - size / 2, y - size / 2, size, size);
    }
  }

  // Предмет улетает из ящика в карточку заказа, уменьшаясь
  function drawFlyers(now) {
    for (let i = flyers.length - 1; i >= 0; i--) {
      const f = flyers[i];
      const raw = (now - f.t0) / f.dur;
      if (raw >= 1) { flyers.splice(i, 1); continue; }
      const t = Math.max(0, raw); // ещё не стартовал — ждёт на месте
      const e = easeInOut(t);
      const x = f.x0 + (f.x1 - f.x0) * e;
      const y = f.y0 + (f.y1 - f.y0) * e - (f.arc ?? 70) * Math.sin(Math.PI * t); // дуга
      if (f.endSize) {
        drawOrderFruit(f.level, x, y, f.startSize + (f.endSize - f.startSize) * e);
        continue;
      }
      ctx.globalAlpha = 1 - 0.4 * e;
      drawFruit(f.level, x, y, (f.k || 1) * (1 - 0.7 * e));
      ctx.globalAlpha = 1;
    }
  }

  function drawPopups(now) {
    const rewardBounds = [];
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 32px ${FONT}`;
    ctx.lineJoin = 'round';
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      const t = (now - p.t0) / (p.dur || 800);
      if (t < 0) continue; // ещё не время
      if (t >= 1) {
        popups.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = 1 - t;
      let y = p.y - 50 * t;

      // Надпись комбо «выпрыгивает»: сначала крупнее, потом оседает
      const pop = p.size ? p.size * (t < 0.15 ? 1 + (0.15 - t) * 2.5 : 1) : 1;
      const fontSize = L.popupFont * pop;
      ctx.font = `800 ${fontSize}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 6 * Math.min(pop, 1.5);
      const halfWidth = ctx.measureText(p.text).width / 2;
      if (p.points || p.coin) {
        const margin = 4;
        const halfHeight = Math.max(fontSize / 2, p.coin ? 10 : 0) + margin;
        const left = p.x - halfWidth - margin - (p.coin ? 24 : 0);
        const right = p.x + halfWidth + margin;
        const neighbors = rewardBounds.filter((bounds) => left < bounds.right && right > bounds.left);
        const center = Math.min(H - halfHeight, Math.max(halfHeight, y));
        const freeY = (direction) => {
          let candidate = center;
          for (;;) {
            const overlap = neighbors.find(({ top, bottom }) => candidate - halfHeight < bottom && candidate + halfHeight > top);
            if (!overlap) return candidate;
            candidate = direction < 0 ? overlap.top - halfHeight - 1 : overlap.bottom + halfHeight + 1;
          }
        };
        y = freeY(-1);
        if (y < halfHeight) {
          const below = freeY(1);
          if (below <= H - halfHeight) y = below;
        }
        rewardBounds.push({ left, right, top: y - halfHeight, bottom: y + halfHeight });
      }
      ctx.strokeStyle = OUTLINE_COLOR; // цвет обводки как у картинок
      ctx.strokeText(p.text, p.x, y);
      const iconX = p.x - halfWidth - 14;
      if (p.coin) drawCoin(iconX, y, 10);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, y);
    }
    ctx.restore();
  }

  // Секунды → «0:20», «5:20», «1:25:20»
  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = String(s % 60).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---------- Старт ----------
  BASKETS.forEach(crateTexture); // начать загрузку текстур корзинок
  orders = loadOrders();
  saveOrders();
  topCache = loadTop(); // таблица рекордов нужна и когда запускаемся с незаконченной партией
  function showInitialScreen() {
    if (destroyed) return;
    if (gameActive) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    if (savedSession && restoreSession(savedSession)) {
      showMenu();
    } else {
      clearSession();
      openMenu();
    }
    if (!seenTip('avatarPick')) openAvatarPick(); // самый первый вход — сначала выбор аватарки
    rafId = requestAnimationFrame(frame);
  }
  function openAvatarPick() {
    const row = pickEl.querySelector('.fm-pick-row');
    row.replaceChildren(...['player-male', 'player-female'].map((id) => {
      const av = AVATARS.find((a) => a.id === id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fm-pick';
      b.dataset.act = 'pickAvatar';
      b.dataset.arg = id;
      const name = document.createElement('span');
      name.textContent = av.name;
      b.append(avatarThumb(av), name);
      return b;
    }));
    showScreen(pickEl);
  }
  // Восстанавливаем предметы только после подготовки контуров: иначе они
  // останутся круглыми, хотя спрайты на экране уже будут фигурными.
  const spritesReady = Promise.allSettled(spriteLoads);
  if (savedSession && spriteLoads.length) spritesReady.then(showInitialScreen);
  else showInitialScreen();
  const ready = spritesReady.then(() => new Promise(resolve => requestAnimationFrame(resolve)));

  // Публичный интерфейс для встраивания в большую игру
  return {
    ready,
    setPlatformPaused(value) {
      if (destroyed || value === platformPaused) return;
      platformPaused = value;
      root.inert = value;
      audio.hold('platform', value);
      resetInput();
      lastTs = null;
      lastInputAt = performance.now();
      if (value) saveSession();
    },
    start: startGame,
    openMenu,
    pause: openPause,
    resume: () => { if (hasSession()) continueGame(); },
    getScore: () => score,
    getBest: () => best,
    getCoins: () => wallet,          // кошелёк
    getGameCoins: () => gameCoins,   // монеты текущей игры
    setSound: (on) => { audio.setSound(on); updateToggles(); },
    setMusic: (on) => { audio.setMusic(on); updateToggles(); },
    // Заглушить звук снаружи (например, большая игра показывает свою рекламу)
    mute: (on) => audio.hold('external', on),
    // Помощник по id ('remove' | 'shake' | 'stones'), например из интерфейса большой игры
    useBooster(id) {
      const i = BOOSTERS.findIndex((b) => b.id === id);
      if (i >= 0) useBooster(i);
    },
    getBoosterUses: () => Object.fromEntries(BOOSTERS.map((b, i) => [b.id, freeUses[i]])),
    // Для подготовки картинок: корзинка среднего размера (задняя стенка + рамка) на прозрачном фоне.
    // Возвращает PNG (data URL). id — из BASKETS, scale — во сколько раз крупнее игровых единиц.
    basketImage(id = 'wood', scale = 2) {
      const skin = BASKETS.find((b) => b.id === id) || BASKETS[0];
      const B = BOX_BASE;
      const pad = 60;
      const c = document.createElement('canvas');
      c.width = Math.ceil((B.right - B.left + 2 * pad) * scale);
      c.height = Math.ceil((B.bottom - B.top + 2 * pad) * scale);
      const g = c.getContext('2d');
      g.scale(scale, scale);
      g.translate(pad - B.left, pad - B.top);
      const slope = BOX.taper / (B.bottom - B.top);
      const eL = (y) => B.left + (y - B.top) * slope;
      const eR = (y) => B.right - (y - B.top) * slope;
      crateBack(g, skin, eL, eR, B.top, B.bottom);
      paintCrateFront(g, skin, eL, eR, B.top, B.bottom, BOX.wall);
      // Обрезать пустые поля
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
      for (let y = 0; y < c.height; y++) {
        for (let x = 0; x < c.width; x++) {
          if (d[(y * c.width + x) * 4 + 3] > 0) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      const out = document.createElement('canvas');
      out.width = x1 - x0 + 1;
      out.height = y1 - y0 + 1;
      out.getContext('2d').drawImage(c, -x0, -y0);
      return out.toDataURL('image/png');
    },
    // Имя и фото игрока (например, из Яндекс Игр): { name, photo } — photo это адрес картинки
    setPlayer,
    // Общий рейтинг и отдельная запись текущего игрока, полученные от платформы.
    setLeaderboard(list, own) {
      const makeEntry = (e, rank) => {
        const entry = { name: String(e.name || 'Игрок'), score: Number(e.score) || 0, rank, avatar: AVATARS[0].id };
        if (typeof e.photo === 'string' && e.photo) {
          const photo = new Image();
          photo.crossOrigin = 'anonymous';
          photo.src = e.photo;
          entry.photo = photo;
        }
        return entry;
      };
      leaderboard = Array.isArray(list) ? list.slice(0, RECORDS_SIZE).map((e, i) => ({ ...makeEntry(e, e.rank ?? i + 1), own: !!e.own })) : null;
      leaderboardOwn = leaderboard && Number.isInteger(own?.rank) && own.rank > leaderboard.length
        ? { ...makeEntry(own, own.rank), own: true }
        : null;
      if (!topEl.classList.contains('fm-hidden')) openTop();
    },
    destroy() {
      destroyed = true;
      options.onDestroy?.();
      cancelAnimationFrame(rafId);
      finishGame();
      bankGameCoins();
      audio.destroy();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('blur', resetInput);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      sceneCanvas.remove();
      ro.disconnect();
      Events.off(engine, 'collisionStart', onCollisionStart);
      Events.off(engine, 'collisionActive', onCollisionActive);
      Composite.clear(world, false);
      Engine.clear(engine);
      root.remove();
    },
  };
}

