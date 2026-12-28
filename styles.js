import { COIN_IMAGE, PORTRAIT_OUTLINE, TEXT_COLOR } from './config.js';
import { GOLD_FRAME, WOOD } from './woodui.js';

const goldFrameGradient = `linear-gradient(158deg, ${GOLD_FRAME.stops.map(([offset, color]) => `${color} ${offset * 100}%`).join(', ')})`;
const gloveCursor = (variant, fallback) =>
  `url("${new URL(`./art/cursors/farm-glove-white-${variant}`, import.meta.url).href}") 5 3, ${fallback}`;
const plainGlove = gloveCursor('36.png', 'auto');

// Стили HTML-экранов игры (старт, пауза, магазин, конец игры и т.д.).
// FONT — шрифт игры, передаётся из game.js.

// Стили экранов (старт, пауза, конец игры, покупка, реклама). Размеры через --u (масштаб поля), чтобы всё
// пропорционально уменьшалось на телефоне.
export function injectStyles(FONT) {
  if (document.getElementById('fm-styles')) return;
  const style = document.createElement('style');
  style.id = 'fm-styles';
  style.textContent = `
    .fm-root { --fm-glove-cursor: ${plainGlove};
      cursor: var(--fm-glove-cursor);
      position: relative; z-index: 1; margin: 0 auto; user-select: none; -webkit-user-select: none;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.35); border-radius: calc(var(--u) * 18); }
    .fm-scene { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; pointer-events: none; }
    .fm-root:active {
      --fm-glove-cursor: ${gloveCursor('pressed.svg', plainGlove)};
    }
    .fm-canvas { display: block; touch-action: none; border-radius: calc(var(--u) * 18); }
    .fm-over { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      background: rgba(30, 20, 10, 0.55); border-radius: calc(var(--u) * 18); }
    /* Фон-картинка на всё окно: поле без рамки и тени, затемнение под меню — на весь экран */
    .fm-seamless.fm-root, .fm-seamless .fm-canvas { box-shadow: none; border-radius: 0; }
    .fm-seamless .fm-over { border-radius: 0; box-shadow: 0 0 0 200vmax rgba(30, 20, 10, 0.55); }
    /* Обучение: затемнение вокруг поля (на самом поле его рисует canvas) */
    .fm-root.fm-dimmed { box-shadow: 0 0 0 200vmax rgba(20, 14, 8, 0.62) !important; }
    /* Обучение в меню: кнопка «Магазин» пульсирует, на её верхнем краю — подсказка */
    .fm-tip-pulse { position: relative; animation: fm-tip-pulse 1.1s ease-in-out infinite; }
    .fm-tip-pulse::after { content: attr(data-tip); position: absolute; right: calc(var(--u) * 10); top: 0; z-index: 3;
      transform: translateY(-60%); white-space: nowrap; pointer-events: none;
      font: 800 calc(var(--u) * 20) ${FONT}; color: #3b2a1a; background: #fff8e9; border: calc(var(--u) * 3) solid #b06a2c;
      border-radius: calc(var(--u) * 14); padding: calc(var(--u) * 6) calc(var(--u) * 12); box-shadow: 0 calc(var(--u) * 3) calc(var(--u) * 8) rgba(40, 20, 5, 0.35); }
    @keyframes fm-tip-pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(255, 220, 90, 0); } 50% { box-shadow: 0 0 0 calc(var(--u) * 6) rgba(255, 220, 90, 0.85), 0 0 calc(var(--u) * 22) rgba(255, 210, 60, 0.9); } }
    /* Обучение в магазине: окошко-подсветка, рука и плашка поверх магазина; клики проходят сквозь */
    .fm-tour { position: absolute; inset: 0; z-index: 20; pointer-events: none; }
    .fm-tour-hl { position: absolute; border-radius: calc(var(--u) * 18); box-shadow: 0 0 0 200vmax rgba(20, 14, 8, 0.62), 0 0 calc(var(--u) * 18) rgba(255, 220, 120, 0.9);
      outline: calc(var(--u) * 4) solid rgba(255, 236, 160, 0.9); transition: all 0.25s ease; }
    .fm-tour-hand { position: absolute; width: calc(var(--u) * 100); filter: drop-shadow(0 calc(var(--u) * 4) calc(var(--u) * 6) rgba(0, 0, 0, 0.45));
      animation: fm-tour-tap 1.1s ease-in-out infinite; transition: left 0.25s ease, top 0.25s ease; }
    @keyframes fm-tour-tap { 0%, 100% { transform: translate(calc(var(--u) * 14), calc(var(--u) * 14)); } 50% { transform: translate(0, 0); } }
    .fm-tour-box { position: absolute; pointer-events: auto; max-width: calc(var(--u) * 420); box-sizing: border-box; text-align: center;
      background: linear-gradient(#fff8e9, #f6e6c5); border: calc(var(--u) * 6) solid #b06a2c; border-radius: calc(var(--u) * 16);
      box-shadow: 0 0 0 calc(var(--u) * 1.5) #4a2810, 0 calc(var(--u) * 4) calc(var(--u) * 10) rgba(40, 20, 5, 0.4);
      padding: calc(var(--u) * 12) calc(var(--u) * 18); font: 800 calc(var(--u) * 22) ${FONT}; color: #3b2a1a; }
    .fm-tour-btns { margin-top: calc(var(--u) * 10); display: flex; justify-content: center; }
    .fm-tour-btns .fm-btn { margin: 0; width: auto; padding: calc(var(--u) * 8) calc(var(--u) * 26); }
    /* Награда за вход ждёт: кнопка зелёная и мягко светится зелёным (без резкого кольца) */
    /* «Дышит», как заказ, который можно сдать (transform не двигает соседние кнопки) */
    .fm-daily-ready { position: relative; overflow: visible;
      animation: fm-soft-glow 2.4s ease-in-out infinite, fm-ready-pulse 1.13s ease-in-out infinite; }
    @keyframes fm-ready-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.03); } }
    /* Искры как у спецзаказа: холст шире кнопки на 24 с каждой стороны (pad в game.js) */
    .fm-daily-spark { display: none; position: absolute; left: calc(var(--u) * -24); top: calc(var(--u) * -24);
      width: calc(100% + var(--u) * 48); height: calc(100% + var(--u) * 48); pointer-events: none; }
    .fm-daily-ready .fm-daily-spark { display: block; }
    @keyframes fm-soft-glow {
      0%, 100% { box-shadow: 0 0 calc(var(--u) * 6) rgba(120, 220, 90, 0.35); }
      50% { box-shadow: 0 0 calc(var(--u) * 26) calc(var(--u) * 4) rgba(120, 220, 90, 0.75), 0 0 calc(var(--u) * 46) rgba(90, 200, 70, 0.4); }
    }
    /* Первый вход: выбор аватарки — две большие карточки */
    /* Окно выбора аватарки: панель по размеру содержимого, поля 32 со всех сторон > зазор между карточками 20 > до подписи 16 */
    .fm-panel.fm-pick-panel, .fm-land .fm-panel.fm-pick-panel { width: auto; padding: calc(var(--u) * 32); }
    .fm-pick-row { display: flex; gap: calc(var(--u) * 20); justify-content: center; }
    /* Обе карточки строго одного размера и мягко «дышат» (вторая чуть позже) */
    .fm-pick { flex: 0 0 calc(var(--u) * 170); width: calc(var(--u) * 170); box-sizing: border-box; display: flex; flex-direction: column; align-items: center; gap: calc(var(--u) * 10);
      animation: fm-ready-pulse 1.13s ease-in-out infinite;
      padding: calc(var(--u) * 14); border: calc(var(--u) * 5) solid #b06a2c; border-radius: calc(var(--u) * 18);
      background: linear-gradient(#fff8e9, #f6e6c5); box-shadow: 0 0 0 calc(var(--u) * 1.5) #4a2810;
      font: 800 calc(var(--u) * 24) ${FONT}; color: #3b2a1a; cursor: var(--fm-glove-cursor, pointer); }
    .fm-pick + .fm-pick { animation-delay: -0.56s; }
    .fm-pick:active { animation: none; transform: scale(0.96); }
    .fm-pick-hint { margin-top: calc(var(--u) * 16); line-height: 1; font: 700 calc(var(--u) * 16) ${FONT}; color: #8a6a48; }
    .fm-pick .fm-thumb { width: 100%; height: auto; aspect-ratio: 1; border-radius: calc(var(--u) * 14); }
    .fm-hidden { display: none !important; }
    .fm-panel { position: relative; background: #fff8e8; border: calc(var(--u) * ${WOOD.width}) solid ${WOOD.mid}; border-radius: calc(var(--u) * 28);
      padding: calc(var(--u) * 40) calc(var(--u) * 36); width: calc(var(--u) * 420); box-sizing: border-box;
      text-align: center; color: ${TEXT_COLOR}; font-family: ${FONT}; }
    /* Крестик «закрыть» в правом верхнем углу окна (при прокрутке уезжает вместе с содержимым) */
    .fm-close { position: absolute; top: calc(var(--u) * 16); right: calc(var(--u) * 16); z-index: 2; margin: 0;
      width: calc(var(--u) * 54); height: calc(var(--u) * 54); min-width: 40px; min-height: 40px; padding: 0;
      border: none; border-bottom: calc(var(--u) * 6) solid #2e7d32; border-radius: calc(var(--u) * 14);
      background: #4caf50; color: #fff; font: 900 calc(var(--u) * 28) ${FONT}; cursor: var(--fm-glove-cursor);
      display: flex; align-items: center; justify-content: center; }
    .fm-close:active { transform: translateY(calc(var(--u) * 3)); border-bottom-width: calc(var(--u) * 3); }
    .fm-close.fm-hidden { display: none; }
    .fm-menu-head { --close-size: max(40px, calc(var(--u) * 42)); display: grid;
      grid-template-columns: var(--close-size) minmax(0, 1fr) var(--close-size);
      align-items: center; row-gap: calc(var(--u) * 12); margin-bottom: calc(var(--u) * 18); }
    .fm-menu-heading { grid-area: 1 / 2; margin: 0; font-size: calc(var(--u) * 33);
      line-height: 1.1; font-weight: 800; text-wrap: balance; }
    .fm-menu-head .fm-close { grid-area: 1 / 3; position: static;
      width: var(--close-size); height: var(--close-size); font-size: calc(var(--u) * 22); }
    .fm-menu-stats { grid-column: 1 / -1; justify-self: center; display: flex; align-items: center;
      justify-content: center; flex-wrap: wrap; gap: calc(var(--u) * 5) calc(var(--u) * 15);
      padding: calc(var(--u) * 9) calc(var(--u) * 16); border-radius: calc(var(--u) * 12);
      background: #f3e7cf; font-size: calc(var(--u) * 24); line-height: 1.2; color: #5f4935; }
    .fm-menu-stats b { color: ${TEXT_COLOR}; font-variant-numeric: tabular-nums; }
    .fm-menu-wallet { display: inline-flex; align-items: center; gap: calc(var(--u) * 5);
      padding-left: calc(var(--u) * 15); border-left: 1px solid #d8c39f; }
    .fm-land .fm-menu-heading { font-size: calc(var(--u) * 39); }
    .fm-title { font-size: calc(var(--u) * 44); font-weight: 800; margin-bottom: calc(var(--u) * 16); }
    .fm-record { font-size: calc(var(--u) * 30); font-weight: 800; color: #d35400; margin-bottom: calc(var(--u) * 8); }
    .fm-res { font-size: calc(var(--u) * 36); margin-bottom: calc(var(--u) * 6); }
    .fm-best { font-size: calc(var(--u) * 28); color: #6b5440; margin-bottom: calc(var(--u) * 32); }
    .fm-btn { font: 800 calc(var(--u) * 40) ${FONT}; color: #fff; background: #4caf50; border: none;
      border-bottom: calc(var(--u) * 8) solid #2e7d32; border-radius: calc(var(--u) * 24);
      padding: calc(var(--u) * 22) calc(var(--u) * 48); min-height: 56px; cursor: var(--fm-glove-cursor); width: 100%; }
    .fm-btn:active { transform: translateY(calc(var(--u) * 4)); border-bottom-width: calc(var(--u) * 4); }
    .fm-btn:focus-visible { outline: calc(var(--u) * 5) solid #ffb300; outline-offset: calc(var(--u) * 4); }
    .fm-btn + .fm-btn, .fm-btn + .fm-row { margin-top: calc(var(--u) * 14); }
    .fm-alt { background: #b07a45; border-bottom-color: #7a4f24; }
    .fm-ad { background: #3f8fd8; border-bottom-color: #2a64a0; font-size: calc(var(--u) * 32); }
    .fm-btn:disabled { opacity: 0.45; transform: none; }
    .fm-root button:disabled { cursor: var(--fm-glove-cursor); }
    .fm-small { font-size: calc(var(--u) * 24); padding: calc(var(--u) * 16) calc(var(--u) * 10); min-height: 48px; }
    .fm-row { display: flex; gap: calc(var(--u) * 14); }
    /* Ровный отступ между любыми рядами кнопок: кнопка, плитки, ряд из двух */
    .fm-btn + .fm-menu-grid, .fm-menu-grid + .fm-row, .fm-menu-grid + .fm-btn, .fm-row + .fm-btn, .fm-row + .fm-row { margin-top: calc(var(--u) * 14); }
    /* Кнопка «Назад» под содержимым рюкзака — не вплотную к карточкам */
    .fm-char-wrap + .fm-btn { margin-top: calc(var(--u) * 24); }
    .fm-row .fm-btn { margin-top: 0; flex: 1 1 0; min-width: 0; width: auto; }
    /* Узкий экран: кнопки меню в одну строку, без переносов (шрифт чуть меньше, поля уже) */
    .fm-root:not(.fm-land) .fm-menu-head ~ .fm-btn { white-space: nowrap; font-size: calc(var(--u) * 34);
      padding-left: calc(var(--u) * 14); padding-right: calc(var(--u) * 14); }
    .fm-mid { font-size: calc(var(--u) * 32); padding: calc(var(--u) * 16) calc(var(--u) * 12); }
    .fm-coin { display: inline-block; width: 1.05em; height: 1.05em; border-radius: 50%; vertical-align: -0.16em;
      background: url("${COIN_IMAGE}") center / contain no-repeat; }
    .fm-pause { position: absolute; left: calc(var(--u) * 12); top: calc(var(--u) * 14);
      width: calc(var(--u) * 58); height: calc(var(--u) * 58); min-width: 44px; min-height: 44px;
      border-radius: calc(var(--u) * 14); border: calc(var(--u) * ${WOOD.width}) solid ${WOOD.mid}; background: ${WOOD.cream};
      font-size: calc(var(--u) * 28); color: ${TEXT_COLOR}; cursor: var(--fm-glove-cursor); display: flex; align-items: center; justify-content: center; padding: 0; }
    .fm-panel, .fm-pause, .fm-tab, .fm-size, .fm-chip, .fm-shop .fm-card .fm-thumb, .fm-char .fm-card .fm-thumb:not(.fm-thumb-portrait) {
      outline: calc(var(--u) * ${WOOD.lineWidth}) solid ${WOOD.line};
    }
    .fm-quick-controls { position: absolute; left: calc(var(--u) * 12); top: calc(var(--u) * 14);
      display: flex; flex-direction: column; gap: calc(var(--u) * 5); }
    .fm-quick-controls .fm-pause { position: static; }
    .fm-quick-controls .fm-quick { display: none; }
    .fm-land .fm-quick-controls .fm-quick { display: flex; }
    .fm-quick .fm-ico { width: 78%; height: 78%; }
    .fm-quick[aria-pressed="false"] .fm-ico { filter: grayscale(1); opacity: 0.75; }
    .fm-pause:active { transform: scale(0.94); }
    /* Кнопка меню: значок ☰ и подпись «Меню» под ним */
    /* Узкий экран: кнопка меню 76×76 — как аватарка рядом (player.r = 38 в game.js) */
    .fm-quick-controls { left: calc(var(--u) * 8); }
    .fm-pause[data-act="pause"] { flex-direction: column; width: calc(var(--u) * 76); height: calc(var(--u) * 76); font-size: calc(var(--u) * 36); }
    .fm-pause-ico { line-height: 1; }
    .fm-pause-label { font: 800 calc(var(--u) * 16) ${FONT}; line-height: 1; margin-top: calc(var(--u) * 2); }
    .fm-run-choice { font-size: calc(var(--u) * 14); padding-inline: calc(var(--u) * 8); white-space: nowrap; }
    .fm-land .fm-run-choice { font-size: calc(var(--u) * 21); }
    .fm-daily-days { list-style: none; margin: 0 0 calc(var(--u) * 18); padding: 0;
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: calc(var(--u) * 9); }
    .fm-daily-days li { display: grid; grid-template-rows: auto auto 1fr auto; align-items: center;
      gap: calc(var(--u) * 5); padding: calc(var(--u) * 9) calc(var(--u) * 4);
      border: calc(var(--u) * ${WOOD.width}) solid ${WOOD.mid}; border-radius: calc(var(--u) * 14);
      outline: 1px solid ${WOOD.line}; outline-offset: -1px;
      box-shadow: inset 0 0 0 1px ${WOOD.line}; background: ${WOOD.cream};
      color: ${TEXT_COLOR}; font-size: calc(var(--u) * 16); font-weight: 800; }
    .fm-daily-days li[aria-current] { background: #fff0c6; border-color: #c48a38; }
    .fm-daily-days .fm-daily-claimed { background: #e0f4d3; border-color: #68a84c;
      outline-color: #37622d; box-shadow: inset 0 0 0 1px #37622d; }
    .fm-daily-days b { font-size: calc(var(--u) * 21); white-space: nowrap; }
    .fm-daily-status { font-size: calc(var(--u) * 13); }
    .fm-daily-tools { display: flex; justify-content: center; gap: calc(var(--u) * 2); }
    .fm-daily-tools span { display: flex; flex-direction: column; align-items: center; min-width: 0; font-size: calc(var(--u) * 12); }
    .fm-daily-tools img { width: calc(var(--u) * 39); max-width: 100%; aspect-ratio: 1; object-fit: contain; }
    /* Награды за вход: на узком экране компактнее заголовок и кнопки */
    .fm-root:not(.fm-land) .fm-daily-panel { padding: calc(var(--u) * 28) calc(var(--u) * 24); }
    .fm-root:not(.fm-land) .fm-daily-panel .fm-title { font-size: calc(var(--u) * 30); margin-bottom: calc(var(--u) * 16);
      padding: 0 calc(var(--u) * 52); white-space: nowrap; } /* поля по бокам — место под крестик */
    .fm-root:not(.fm-land) .fm-daily-panel .fm-btn { font-size: calc(var(--u) * 28); padding: calc(var(--u) * 14) calc(var(--u) * 12); margin-top: calc(var(--u) * 10); }
    /* Все дни одной ширины: на телефоне по 3 в ряд, на широком по 4; неполный нижний ряд по центру */
    .fm-daily-days { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(var(--u) * 10); }
    .fm-daily-days li { flex: 0 0 calc((100% - var(--u) * 20) / 3); box-sizing: border-box;
      gap: calc(var(--u) * 6); padding: calc(var(--u) * 10) calc(var(--u) * 6); }
    .fm-land .fm-daily-days li { flex-basis: calc((100% - var(--u) * 30) / 4); }
    .fm-daily-days b { font-size: calc(var(--u) * 19); }
    .fm-root:not(.fm-land) .fm-daily-tools { gap: calc(var(--u) * 4); }
    .fm-root:not(.fm-land) .fm-daily-tools img { width: calc(var(--u) * 30); }
    .fm-panel.fm-wide { width: calc(var(--u) * 500); max-height: calc(var(--u) * 920); overflow-y: auto;
      padding: calc(var(--u) * 28) calc(var(--u) * 22); }
    .fm-panel.fm-fixed { height: calc(var(--u) * 920); } /* магазин не сжимается, если товаров мало */
    .fm-tabs { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 8); margin: calc(var(--u) * 10) 0 calc(var(--u) * 16); }
    .fm-tabs .fm-tab { flex: 1 1 calc(var(--u) * 140); }
    .fm-tabs .fm-tab-row { flex-basis: 100%; } /* отдельной строкой ниже остальных */
    .fm-tab { flex: 1; font: 700 calc(var(--u) * 22) ${FONT}; color: #5e3a17; background: #f0e2c8;
      border: calc(var(--u) * ${WOOD.width}) solid ${WOOD.mid}; border-radius: calc(var(--u) * 14); padding: calc(var(--u) * 12) 0;
      min-height: 44px; cursor: var(--fm-glove-cursor); }
    .fm-tab.fm-tab-on { background: #4caf50; border-color: #2e7d32; color: #fff; }
    .fm-shop { margin-bottom: calc(var(--u) * 16); }
    .fm-grid { --product-gap: calc(var(--u) * 24); display: flex; flex-wrap: wrap;
      justify-content: center; align-items: stretch; gap: calc(var(--u) * 30) var(--product-gap); }
    .fm-card { flex: 0 0 min(calc(var(--u) * 176), calc((100% - 2 * var(--product-gap)) / 3)); --product-width: min(100%, calc(var(--u) * 124)); min-width: 0; padding: calc(var(--u) * 4) 0;
      display: flex; flex-direction: column; align-items: center; gap: calc(var(--u) * 6); }
    .fm-card .fm-btn, .fm-card > .fm-thumb, .fm-card > .fm-upgrade-info, .fm-card > .fm-locked-thumb { width: var(--product-width); box-sizing: border-box; }
    .fm-card .fm-btn { min-height: 44px; padding: calc(var(--u) * 10) calc(var(--u) * 4); font-size: calc(var(--u) * 21); }
    .fm-card .fm-thumb { height: auto; aspect-ratio: 1; }
    .fm-grid-backgrounds {
      --product-gap: calc(var(--u) * 14);
      max-width: calc(var(--u) * 663 + 2 * var(--product-gap));
      margin-inline: auto;
    }
    .fm-land .fm-grid-backgrounds { --product-gap: calc(var(--u) * 46); }
    /* Корзинки: по 3 в ряд, картинки крупнее обычных */
    .fm-grid-baskets {
      --product-gap: calc(var(--u) * 24);
      max-width: calc(var(--u) * 600 + 2 * var(--product-gap));
      margin-inline: auto;
    }
    .fm-grid-baskets > .fm-card { flex-basis: calc((100% - 2 * var(--product-gap)) / 3); --product-width: min(100%, calc(var(--u) * 170)); }
    .fm-grid-backgrounds > .fm-card { flex-basis: calc((100% - 2 * var(--product-gap)) / 3); }
    .fm-grid-backgrounds > .fm-card > .fm-thumb-bg {
      width: 100%;
      aspect-ratio: 221 / 124;
    }
    .fm-card .fm-upgrade-info .fm-thumb { width: 100%; }
    .fm-card .fm-thumb:not(.fm-thumb-avatar, .fm-thumb-portrait) {
      border: calc(var(--u) * 1.5) solid ${WOOD.line}; box-sizing: border-box;
    }
    .fm-shop .fm-card .fm-thumb, .fm-char .fm-card .fm-thumb:not(.fm-thumb-portrait) { /* рюкзак — как магазин */
      border: calc(var(--u) * ${WOOD.width}) solid ${WOOD.mid};
      border-radius: calc(var(--u) * 14);
      box-sizing: border-box;
    }
    .fm-card.fm-hint .fm-thumb { animation: fm-hint 0.8s ease-in-out 3; }
    @keyframes fm-hint {
      0%, 100% { box-shadow: 0 0 0 0 rgba(67, 160, 71, 0); }
      50% { box-shadow: 0 0 0 calc(var(--u) * 5) rgba(67, 160, 71, 0.55), 0 0 calc(var(--u) * 20) rgba(90, 220, 90, 0.7); }
    }
    .fm-card.fm-done { opacity: 0.65; filter: grayscale(1); }
    .fm-locked-thumb { position: relative; }
    .fm-locked-thumb .fm-thumb { width: 100%; opacity: 0.55; filter: grayscale(60%); }
    .fm-locked-thumb .fm-ico { position: absolute; inset: 0; margin: auto; width: 64%; height: 64%; pointer-events: none; }
    .fm-card.fm-locked .fm-card-name { opacity: 0.6; }
    .fm-card-name { text-align: center; font-size: calc(var(--u) * 18); font-weight: 800; line-height: 1.2;
      white-space: pre-line; overflow-wrap: anywhere; min-height: 2.4em; flex: 1; display: grid; place-items: center; }
    .fm-card-selected { display: grid; place-items: center; white-space: nowrap; pointer-events: none; }
    .fm-thumb { display: block; width: calc(var(--u) * 96); height: calc(var(--u) * 96);
      max-width: 100%; object-fit: contain; border-radius: calc(var(--u) * 12); background: #eaf6ff; }
    .fm-upgrade-info { display: block; max-width: 100%; padding: 0; border: 0; background: none;
      cursor: var(--fm-glove-cursor); border-radius: calc(var(--u) * 12); }
    .fm-upgrade-info:focus-visible { outline: 2px solid #6c471f; outline-offset: 2px; }
    .fm-upgrade-tooltip { position: fixed; z-index: 5; pointer-events: none; text-align: left;
      width: max-content; max-width: min(260px, calc(100vw - 24px)); box-sizing: border-box;
      padding: 9px 12px; border-radius: 10px; border: 1px solid ${WOOD.line};
      background: #fff8e8; color: ${TEXT_COLOR}; box-shadow: 0 3px 10px #4a281033;
      font: 600 14px/1.35 ${FONT}; }
    .fm-thumb-avatar { background: transparent; }
    .fm-thumb-portrait { border: calc(var(--u) * ${PORTRAIT_OUTLINE.width}) solid ${PORTRAIT_OUTLINE.line}; box-sizing: border-box; object-fit: cover; }
    .fm-card .fm-thumb.fm-thumb-gold {
      border: calc(var(--u) * ${WOOD.width}) solid transparent; /* толщиной как рамка у фонов */
      border-radius: calc(var(--u) * 14);
      background: ${goldFrameGradient} border-box;
      outline: calc(var(--u) * ${WOOD.lineWidth}) solid ${GOLD_FRAME.line};
    }
    /* VIP в магазине и рюкзаке: по золотой рамке пробегает блик (как в рейтинге). Картинка закрывает середину,
       поэтому полоса света видна только на рамке. Карточки блестят вразнобой (animation-delay из avatarThumb) */
    @media (prefers-reduced-motion: no-preference) {
      .fm-card .fm-thumb.fm-thumb-gold {
        background: linear-gradient(125deg, transparent 42%, rgba(255, 253, 225, 0.95) 50%, transparent 58%) border-box,
          ${goldFrameGradient} border-box;
        background-size: 300% 300%, 100% 100%;
        background-repeat: no-repeat;
        animation: fm-gold-glint 4s linear infinite;
      }
    }
    @keyframes fm-gold-glint {
      0% { background-position: 100% 100%, 0 0; }
      35%, 100% { background-position: 0% 0%, 0 0; }
    }
    .fm-empty { padding: calc(var(--u) * 40) 0; font-size: calc(var(--u) * 26); font-weight: 700; color: #6b5440; }
    .fm-char-wrap .fm-tabs { margin-top: 0; }
    .fm-thumb-icon { display: flex; align-items: center; justify-content: center; font-size: calc(var(--u) * 54); background: #fff3d6; }
    .fm-thumb-boot { padding: calc(var(--u) * 10); }
    .fm-thumb-basket { padding: calc(var(--u) * 6); }
    .fm-sub { font-weight: 800; font-size: calc(var(--u) * 24); text-align: center; margin: calc(var(--u) * 22) 0 calc(var(--u) * 10); }
    .fm-chips { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 8); }
    .fm-size { min-width: calc(var(--u) * 84); height: calc(var(--u) * 58); min-height: 40px; padding: 0 calc(var(--u) * 14);
      border-radius: calc(var(--u) * 16); border: calc(var(--u) * ${WOOD.width}) solid ${WOOD.mid}; background: #fff8e8; color: ${TEXT_COLOR};
      font: 800 calc(var(--u) * 28) ${FONT}; cursor: var(--fm-glove-cursor); }
    .fm-size.fm-on { background: #43a047; border-color: #2e7d32; color: #fff; }
    .fm-size:disabled { opacity: 0.45; }
    .fm-chip { font: 700 calc(var(--u) * 20) ${FONT}; color: #5e3a17; background: #f0e2c8; border: calc(var(--u) * ${WOOD.width}) solid ${WOOD.mid};
      border-radius: calc(var(--u) * 14); padding: calc(var(--u) * 10) calc(var(--u) * 14); min-height: 44px; cursor: var(--fm-glove-cursor); }
    .fm-chip.fm-on { background: #4caf50; border-color: #2e7d32; color: #fff; }
    /* ---- Широкий экран 16:9: шире панели, больше колонок, рюкзак шире ---- */
    .fm-land .fm-panel { width: calc(var(--u) * 600); }
    .fm-land .fm-panel.fm-wide { width: calc(var(--u) * 1240); max-height: calc(var(--u) * 840); }
    .fm-land .fm-panel.fm-fixed { height: calc(var(--u) * 840); }
    .fm-land .fm-char-wrap { text-align: left; }
    .fm-land .fm-quick-controls { left: calc(var(--u) * 14); top: calc(var(--u) * 14); width: calc(var(--u) * 92);
      flex-direction: row; flex-wrap: wrap; justify-content: space-between; gap: calc(var(--u) * 6) 0; }
    /* Широкий экран: кнопка меню — квадрат высотой с панель игрока, звук и музыка — под ней в ряд */
    .fm-land .fm-quick-controls .fm-pause[data-act="pause"] { flex: 0 0 100%; height: calc(var(--u) * 92); font-size: calc(var(--u) * 46);
      border-radius: calc(var(--u) * 16); }
    .fm-land .fm-pause-label { font-size: calc(var(--u) * 19); margin-top: calc(var(--u) * 4); }
    .fm-land .fm-quick-controls .fm-pause { width: calc(var(--u) * 43); height: calc(var(--u) * 40);
      min-width: 0; min-height: 0; border-radius: calc(var(--u) * 7);
      font-size: calc(var(--u) * 19); }
    .fm-land .fm-title { font-size: calc(var(--u) * 52); }
    .fm-title.fm-run-title { font-size: calc(var(--u) * 32); line-height: 1.15; }
    .fm-menu-grid { display: grid; gap: calc(var(--u) * 14); }
    .fm-menu-grid .fm-btn { margin-top: 0; }
    /* На широком экране — три большие плитки в ряд: значок сверху, подпись снизу */
    .fm-land .fm-menu-grid { grid-template-columns: repeat(3, 1fr); }
    .fm-land .fm-menu-grid .fm-btn { display: flex; flex-direction: column; align-items: center; gap: calc(var(--u) * 6);
      font-size: calc(var(--u) * 26); padding: calc(var(--u) * 18) calc(var(--u) * 6); }
    .fm-ico { width: 1.35em; height: 1.35em; object-fit: contain; vertical-align: middle; }
    .fm-land .fm-menu-grid .fm-ico { width: calc(var(--u) * 58); height: calc(var(--u) * 58); }
    .fm-btn[data-act="sound"], .fm-btn[data-act="music"] { display: flex; align-items: center; justify-content: center; gap: 0.25em; }
    .fm-btn[data-act="sound"] .fm-ico, .fm-btn[data-act="music"] .fm-ico { width: 1.65em; height: 1.65em; }
    .fm-btn[data-act="sound"] .fm-ico { transform: translateY(-2%); }
    .fm-btn[aria-pressed="false"] .fm-ico { filter: grayscale(1); opacity: 0.65; }
    .fm-top { list-style: none; margin: 0 0 calc(var(--u) * 24); padding: 0; text-align: left;
      max-height: calc(var(--u) * 520); overflow-y: auto; }
    .fm-panel.fm-wide, .fm-top {
      overflow-y: auto; scrollbar-gutter: stable; padding-inline-end: calc(var(--u) * 22);
    }
    .fm-panel.fm-wide::-webkit-scrollbar, .fm-top::-webkit-scrollbar { width: 16px; }
    .fm-top::-webkit-scrollbar-track {
      border-radius: 10px; background: #815023; border: 2px solid #563319;
    }
    .fm-top::-webkit-scrollbar-thumb {
      background: #65ad39; border: 3px solid #815023; border-radius: 10px;
    }
    .fm-panel.fm-wide::-webkit-scrollbar { width: 18px; }
    .fm-panel.fm-wide::-webkit-scrollbar-track {
      margin-block: 14px;
      background-color: #e7d4b3;
    }
    .fm-panel.fm-wide::-webkit-scrollbar-track, .fm-panel.fm-wide::-webkit-scrollbar-thumb {
      border: 5px solid transparent;
      border-radius: 999px;
      background-clip: padding-box;
    }
    .fm-panel.fm-wide::-webkit-scrollbar-thumb { background-color: #65ad39; }
    @supports not selector(::-webkit-scrollbar) {
      .fm-panel.fm-wide, .fm-top { scrollbar-color: #65ad39 #815023; }
      .fm-panel.fm-wide { scrollbar-width: thin; scrollbar-color: #65ad39 #e7d4b3; }
    }
    .fm-top li { display: flex; align-items: center; gap: calc(var(--u) * 14);
      padding: calc(var(--u) * 10) calc(var(--u) * 14); border-radius: calc(var(--u) * 14);
      font-size: calc(var(--u) * 31); }
    .fm-top li:nth-child(odd) { background: rgba(156, 102, 52, 0.1); }
    .fm-top li.fm-top-new { background: #e6f8dc; outline: calc(var(--u) * 3) solid #43a047; }
    .fm-top-place { width: calc(var(--u) * 44); text-align: center; font-weight: 800; }
    .fm-top-avatar { width: calc(var(--u) * 44); height: calc(var(--u) * 44); flex: 0 0 auto; }
    .fm-top-name { flex: 1; min-width: 0; font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .fm-top-score { font-variant-numeric: tabular-nums; }
    .fm-top-date { color: #6b5440; font-size: calc(var(--u) * 22); }
    .fm-top-empty { justify-content: center; color: #6b5440; }
  `;
  document.head.appendChild(style);
}
