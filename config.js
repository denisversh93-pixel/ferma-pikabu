export const COIN_IMAGE = 'art/coin-windmill.png';

// Конфигурация мини-игры «Ферма: слияние».
// Цепочка уровней: два одинаковых предмета сливаются в следующий по списку.
// radius   — радиус в логических пикселях (игровое поле 540×960),
// points   — очки, которые даются при получении этого уровня слиянием (росток 1, дальше +2 за уровень … золотая тыква 19),
// coins    — монеты за сдачу этого предмета по заказу,
// cooldown — сколько секунд карточка заказа «перезаряжается» после сдачи этого предмета.
// Цены растут плавно (примерно ×1.78 за уровень): редиска 2 монеты … золотая тыква 150.
// Перезарядка: картошка 1 минута, +30 с за каждый уровень … золотая тыква 4 минуты.
// В заказах — только от картошки и выше (семечко, горошек, редиска, морковь не встречаются).

export const LEVELS = [
  { id: 0,  name: 'семечко',       radius: 19,  color: '#d9b77a', points: 0,  coins: 0,   cooldown: 0 },
  { id: 1,  name: 'горошек',       radius: 26,  color: '#8bc34a', points: 1,  coins: 0,   cooldown: 0 },
  { id: 2,  name: 'редиска',       radius: 34,  color: '#e0457b', points: 3,  coins: 2,   cooldown: 0 },
  { id: 3,  name: 'морковь',       radius: 41,  color: '#f57c00', points: 5,  coins: 3,   cooldown: 0 },
  { id: 4,  name: 'картошка',      radius: 50,  color: '#c49a6c', points: 7,  coins: 5,   cooldown: 60 },
  { id: 5,  name: 'помидор',       radius: 60,  color: '#e53935', points: 9,  coins: 9,   cooldown: 90 },
  { id: 6,  name: 'перец',         radius: 70,  shapePoints: 96, color: '#2e9e4f', points: 11, coins: 15,  cooldown: 120 },
  { id: 7,  name: 'кукуруза',      radius: 79,  color: '#f6d743', points: 13, coins: 27,  cooldown: 150 },
  { id: 8,  name: 'капуста',       radius: 91,  color: '#b5e08a', points: 15, coins: 48,  cooldown: 180 },
  { id: 9,  name: 'тыква',         radius: 103, color: '#ff8f1f', points: 17, coins: 84,  cooldown: 210 },
  { id: 10, name: 'золотая тыква', radius: 118, color: '#ffd23f', points: 19, coins: 150, cooldown: 240 },
];

// Камень — препятствие: иногда выпадает вместо обычного предмета (самый маленький размер).
// Два одинаковых камня сливаются в камень побольше — всего 2 раза (sizes — 3 размера).
// Размеры повторяют овощи: sizes — id уровней, чей радиус берётся (росток, редиска, морковь).
// Самый большой камень больше не сливается и лежит, пока его не уберут помощником.
// points — очки за слияние камней, за убранный и собранный камень (как за морковь).
// Заказов на камни нет.
// Камень тяжёлый: density — во сколько раз плотнее овощей (его труднее сдвинуть),
// gravity — добавка к падению за кадр (тянет на дно), upDamp — какая доля скорости вверх
// остаётся за кадр (0.35 — почти не подпрыгивает от ударов, взрывов и «Отсортировать»).
export const STONE = { name: 'камень', color: '#8f8f8f', points: 5, sizes: [1, 2, 3], density: 3, gravity: 0.12, upDamp: 0.35 };
export const PICK_STONE_REWARD = { chance: 0.45, chanceByLevel: [0, 0.20, 0.40, 0.60], coins: [1, 5, 15] };
// Шанс, что следующий предмет окажется камнем, в зависимости от очков (берётся последний подходящий порог).
export const STONE_CHANCES = [
  { score: 1000, chance: 0.05 },
  { score: 2000, chance: 0.10 },
  { score: 3000, chance: 0.20 },
];
// Дальше последнего порога шанс растёт сам: каждые every очков — ещё +add, но не больше max.
// Сейчас: 4000 — 30%, 5000 — 40%, 6000 — 50%, 7000 и дальше — 60%.
export const STONE_CHANCE_MORE = { every: 1000, add: 0.10, max: 0.6 };

// Сколько первых уровней могут выпасть для броска (4 — семечко, росток, редиска, морковь).
export const RANDOM_LEVEL_COUNT = 4;

// Сколько следующих бросков показывать вверху.
export const NEXT_COUNT = 3;

// Бонус, когда сливаются две золотые тыквы (обе исчезают).
export const TOP_MERGE_BONUS = 21;

// Непрерывное касание линии одним предметом до переполнения (3000 = 3 секунды).
// Когда время вышло, игра замирает и предлагает спасти корзинку: «Отсортировать» (если есть в запасе)
// или серп (если куплен и перезаряжен). Если они недоступны — сортировка за рекламу или проигрыш.
export const OVERFLOW_TIME_MS = 3000;
export const OVERFLOW_COUNTDOWN_MS = 2000;
export const IDLE_PAUSE_MS = 10_000;

// Очередь «Дальше»: прозрачность каждого предмета по порядку (1 — непрозрачный)
// и во сколько раз каждый следующий меньше предыдущего (0.85 — на 15% меньше).
export const NEXT_ALPHA = [1, 0.8, 0.6];
export const NEXT_SCALE = 0.85;

// Пауза между бросками, мс.
export const DROP_COOLDOWN_MS = 500;
export const FRUIT_IMPACT_SOUND = { minSpeed: 2.5, intervalMs: 170 };
export const MERGE_SOUND_PITCH_STEP = 1.07;
export const MERGE_SOUND_ORIGINAL_RESULT_LEVEL = 4; // две морковки дают картошку

// Заказы: сколько карточек и из каких уровней (по id, включительно) — случайно, без повторов.
export const ORDER_COUNT = 2;
export const ORDER_MIN_LEVEL = 4; // 4 — картошка
export const ORDER_SECOND_CUSTOMER_LEVEL = 5; // помидор
// Пока открываются новые заказчики: ожидание следующего заказа умножается на это (0.5 — в два раза быстрее)
export const NEW_CUSTOMER_WAIT_MULT = 0.5;
export const ORDER_MAX_LEVEL = 10;
// Цена кнопки «Заменить» у заказа в монетах (0 — бесплатно).
// Спецзаказ: золотая карточка видна только пока заказ ждёт сдачи; время до следующего не показывается
//   (отсчёт идёт только во время игры).
//   firstSec — через сколько секунд после начала новой игры появится первый,
//   afterDoneSec — ожидание следующего после сдачи, afterFailSec — после провала (время вышло).
//   Ожидание ускоряет прокачка «Доставка». Просит два предмета из уже открытых, платит mult × (монеты за оба).
//   timeSec — сколько секунд на сдачу, потом заказ пропадает.
export const SPECIAL_ORDER = { firstSec: 300, afterDoneSec: 300, afterFailSec: 120, timeSec: 60, mult: 2, fertilizer: 1 };

export const ORDER_REPLACE_COST = 0;
// Сколько секунд ждать нового заказа после «Заменить».
// Первые ORDER_REPLACE_FLAT замен за игру — ровно столько, дальше ожидание каждый раз удваивается:
// 1 мин, 1 мин, 2 мин, 4 мин, 8 мин… В новой игре — снова с начала.
// Ожидание нового заказа (и после замены, и после сдачи) можно пропустить за рекламу («Ускорить»).
export const ORDER_REPLACE_COOLDOWN = 60;
export const ORDER_SPEED_REWARD_MULT = 2; // «Ускорить» можно всегда, пока ждём заказ; награда за этот заказ ×2
export const ORDER_REPLACE_FLAT = 2;

// Упругость предметов: 0 — не отскакивают, 1 — отскакивают без потерь.
export const BOUNCE = 0.6;

// Взрыв при слиянии: соседей в радиусе (радиус нового предмета × radiusMul)
// расталкивает от точки слияния; ближе — сильнее. power и lift — в пикселях за кадр.
// lift — насколько подбрасывает вверх сам новый предмет,
// mix  — доля случайного бокового толчка, чтобы предметы перемешивались.
export const MERGE_BLAST = { radiusMul: 3.2, power: 11, lift: 5, mix: 0.8 };

// Комбо: слияния, идущие друг за другом с промежутком меньше windowMs (мс игрового времени).
// Чем длиннее цепочка, тем больше частиц, ярче цвета и крупнее надпись «Комбо ×N!».
// scoreMul — во сколько раз больше очков за слияние в комбо (со второго слияния цепочки).
export const COMBO = { windowMs: 900, scoreMul: 1.5 };

// Помощники (кнопки под ящиком).
//   remove    — «Собрать» (значок — серп): собрать выбранный предмет. За него — очки и монеты, как за
//               выполненный заказ на этот предмет. Собрать можно только то, за что дают монеты
//               (семечко, горошек и камни — нельзя). Бесплатно, но после каждого использования перезарядка
//               растёт: 1-й раз — 1 мин, 2-й — 2 мин, 3-й — 3 мин… (cooldownStepSec). В новой игре — снова с 1 мин.
//   shake     — «Отсортировать»: ящик встряхивается, предметы подлетают и ложатся примерно по размеру, одинаковые — парами вплотную (сливаются). free — бесплатно за игру,
//   stones    — «Убрать камни» (значок — кирка): все камни по очереди, змейкой сверху вниз, рассыпаются в пыль.
//               За каждый — очки. Только покупной (в магазине) или за рекламу.
// Помощники покупаются только в магазине (в меню) за монеты из кошелька (price) и копятся в запасе.
// В игре сначала тратятся бесплатные (free), потом запас; когда пусто — можно получить за рекламу.
//   pick      — «Кирка»: убрать один выбранный камень. Как «Собрать»: бесплатно, с растущей перезарядкой.
//   fertilize — «Удобрение»: выбранный предмет (не камень) становится следующей стадией. Покупное.
// target — инструмент с выбором предмета: collect (что собрать), stone (камень), grow (что вырастить).
// side   — постоянный инструмент в правой колонке, с перезарядкой вместо расходуемого запаса.
export const BOOSTERS = [
  { id: 'remove',    name: 'Собрать',     description: 'Собирает выбранный овощ за монеты и очки.', label: 'серп', icon: '🌾', draw: 'sickle', side: true, target: 'collect', free: Infinity, cooldownStepSec: 60 },
  { id: 'pick',      name: 'Кирка',       description: 'Разбивает выбранный камень и даёт очки. За камень могут выпасть монеты.', label: 'кирка', icon: '⛏️', side: true, target: 'stone', free: Infinity, cooldownStepSec: 60 },
  { id: 'shake',     name: 'Отсортировать', description: 'Перемешивает содержимое корзинки, чтобы одинаковые овощи могли соединиться.', label: 'Сортировка', icon: '🧺', free: 1, price: 100 },
  { id: 'stones',    name: 'Убрать камни', description: 'Убирает все камни из корзинки. За каждый даёт очки и с шансом 45% монеты.', label: 'Убрать камни', icon: '⛏️', free: 0, price: 100 },
  { id: 'fertilize', name: 'Удобрение',   description: 'Повышает уровень выбранного овоща на одну ступень. Можно получить за спецзаказ, вход в игру или рекламу.', label: 'Удобрение', icon: '✨', target: 'grow', free: 0 },
];

// Режим тестирования: true — помощники бесплатные и без перезарядки (на кнопках «∞»).
export const BOOSTERS_UNLIMITED = false;

// «Отсортировать»: ящик трясётся, предметы подлетают и приземляются примерно по размеру —
// крупные вниз, мелкие наверх.
// sortMs — длительность (мс), toss — на сколько пикселей подлетают (мелкие выше, крупные ниже),
// sortNoise — случайность: 0 — строго по размеру, 0.15 — примерно, 0.4 — почти вперемешку,
// wobbles — сколько раз ящик качнётся за это время.
export const SHAKE = { sortMs: 900, toss: 120, sortNoise: 0.15, wobbles: 6 };

// «Желейность»: max — предел ВСЕЙ деформации предмета (0.1 = 10%): удар, покачивание, придавливание и
// растяжение в полёте вместе не больше этого. stiffness/damping — жёсткость и затухание основной пружины.
//   wobble — второе, более мягкое покачивание поперёк удара (share — какая доля толчка ему достаётся):
//            две пружины с разной частотой дают живое «дрожание», как у желе.
//   press  — придавливание: предмет под другими чуть сплющивается (max — до скольких, k — насколько
//            сильно на вес сверху; в долях веса самого предмета). Низ остаётся на месте.
//   stretch — лёгкое вытягивание по скорости при быстром полёте (на 1 пиксель/кадр скорости).
export const JELLY = {
  max: 0.1, stiffness: 650, damping: 15,
  wobble: { stiffness: 280, damping: 9, share: 0.45 },
  press: { max: 0, k: 0.12 }, // придавливание сверху выключено (0); чтобы включить — max: 0.05
  stretch: 0.004,
};

// ---------- Магазин и фермер ----------
// Фоны игрового поля: цвета неба сверху вниз и цвет травы. price 0 — есть с самого начала.
export const BACKGROUNDS = [
  // image — готовая картинка фона (растягивается на весь экран с обрезкой краёв); sky/grass — запасные цвета
  { id: 'starter-yard', name: 'Фермерский двор', price: 0, sky: ['#8dbbea', '#c6e2f6'], grass: '#d3a266', image: 'art/bg/starter-farmyard-refined.png' },
  { id: 'autumn', name: 'Осень',          price: 3000, sky: ['#f6d365', '#fda085'], grass: '#c58b3a', image: 'art/bg/autumn-barn.png' },
  { id: 'day',    name: 'Солнечный день', price: 3000,   sky: ['#9fd8ff', '#d8f1ff'], grass: '#8cc56a', image: 'art/bg/sunflower-farm.png' },
  { id: 'winter', name: 'Зимний хутор', price: 3000, sky: ['#9bcaf6', '#dcecff'], grass: '#e1e9f2', image: 'art/bg/winter-farm.png' },
  { id: 'estate', name: 'Фермерское поместье', price: 3000, sky: ['#83ccff', '#d5f0ff'], grass: '#92bd61', image: 'art/bg/farm-estate.png' },
  { id: 'candy', name: 'Карамельный домик', price: 3000, sky: ['#9dd9ff', '#f8d9eb'], grass: '#b8d580', image: 'art/bg/candy-cottage.png' },
];

// story — две строки про заказчика: показываются на карточке знакомства, когда открывается его аватарка.
// Истории связаны с овощем, за который заказчик открывается (порядок — ORDER_CUSTOMER_IDS ниже):
// Джо картошка, Мэгги помидор, Уолтер перец, Мэй кукуруза, Эрл капуста, Бетти тыква, Хэнк золотая тыква, Дейзи любой.
export const CUSTOMERS = [
  { id: 'hank', name: 'Хэнк', story: 'Мечтает сварить суп из золотой тыквы\nи сделать его главным блюдом таверны.' },
  { id: 'walter', name: 'Уолтер', story: 'Варит острый мёд с перцем\nи продаёт его на ярмарке нарасхват.' },
  { id: 'joe', name: 'Джо', story: 'Каждый вечер жарит картошку с луком\nи зовёт на ужин половину деревни.' },
  { id: 'earl', name: 'Эрл', story: 'Варит наваристые щи из капусты\nи угощает ими друзей после рыбалки.' },
  { id: 'maggie', name: 'Мэгги', story: 'Варит томатный соус для своих пирогов\nпо рецепту, который держит в секрете.' },
  { id: 'daisy', name: 'Дейзи', story: 'Собирает к ярмарке корзины с цветами\nи кладёт в каждую овощ с твоей фермы.' },
  { id: 'may', name: 'Мэй', story: 'Каждую осень закатывает кукурузу,\nчтобы зимой угощать всех соседей.' },
  { id: 'betty', name: 'Бетти', story: 'Печёт тыквенный пирог на ярмарку\nи каждый год берёт за него приз.' },
];

// Приветствия заказчика: маленькое облачко над карточкой, когда он появляется (случайное).
// Без рода (подходят любому заказчику и игроку), без тире.
export const ORDER_GREETINGS = [
  'Привет!', 'Добрый день!', 'Здравствуй!', 'Доброго урожая!', 'Как дела на ферме?',
  'Я за овощами!', 'Есть что-нибудь свежее?', 'Хорошего дня!', 'Вот и я!', 'Привет, как урожай?',
];
// Благодарность заказчика: такое же облачко, когда заказ сдан (случайная фраза, без рода и тире).
export const ORDER_THANKS = [
  'Спасибо!', 'Благодарю!', 'Вот это урожай!', 'То что нужно!', 'Как раз вовремя!',
  'Выглядит отлично!', 'Огромное спасибо!', 'Ты меня выручаешь!', 'Свежее некуда!', 'Приду ещё!',
];
// Последний заказчик цепочки получает случайный овощ.
export const ORDER_CUSTOMER_IDS = ['joe', 'maggie', 'walter', 'may', 'earl', 'betty', 'hank', 'daisy'];
export const DAILY_REWARDS = [
  { coins: 100 },
  { coins: 200, tools: { shake: 1 } },
  { coins: 300, tools: { shake: 3, stones: 1 } },
  { coins: 400, tools: { shake: 5, stones: 2 } },
  { coins: 500, tools: { shake: 7, stones: 4, fertilize: 1 } },
  { coins: 700, tools: { shake: 10, stones: 8, fertilize: 3 } },
  { coins: 1000, tools: { shake: 15, stones: 10, fertilize: 5 } },
];

export const SPECIAL_CUSTOMERS = [
  { id: 'edmund', name: 'Эдмунд', story: 'Устраивает приёмы в старом поместье\nи подаёт гостям только лучшие овощи.' },
  { id: 'rosalinda', name: 'Розалинда', story: 'По выходным зовёт гостей в розовый сад\nи сама готовит для них обед.' },
  { id: 'bennett', name: 'Беннет', story: 'Торгует на городском рынке\nи берёт только отборный урожай.' },
  { id: 'margot', name: 'Марго', story: 'Держит ресторан в городе\nи готова платить вдвое за свежие овощи.' },
];

// Аватарки с ценой 0 доступны в рюкзаке с самого начала.
export const AVATARS = [
  { id: 'player-male', name: 'Фермер', price: 0, portrait: true },
  { id: 'player-female', name: 'Фермерша', price: 0, portrait: true },
  ...ORDER_CUSTOMER_IDS.map((id) => CUSTOMERS.find((customer) => customer.id === id))
    .map((customer) => ({ ...customer, unlockOnOrder: true, portrait: true })),
  // Заказчики спецзаказов — в золотой рамке, как VIP-аватарки
  ...SPECIAL_CUSTOMERS.map((customer) => ({ ...customer, unlockOnOrder: true, portrait: true, goldFrame: true })),
  { id: 'potato-boss', name: 'Картох', price: 1500, portrait: true },
  { id: 'tomato-drama', name: 'Томатос', price: 1500, portrait: true },
  { id: 'pepper-chill', name: 'Перчелл', price: 1500, portrait: true },
  { id: 'corn-poppy', name: 'Кукурузи', price: 1500, portrait: true },
  { id: 'pumpkin-plush', name: 'Тыковка', price: 1500, portrait: true },
  { id: 'millionaire-pig', name: 'Хрюбль', price: 3000, portrait: true },
  { id: 'golden-goose', name: 'Златогусь', price: 3000, portrait: true },
  { id: 'diamond-sheep', name: 'Блёстка', price: 3000, portrait: true },
  { id: 'spa-capybara', name: 'Капи', price: 3000, portrait: true },
  { id: 'carat-hen', name: 'Кокарат', price: 3000, portrait: true },
  { id: 'blogger', name: 'Хайпыч', price: 5000, portrait: true, goldFrame: true },
  { id: 'stylish-grandpa', name: 'Дед Шик', price: 5000, portrait: true, goldFrame: true },
  { id: 'rocker', name: 'Рокси', price: 5000, portrait: true, goldFrame: true },
  { id: 'billionaire', name: 'Мадам Голд', price: 5000, portrait: true, goldFrame: true },
  { id: 'golden-space-farmer', name: 'Астро', price: 5000, portrait: true, goldFrame: true },
];

// Картинки предметов (art/sprites, SVG): lvl00…lvl10 — овощи, stone1…stone3 — камни.
// При загрузке игра подгоняет каждую картинку к кругу предмета:
//   SPRITE_FIT — размер рисунка относительно круга (1 — как были кружки; 1.1 — чуть крупнее, плотнее).
//                «Размер» рисунка считается по среднему удалению его точек от центра,
//                поэтому листья и ботва могут выходить за круг, а сам овощ совпадает с ним,
//   OUTLINE    — единая толщина внешней обводки (в единицах игры): родная обводка картинки срезается
//                и рисуется новая этой толщины — у всех предметов одинаковая. 2.5 — как у семечка.
//                0 — оставить обводку картинок как есть. OUTLINE_COLOR — цвет обводки.
// false в USE_SPRITES — рисовать цветные круги с подписями (как в прототипе).
export const USE_SPRITES = true;
export const SPRITE_FIT = 1.0;
// Форма предметов для физики: true — по силуэту картинки (выпуклый многоугольник),
// false — круги, как в прототипе. SHAPE_POINTS — сколько вершин у формы (больше — точнее, но тяжелее).
export const USE_SHAPES = true;
export const SHAPE_POINTS = 28;
export const OUTLINE = 2.5;
export const OUTLINE_COLOR = '#642a19';
// Цвет тёмного текста интерфейса (как обводка картинок)
export const TEXT_COLOR = '#642a19';
export const PORTRAIT_OUTLINE = { width: 2.5, line: '#642a19' };

// Внешний вид корзинки (ящика). style — узор стенок: planks (доски), wicker (плетение),
// rivets (заклёпки), stripes (полоски). price 0 — есть с самого начала.
// Общая высота игровой зоны относительно её ширины. У каждого PNG свои
// координаты видимых стенок и бортика, чтобы совместить рисунок с игровой зоной.
const CRATE_PLAY_HEIGHT = 893 / 950;
const crateArt = (name, width, height, left, right, lipY) => ({
  src: `art/basket/${name}.png`,
  width, height, left, right, lipY,
  playHeight: CRATE_PLAY_HEIGHT,
});

export const BASKETS = [
  // Цвета запасной отрисовки, пока загружается PNG:
  //   light/mid/dark — рамка (блик, основной, тень), back/backLight/backDark — задняя стенка, grain — прожилки,
  //   stripe — полоски, nail — гвозди и заклёпки, shade — тень внутри,
//   shine — самый светлый перелив золота (backShine — он же на задней стенке)
  { id: 'wood',   name: 'Простой деревянный ящик',   price: 0,   style: 'crate',
    crate: { kind: 'wood', light: '#f7bf72', mid: '#dc8a3e', dark: '#9a5222', back: '#80502a', backLight: '#9d6538', grain: 'rgba(110, 55, 20, 0.5)' },
    art: crateArt('yashchik-prostoy', 1178, 1315, 65, 1110, 1161) },
  { id: 'wicker', name: 'Плетёная корзинка', price: 1500, style: 'crate',
    crate: { kind: 'wicker', light: '#f6d48e', mid: '#d9a95a', dark: '#94642a', back: '#7f5526', backLight: '#a3743a', backDark: '#4f3212', grain: 'rgba(110, 72, 25, 0.6)' },
    art: crateArt('yashchik-pletenyy', 1068, 1224, 49, 1018, 1023) },
  { id: 'oakCrate', name: 'Дощатый ящик', price: 1500, style: 'crate',
    crate: { kind: 'wood', light: '#d7a26c', mid: '#ae7745', dark: '#75451f', back: '#80502a', backLight: '#a06b3c', grain: 'rgba(110, 55, 20, 0.5)' },
    art: crateArt('yashchik-sredniy', 1126, 1238, 87, 1037, 1064) },
  { id: 'metal',  name: 'Железный ящик',    price: 1500, style: 'crate',
    crate: { kind: 'metal', light: '#e9eef2', mid: '#b2bcc5', dark: '#6f7b86', back: '#7d8892', backLight: '#a9b3bc', nail: '#56616b', shade: 'rgba(20, 28, 36, 0.4)' },
    art: crateArt('yashchik-zheleznyy', 1203, 1289, 72, 1130, 1058) },
  { id: 'gold',   name: 'Золотой ящик с бриллиантами',           price: 1500, style: 'crate',
    crate: { kind: 'gold', light: '#ffdf5e', mid: '#e8a910', dark: '#8f5f00', shine: '#fff6c4', back: '#6e4a04', backLight: '#8f640e', backShine: '#b08a2e', backDark: '#3a2600', nail: '#8a6400', shade: 'rgba(90, 55, 0, 0.4)' },
    art: crateArt('yashchik-zolotoy', 1199, 1312, 91, 1109, 1127) },
  { id: 'candy',  name: 'Карамельный ящик',       price: 1500, style: 'crate',
    crate: { kind: 'candy', light: '#ffc1d4', mid: '#ff86ab', dark: '#d9507a', back: '#f7a5c0', backLight: '#ffc6d8', stripe: 'rgba(255, 255, 255, 0.85)', stripeBack: 'rgba(255, 255, 255, 0.28)', shade: 'rgba(150, 30, 70, 0.3)' },
    art: crateArt('yashchik-karamelnyy', 1194, 1317, 89, 1104, 1133) },
];

// Прокачка корзинки — уровни размера (ниже, BASKET_LEVELS). width/height — во сколько раз от исходного ящика 410×520.
// Все начинают с первого; следующий уровень покупается в магазине («Прокачка»), действует с новой игры.
// Прокачка инструментов (вкладка «Прокачка» в магазине), покупается по порядку.
//   sickle — серп: 1-й уровень открывает «Собрать», дальше каждый уменьшает перезарядку на cut. blade — цвет лезвия.
//   pick   — кирка: 1-й уровень открывает «Кирку», дальше каждый уменьшает её перезарядку на cut.
//   delivery — доставка: каждый уровень на cut быстрее появляется новый заказ.
export const TOOL_UPGRADES = {
  coinBonusPct: { sickle: 10, delivery: 10 }, // прибавка в процентах за ступень
  cut: 0.2, // −20% за уровень: серп, кирка и доставка — до −60%
  // Серп: 1-й уровень есть у всех с начала игры (его цена не используется), дальше прокачка −cut за уровень (до −60%)
  sickle: [
    { name: 'Железный серп',  buyName: 'Серп', price: 200, blade: ['#e8ecef', '#aab4bd', '#5f6b75'] },
    { name: 'Стальной серп',  price: 400,  blade: ['#ffffff', '#cfd8e0', '#6f7d89'] },
    { name: 'Золотой серп',   price: 800, blade: ['#fff6c4', '#ffd54a', '#b07f05'] },
    { name: 'Алмазный серп',  price: 1600, blade: ['#f0fdff', '#8fe3ff', '#2b8fc4'] },
  ],
  // Кирка: 1-й уровень есть у всех с начала игры (его цена не используется), дальше прокачка −cut за уровень (до −60%)
  pick: [
    { name: 'Деревянная кирка', buyName: 'Кирка', price: 300 },
    { name: 'Железная кирка',   price: 600 },
    { name: 'Золотая кирка',    price: 1000 },
    { name: 'Алмазная кирка',   price: 1800 },
  ],
  // Доставка: каждый уровень сокращает ожидание нового заказа (после сдачи и после замены) на cut
  delivery: [
    { name: 'Тачка',               price: 600,  icon: '🛒' },
    { name: 'Телега с лошадкой',   price: 1200, icon: '🐴' },
    { name: 'Фермерский грузовичок', price: 3400, icon: '🚚' },
  ],
};
// Лезвие серпа до прокачки — простое железо
export const SICKLE_BASE_BLADE = ['#e8ecef', '#aab4bd', '#5f6b75'];

// Коэффициенты размеров S, M и L относительно базовых габаритов ящика.
export const BASKET_LEVELS = [
  { name: 'Маленькая', width: 1.3 * 0.625, height: 0.625, price: 0 },
  { name: 'Средняя',   width: 1.3 * 0.75,  height: 0.75,  price: 400 },
  { name: 'Большая',   width: 1.3 * 0.875, height: 0.875, price: 1000 },
];
