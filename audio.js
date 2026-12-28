// Звук и музыка мини-игры.
// Музыка — треки из sounds/Music/, авторы звуковых эффектов — в sounds/CREDITS.txt.
// Если файл не загрузился (нет сети, браузер не умеет OGG и т.п.) — играет запасной
// звук, сгенерированный через Web Audio API.
//
// Использование:
//   const audio = createAudio({ soundKey, musicKey });
//   audio.unlock();             // по первому нажатию игрока (так требует браузер)
//   audio.play('merge', 3);     // звук; второй аргумент — уровень (для высоты тона)
//   audio.setSound(false);      // звуки вкл/выкл (сохраняется в localStorage)
//   audio.setMusic(false);      // музыка вкл/выкл (сохраняется в localStorage)
//   audio.hold('ad', true);     // временно заглушить всё (реклама, свёрнутая вкладка, пауза…)

import { MERGE_SOUND_ORIGINAL_RESULT_LEVEL, MERGE_SOUND_PITCH_STEP } from './config.js';

export function createAudio({ soundKey = 'ferma-merge-sound', musicKey = 'ferma-merge-music' } = {}) {
  let ctx = null;
  let master = null;
  let sfxGain = null;
  let musicGain = null;
  let soundOn = loadFlag(soundKey);
  let musicOn = loadFlag(musicKey);
  const holds = new Set(); // причины, по которым звук сейчас заглушён

  // ---------- Файлы ----------
  // Звуки: имя → файл. rate — высота тона (1 — как в файле), vol — громкость.
  // Если вариантов несколько (files) — каждый раз берётся случайный, чтобы звук не надоедал.
  const SFX_FILES = {
    // Для слияния («собрал урожай»): шорох травы + мягкий хлопок (Kenney Impact Sounds)
    grass: { files: [0, 1, 2, 3, 4].map((i) => `footstep_grass_00${i}.wav`), vol: 0.9 },
    soft: { files: [0, 1, 2, 3, 4].map((i) => `impact_soft_medium_00${i}.wav`), vol: 0.8 },
    merge: { file: 'ferma-vegetable-merge-90ms.wav', vol: 0.9 },
    drop: { file: 'drop_002.wav', vol: 0.7 },
    fruitImpact: { file: 'fruit-impact.wav', vol: 0.52 },
    pickaxeHit: { file: 'pickaxe-hit.wav', vol: 0.8 },
    stoneCrumble: { file: 'stone-crumble.wav', vol: 0.26 },
    coin: { file: 'coin-short-1250ms.wav', vol: 0.9 },
    sickleHarvest: { file: 'sickle-harvest.wav', vol: 0.75 },
    booster: { file: 'maximize_006.wav', vol: 0.7 },
    remove: { file: 'minimize_003.wav', vol: 0.7 },
    click: { file: 'click_002.wav', vol: 0.6 },
    orderReady: { file: 'guitar-notification-alert.wav', vol: 0.65 },
    overflowTimer: { file: 'overflow-tick-tock-3s.wav', vol: 0.5, loop: true },
    win: { file: 'confirmation_002.wav', vol: 0.8 },
  };
  const MUSIC_FILES = [
    'Music/Утро на ферме.mp3',
    'Music/Вечер на ферме.mp3',
    'Music/Ночь на ферме.mp3',
  ];
  const soundUrl = (name) => new URL(`./sounds/${name}`, import.meta.url).href;
  const buffers = {};        // загруженные звуки
  let loading = false;
  let musicEl = null;        // <audio> с фоновой музыкой
  let musicIndex = 0;
  const failedTracks = new Set();

  // Загружаем звуки один раз, после первого нажатия игрока
  function loadFiles() {
    if (loading || !ctx) return;
    loading = true;
    for (const [name, def] of Object.entries(SFX_FILES)) {
      for (const file of def.files || [def.file]) {
        fetch(soundUrl(file))
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
          .then((data) => ctx.decodeAudioData(data))
          .then((buf) => { (buffers[name] ||= []).push(buf); })
          .catch(() => { /* останется запасной звук */ });
      }
    }
    // Музыка идёт потоком через один проигрыватель.
    musicEl = document.createElement('audio');
    musicEl.preload = 'auto';
    musicEl.addEventListener('ended', nextMusicTrack);
    musicEl.addEventListener('error', () => {
      if (!ctx) return;
      failedTracks.add(musicIndex);
      nextMusicTrack();
    });
    musicEl.src = soundUrl(MUSIC_FILES[musicIndex]);
    try {
      ctx.createMediaElementSource(musicEl).connect(musicGain);
    } catch {
      musicEl.volume = musicGain.gain.value;
    }
  }

  // dur — обрезать звук до dur секунд с плавным затуханием (0 — играть целиком)
  function playBuffer(name, rate = 1, delay = 0, dur = 0) {
    const def = SFX_FILES[name];
    const list = buffers[name];
    const src = ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.loop = def.loop ?? false;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = def.vol;
    src.connect(g);
    g.connect(sfxGain);
    const t = ctx.currentTime + delay;
    src.start(t);
    if (dur > 0) {
      g.gain.setValueAtTime(def.vol, t + dur * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.stop(t + dur + 0.02);
    }
    return src;
  }

  function loadFlag(key) {
    try {
      return localStorage.getItem(key) !== '0';
    } catch {
      return true;
    }
  }
  function saveFlag(key, on) {
    try {
      localStorage.setItem(key, on ? '1' : '0');
    } catch {
      /* не сохраняем */
    }
  }

  // Браузер разрешает звук только после действия игрока — вызываем по нажатию «Играть»
  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
      sfxGain = ctx.createGain();
      sfxGain.connect(master);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.24;
      musicGain.connect(master);
      loadFiles();
    }
    apply();
  }

  // Применяем текущие настройки: громкость, пауза контекста, музыка
  function apply() {
    if (!ctx) return;
    const silent = holds.size > 0;
    master.gain.setTargetAtTime(silent ? 0 : 1, ctx.currentTime, 0.05);
    sfxGain.gain.value = soundOn ? 1 : 0;
    if (silent) {
      // Полностью останавливаем звук (свёрнутая вкладка, реклама)
      if (ctx.state === 'running') ctx.suspend().catch(() => {});
      stopMusic();
    } else {
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      if (musicOn) startMusic();
      else stopMusic();
    }
  }

  // ---------- Звуки ----------
  // Шорох листвы/колосьев: короткий всплеск шума через полосовой фильтр
  let noiseBuf = null;
  function rustle(dur, { vol = 0.25, freq = 3200, delay = 0 } = {}) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t);
    bp.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(sfxGain);
    src.start(t, Math.random() * 0.2);
    src.stop(t + dur + 0.02);
  }

  // «Собрал урожай»: один короткий звук — шорох и мягкий хлопок одновременно.
  // Шорох обрезан до 0,22 с (в файле шаг по траве длиной ~0,7 с — звучал бы как второй звук).
  // Чем крупнее предмет, тем ниже звук.
  function harvestSound(level) {
    const k = Math.pow(MERGE_SOUND_PITCH_STEP, level);
    if (buffers.grass && buffers.soft) {
      playBuffer('grass', 1.15 / Math.sqrt(k), 0, 0.22);
      playBuffer('soft', 1.25 / k);
    } else {
      // Запасной вариант без файлов
      rustle(0.16, { vol: 0.22, freq: 3400 / Math.sqrt(k) });
      tone(330 / k, 0.14, { type: 'sine', vol: 0.32, to: 140 / k });
    }
  }

  function tone(freq, dur, { type = 'sine', vol = 0.2, to = null, delay = 0 } = {}) {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function play(name, level = 0, delay = 0) {
    if (!ctx || !soundOn || holds.size > 0) return;
    if (name === 'pickaxeHit' && buffers.stoneCrumble) {
      playBuffer('stoneCrumble', 1, 0.125);
    }
    // Есть загруженный файл — играем его
    const orderCoin = name === 'orderCoin';
    const sample = orderCoin ? 'coin' : name;
    if (buffers[sample]) {
      const rate = name === 'merge'
        ? MERGE_SOUND_PITCH_STEP ** (MERGE_SOUND_ORIGINAL_RESULT_LEVEL - level)
        : (SFX_FILES[sample].rate ?? 1);
      return playBuffer(sample, orderCoin ? rate * 0.84 : rate, delay);
    }
    // Иначе — запасной сгенерированный звук
    switch (name) {
      case 'pickaxeHit':
        if (buffers.soft) playBuffer('soft');
        break;
      case 'drop': // мягкий «тук»
        tone(220, 0.12, { type: 'sine', vol: 0.25, to: 110 });
        break;
      case 'merge': // слияние — звук «собрал урожай»
        harvestSound(level);
        break;
      case 'merge-old': { // прежний «чпок» (оставлен на случай, если захочется вернуть)
        const f = 620 / Math.pow(1.1, level);
        tone(f, 0.16, { type: 'triangle', vol: 0.25, to: f * 1.8 });
        tone(f * 2, 0.1, { type: 'sine', vol: 0.08, delay: 0.04 });
        break;
      }
      case 'orderCoin':
      case 'coin':
        tone(988, 0.09, { type: 'square', vol: 0.07, delay });
        tone(1319, orderCoin ? 0.23 : 0.18, { type: 'square', vol: 0.07, delay: delay + 0.08 });
        break;
      case 'booster': // «вжух»
        tone(200, 0.35, { type: 'sawtooth', vol: 0.06, to: 900 });
        tone(400, 0.3, { type: 'triangle', vol: 0.1, to: 1200, delay: 0.05 });
        break;
      case 'remove': // «пуф»
        tone(500, 0.15, { type: 'triangle', vol: 0.18, to: 120 });
        break;
      case 'click':
        tone(700, 0.05, { type: 'sine', vol: 0.15 });
        break;
      case 'gameover':
        // Мягкие нисходящие ноты с тихим обертоном, как деревянные клавиши.
        [392, 329.63, 261.63].forEach((freq, i) => {
          const start = delay + i * 0.12;
          tone(freq, i === 2 ? 0.32 : 0.21, { vol: 0.21, delay: start });
          tone(freq * 2, 0.085, { vol: 0.045, delay: start });
        });
        break;
      case 'win': // восходящая (второй шанс, ×2 монеты)
        [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.15, delay: i * 0.09 }));
        break;
      default:
        break;
    }
  }

  // ---------- Музыка ----------
  function nextMusicTrack() {
    if (!musicEl || failedTracks.size === MUSIC_FILES.length) return;
    do {
      musicIndex = (musicIndex + 1) % MUSIC_FILES.length;
    } while (failedTracks.has(musicIndex));
    musicEl.src = soundUrl(MUSIC_FILES[musicIndex]);
    startMusic();
  }

  function startMusic() {
    if (!ctx || !musicOn || holds.size || !musicEl?.paused || failedTracks.has(musicIndex)) return;
    musicEl.play().catch(() => { /* Браузер может ждать следующего нажатия игрока. */ });
  }

  function stopMusic() {
    musicEl?.pause();
  }

  return {
    unlock,
    play,
    isSoundOn: () => soundOn,
    isMusicOn: () => musicOn,
    setSound(on) {
      soundOn = on;
      saveFlag(soundKey, on);
      apply();
    },
    setMusic(on) {
      musicOn = on;
      saveFlag(musicKey, on);
      apply();
    },
    // Заглушить/вернуть звук по причине (например 'ad', 'hidden'); звук идёт, только когда причин нет
    hold(reason, on) {
      if (on) holds.add(reason);
      else holds.delete(reason);
      apply();
    },
    destroy() {
      stopMusic();
      if (musicEl) {
        musicEl.removeAttribute('src');
        musicEl.load();
        musicEl = null;
      }
      if (ctx) ctx.close().catch(() => {});
      ctx = null;
    },
  };
}
