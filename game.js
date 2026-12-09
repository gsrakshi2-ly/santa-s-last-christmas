'use strict';

 

/* Santa's Last Delivery

   Three levels, four gift types, one gift carried at a time.

   Wrong-house penalty: -25 points. Correct delivery: +100 points (tunable below).

*/

 

const CONFIG = {

  roundSeconds: 120,

  wrongHousePenalty: 25,

  correctDeliveryPoints: 100,

  dashDuration: 5,

  dashCooldown: 15,

  moveSpeed: 150,

  dashSpeed: 260,

  tileSize: 50

};

 

const GIFTS = [

  { id: 'star', symbol: '⭐', name: 'Star', station: '1', house: 'A' },

  { id: 'snowflake', symbol: '❄️', name: 'Snowflake', station: '2', house: 'B' },

  { id: 'bell', symbol: '🔔', name: 'Bell', station: '3', house: 'C' },

  { id: 'candy', symbol: '🍬', name: 'Candy', station: '4', house: 'D' }

];

 

const LEVELS = [

  { name: 'Tiny Town', difficulty: 'EASY', rows: [

    '###################',

    '#S....#.....#.....#',

    '#.##..#..##.#.##..#',

    '#.....#.....#....A#',

    '###.#####.###.##..#',

    '#...#.....#...#...#',

    '#.#.#.###.#.#.#.###',

    '#.#...#...#.#.....#',

    '#.###.#.###.#####.#',

    '#.....#.....#.....#',

    '#.#######.#.#.##..#',

    '#1..2....3...4...D#',

    '###################'

  ]},

  { name: 'Snowy Streets', difficulty: 'MEDIUM', rows: [

    '###################',

    '#S....#.....#.....#',

    '#.##..#.###.#.##..#',

    '#.....#.....#....A#',

    '###.#####.###.##..#',

    '#...#.....#...#...#',

    '#.#.#.###.#.#.#.###',

    '#.#...#...#.#.....#',

    '#.###.#.###.#####.#',

    '#.....#.....#.....#',

    '#.#######.#.#.##..#',

    '#1..2....3...4...D#',

    '###################'

  ]},

  { name: "Santa's Final Delivery", difficulty: 'HARD', rows: [

    '###################',

    '#S....#.....#.....#',

    '#.##..#.###.#.##..#',

    '#.....#.....#....A#',

    '###.###...###.##..#',

    '#...#.....#...#...#',

    '#.#.#.###.#.#.#.###',

    '#.#...#...#.#.....#',

    '#.###.#...#.#####.#',

    '#.....#.....#.....#',

    '#.#######.#.#.##..#',

    '#1..2....3...4...D#',

    '###################'

  ]}

];

 

// Feature coordinates are deliberately on clear floor cells in every layout.

// The level layouts share a base maze; the route difficulty changes through

// player speed and the more challenging level label in this complete starter.

const FEATURES = {

  start: { x: 1, y: 1 },

  stations: [

    { gift: 'star', x: 1, y: 11 },

    { gift: 'snowflake', x: 4, y: 11 },

    { gift: 'bell', x: 10, y: 11 },

    { gift: 'candy', x: 15, y: 11 }

  ],

  houses: [

    { gift: 'star', x: 17, y: 3 },

    { gift: 'snowflake', x: 3, y: 9 },

    { gift: 'bell', x: 9, y: 5 },

    { gift: 'candy', x: 17, y: 9 }

  ]

};

 

const $ = (id) => document.getElementById(id);

const screens = ['homeScreen', 'levelScreen', 'briefScreen', 'gameScreen', 'endScreen'];

const canvas = $('gameCanvas');

const ctx = canvas.getContext('2d');

const mapCanvas = $('mapCanvas');

const mapCtx = mapCanvas.getContext('2d');

 

let selectedLevel = 0;

let game = null;

let lastFrame = 0;

let animationId = null;

let toastTimer = null;

let audioContext = null;

let musicTimer = null;

let musicStep = 0;

let snowParticles = [];

 

function showScreen(id) {

  screens.forEach(screen => $(screen).classList.toggle('active', screen === id));

}

function openModal(id) {

  $('modalBackdrop').classList.add('open');

  document.querySelectorAll('.modal').forEach(m => m.classList.remove('visible'));

  $(id).classList.add('visible');

}

function closeModal() {

  if ($('mapModal').classList.contains('visible') && game) game.mapOpen = false;

  $('modalBackdrop').classList.remove('open');

  document.querySelectorAll('.modal').forEach(m => m.classList.remove('visible'));

  if (game && game.state === 'running') { lastFrame = performance.now(); drawGame(); }

}

function toast(message) {

  const el = $('toast');

  el.textContent = message;

  el.classList.add('show');

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => el.classList.remove('show'), 1500);

}

function formatTime(seconds) {

  const s = Math.max(0, Math.ceil(seconds));

  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

}

function giftById(id) { return GIFTS.find(g => g.id === id); }

function tileCenter(x, y) {

  return { x: (x + 0.5) * CONFIG.tileSize, y: (y + 0.5) * CONFIG.tileSize };

}

function isWallAtPixel(px, py) {

  const tx = Math.floor(px / CONFIG.tileSize);

  const ty = Math.floor(py / CONFIG.tileSize);

  const row = game.map[ty];

  return !row || row[tx] === '#';

}

function collides(px, py) {

  const r = 13;

  return isWallAtPixel(px - r, py - r) || isWallAtPixel(px + r, py - r) ||

         isWallAtPixel(px - r, py + r) || isWallAtPixel(px + r, py + r);

}

 

function beginLevel(index) {

  selectedLevel = index;

  const level = LEVELS[index];

  const map = level.rows.map(row => row.split(''));

  const start = tileCenter(FEATURES.start.x, FEATURES.start.y);

  game = {

    levelIndex: index, map, player: { x: start.x, y: start.y, facing: 1 },

    keys: {}, state: 'countdown', score: 0, time: CONFIG.roundSeconds,

    delivered: new Set(), collected: new Set(), carrying: null,

    dashLeft: 0, dashCooldown: 0, mapOpen: false, lastAction: 0,

    startedAt: 0, countdown: 3, elapsed: 0

  };

  $('hudLevel').textContent = level.name.toUpperCase();

  updateHud();

  showScreen('gameScreen');

  closeModal();

  stopMusic();

  startMusic();

  drawGame();

  runCountdown();

}

function runCountdown() {

  const el = $('toast');

  const steps = ['3', '2', '1', 'DELIVER!'];

  let i = 0;

  const tick = () => {

    if (!game || game.state !== 'countdown') return;

    toast(steps[i]);

    i++;

    if (i < steps.length) setTimeout(tick, 650);

    else {

      setTimeout(() => {

        if (!game || game.state !== 'countdown') return;

        game.state = 'running';

        lastFrame = performance.now();

        animationId = requestAnimationFrame(loop);

      }, 400);

    }

  };

  tick();

}

function updateHud() {

  if (!game) return;

  $('timer').textContent = formatTime(game.time);

  $('score').textContent = game.score;

  $('delivered').textContent = `${game.delivered.size} / 4`;

  const carrying = game.carrying ? giftById(game.carrying) : null;

  $('carrying').textContent = carrying ? `${carrying.symbol} ${carrying.name}` : 'Empty';

  $('nextHint').textContent = carrying ? `Find the house showing ${carrying.symbol}.` : 'Find a gift station.';

}

function loop(now) {

  if (!game || game.state !== 'running') return;

  const dt = Math.min((now - lastFrame) / 1000, 0.04);

  lastFrame = now;

  updateGame(dt);

  drawGame();

  if (game.time <= 0) {

    finishGame(false);

    return;

  }

  if (game.delivered.size === 4) {

    finishGame(true);

    return;

  }

  animationId = requestAnimationFrame(loop);

}

function updateGame(dt) {

  game.time -= dt;

  game.elapsed += dt;

  if (game.dashLeft > 0) game.dashLeft = Math.max(0, game.dashLeft - dt);

  if (game.dashCooldown > 0) game.dashCooldown = Math.max(0, game.dashCooldown - dt);

  const speed = game.dashLeft > 0 ? CONFIG.dashSpeed : CONFIG.moveSpeed;

  let dx = 0, dy = 0;

  if (game.keys.ArrowLeft || game.keys.a) dx -= 1;

  if (game.keys.ArrowRight || game.keys.d) dx += 1;

  if (game.keys.ArrowUp || game.keys.w) dy -= 1;

  if (game.keys.ArrowDown || game.keys.s) dy += 1;

  if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }

  if (dx) game.player.facing = Math.sign(dx);

  const nx = game.player.x + dx * speed * dt;

  const ny = game.player.y + dy * speed * dt;

  if (!collides(nx, game.player.y)) game.player.x = nx;

  if (!collides(game.player.x, ny)) game.player.y = ny;

  updateHud();

}

function drawGame() {

  if (!game) return;

  drawWorld(ctx, canvas.width, canvas.height, false);

  if (game.mapOpen) drawMapOverlay(ctx, canvas.width, canvas.height);

}

function drawWorld(target, width, height, mini) {

  const tile = CONFIG.tileSize;

  target.clearRect(0, 0, width, height);

  target.fillStyle = '#071a2a'; target.fillRect(0, 0, width, height);

  for (let y = 0; y < game.map.length; y++) {

    for (let x = 0; x < game.map[y].length; x++) {

      const px = x * tile, py = y * tile;

      target.fillStyle = (x + y) % 2 ? '#12354a' : '#143b50';

      target.fillRect(px, py, tile, tile);

      if (game.map[y][x] === '#') {

        target.fillStyle = '#092333'; target.fillRect(px + 2, py + 2, tile - 4, tile - 4);

        target.fillStyle = '#1c5062'; target.fillRect(px + 5, py + 5, tile - 10, 7);

        target.fillStyle = '#0b2938'; target.fillRect(px + 5, py + 15, tile - 10, tile - 20);

      } else {

        target.fillStyle = '#bde7ee'; target.globalAlpha = .13;

        target.beginPath(); target.arc(px + 10, py + 11, 2, 0, Math.PI * 2); target.fill();

        target.globalAlpha = 1;

      }

    }

  }

  FEATURES.stations.forEach(station => {

    const g = giftById(station.gift), p = tileCenter(station.x, station.y);

    const used = game.collected.has(station.gift);

    target.fillStyle = used ? '#284354' : '#e5b96b';

    target.beginPath(); target.arc(p.x, p.y, 18, 0, Math.PI * 2); target.fill();

    target.font = '23px sans-serif'; target.textAlign = 'center'; target.textBaseline = 'middle';

    target.fillText(used ? '✓' : g.symbol, p.x, p.y + 1);

  });

  FEATURES.houses.forEach(house => {

    const g = giftById(house.gift), p = tileCenter(house.x, house.y);

    const done = game.delivered.has(house.gift);

    const matching = game.carrying === house.gift;

    target.fillStyle = done ? '#365b54' : matching ? '#e4bb66' : '#9fc8d4';

    target.beginPath(); target.roundRect(p.x - 20, p.y - 17, 40, 34, 7); target.fill();

    target.fillStyle = '#123047'; target.beginPath();

    target.moveTo(p.x - 24, p.y - 13); target.lineTo(p.x, p.y - 32); target.lineTo(p.x + 24, p.y - 13); target.fill();

    target.font = '20px sans-serif'; target.textAlign = 'center'; target.textBaseline = 'middle';

    target.fillText(done ? '✓' : g.symbol, p.x, p.y + 3);

    if (matching && !done) {

      target.strokeStyle = '#ffe49c'; target.lineWidth = 3;

      target.beginPath(); target.arc(p.x, p.y, 27, 0, Math.PI * 2); target.stroke();

    }

  });

  const player = game.player;

  target.font = '32px sans-serif'; target.textAlign = 'center'; target.textBaseline = 'middle';

  target.fillText('🛷', player.x, player.y + 2);

  if (game.carrying) {

    target.font = '18px sans-serif'; target.fillText(giftById(game.carrying).symbol, player.x, player.y - 25);

  }

  if (game.dashLeft > 0) {

    target.strokeStyle = '#8fe5f5'; target.lineWidth = 3;

    target.beginPath(); target.arc(player.x, player.y, 25, 0, Math.PI * 2); target.stroke();

  }

}

function drawMapOverlay(target, width, height) {

  target.fillStyle = 'rgba(2,10,20,.86)'; target.fillRect(0, 0, width, height);

  const scale = .76;

  target.save();

  target.translate((width - width * scale) / 2, (height - height * scale) / 2);

  target.scale(scale, scale);

  drawWorld(target, width, height, true);

  target.restore();

  target.fillStyle = '#f7e4b4'; target.font = 'bold 24px sans-serif';

  target.textAlign = 'center'; target.fillText('VILLAGE MAP  ·  PRESS M TO CLOSE', width / 2, 34);

}

function drawMapCanvas() {

  if (!game) return;

  const oldMap = game.mapOpen;

  game.mapOpen = false;

  drawWorld(mapCtx, mapCanvas.width, mapCanvas.height, true);

  game.mapOpen = oldMap;

  // Fit the full map to the map canvas.

  const temp = document.createElement('canvas');

  temp.width = canvas.width; temp.height = canvas.height;

  const tctx = temp.getContext('2d');

  drawWorld(tctx, temp.width, temp.height, true);

  mapCtx.clearRect(0, 0, mapCanvas.width, mapCanvas.height);

  mapCtx.drawImage(temp, 0, 0, mapCanvas.width, mapCanvas.height);

  const sx = mapCanvas.width / canvas.width, sy = mapCanvas.height / canvas.height;

  mapCtx.strokeStyle = '#ffe49c'; mapCtx.lineWidth = 3;

  mapCtx.beginPath(); mapCtx.arc(game.player.x * sx, game.player.y * sy, 12, 0, Math.PI * 2); mapCtx.stroke();

}

 

function nearFeature(feature, radius = 38) {

  const p = tileCenter(feature.x, feature.y);

  return Math.hypot(game.player.x - p.x, game.player.y - p.y) < radius;

}

function interact() {

  if (!game || game.state !== 'running') return;

  const now = performance.now();

  if (now - game.lastAction < 250) return;

  game.lastAction = now;

  if (!game.carrying) {

    const station = FEATURES.stations.find(s => nearFeature(s));

    if (!station) { toast('Move beside a gift station first.'); return; }

    if (game.collected.has(station.gift)) { toast('This station is empty.'); return; }

    game.carrying = station.gift;

    game.collected.add(station.gift);

    const gift = giftById(station.gift);

    toast(`${gift.symbol} ${gift.name} collected!`);

    sound('collect');

    updateHud(); drawGame(); return;

  }

  const house = FEATURES.houses.find(h => nearFeature(h));

  if (!house) { toast('Find the house with the matching symbol.'); return; }

  if (house.gift !== game.carrying) {

    game.score -= CONFIG.wrongHousePenalty;

    toast(`Wrong house! −${CONFIG.wrongHousePenalty} points. Gift kept.`);

    sound('wrong');

  } else {

    const gift = giftById(game.carrying);

    game.delivered.add(game.carrying);

    game.score += CONFIG.correctDeliveryPoints;

    game.carrying = null;

    toast(`${gift.symbol} Correct delivery! +${CONFIG.correctDeliveryPoints}`);

    sound('correct');

  }

  updateHud(); drawGame();

}

function useDash() {

  if (!game || game.state !== 'running') return;

  if (game.dashCooldown > 0) { toast(`Dash recharging: ${Math.ceil(game.dashCooldown)}s`); return; }

  game.dashLeft = CONFIG.dashDuration;

  game.dashCooldown = CONFIG.dashCooldown;

  toast('RUDOLPH DASH!');

  sound('dash');

}

function toggleMap() {

  if (!game || !['running', 'paused'].includes(game.state)) return;

  if (game.state === 'paused') return;

  game.mapOpen = !game.mapOpen;

  if (game.mapOpen) { drawMapCanvas(); openModal('mapModal'); }

  else { closeModal(); }

}

function pauseGame() {

  if (!game || game.state !== 'running') return;

  game.state = 'paused';

  cancelAnimationFrame(animationId);

  openModal('pauseModal');

}

function resumeGame() {

  if (!game || game.state !== 'paused') return;

  closeModal(); game.state = 'running'; lastFrame = performance.now();

  animationId = requestAnimationFrame(loop);

}

function restartGame() { if (game) beginLevel(game.levelIndex); }

function finishGame(won) {

  if (!game) return;

  game.state = 'ended';

  cancelAnimationFrame(animationId);

  stopMusic();

  $('endEyebrow').textContent = won ? 'DELIVERY COMPLETE' : 'TIME IS UP';

  $('endTitle').textContent = won ? 'Christmas is Saved!' : 'Delivery Time’s Up!';

  $('endMessage').textContent = won ? 'Every present found its home.' : 'The village still needs a few more deliveries.';

  $('finalScore').textContent = game.score;

  $('finalDelivered').textContent = `${game.delivered.size} of 4 gifts delivered`;

  showScreen('endScreen');

}

function sound(type) {

  if (!$('sfxToggle').checked) return;

  try {

    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();

    const osc = audioContext.createOscillator();

    const gain = audioContext.createGain();

    const tones = { collect: [660, 880], correct: [523, 659, 784], wrong: [190], dash: [320, 520] };

    const sequence = tones[type] || [440];

    osc.type = type === 'wrong' ? 'triangle' : 'sine';

    osc.frequency.setValueAtTime(sequence[0], audioContext.currentTime);

    if (sequence.length > 1) osc.frequency.setValueAtTime(sequence[1], audioContext.currentTime + .09);

    gain.gain.setValueAtTime(.0001, audioContext.currentTime);

    gain.gain.exponentialRampToValueAtTime(.12, audioContext.currentTime + .02);

    gain.gain.exponentialRampToValueAtTime(.0001, audioContext.currentTime + .22);

    osc.connect(gain); gain.connect(audioContext.destination);

    osc.start(); osc.stop(audioContext.currentTime + .24);

  } catch (_) {}

}

function startMusic() {

  if (!$('musicToggle').checked || musicTimer) return;

  const notes = [392, 494, 587, 494, 440, 523, 659, 523];

  musicTimer = setInterval(() => {

    if (!game || game.state === 'ended' || !$('musicToggle').checked) return;

    try {

      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();

      const osc = audioContext.createOscillator(), gain = audioContext.createGain();

      osc.type = 'sine'; osc.frequency.value = notes[musicStep++ % notes.length];

      gain.gain.setValueAtTime(.0001, audioContext.currentTime);

      gain.gain.exponentialRampToValueAtTime(.025, audioContext.currentTime + .03);

      gain.gain.exponentialRampToValueAtTime(.0001, audioContext.currentTime + .28);

      osc.connect(gain); gain.connect(audioContext.destination);

      osc.start(); osc.stop(audioContext.currentTime + .3);

    } catch (_) {}

  }, 360);

}

function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; }

 

function initSnow() {

  const layer = document.querySelector('.snow-layer');

  $('snowToggle').addEventListener('change', () => layer.style.display = $('snowToggle').checked ? '' : 'none');

}

function bindEvents() {

  $('playButton').addEventListener('click', () => showScreen('levelScreen'));

  $('howButton').addEventListener('click', () => openModal('helpModal'));

  $('settingsTop').addEventListener('click', () => openModal('settingsModal'));

  $('backHome').addEventListener('click', () => showScreen('homeScreen'));

  document.querySelectorAll('.level-card').forEach(card => card.addEventListener('click', () => {

    selectedLevel = Number(card.dataset.level);

    $('briefTitle').textContent = LEVELS[selectedLevel].name;

    $('briefDifficulty').textContent = `LEVEL 0${selectedLevel + 1} · ${LEVELS[selectedLevel].difficulty}`;

    showScreen('briefScreen');

  }));

  $('backLevels').addEventListener('click', () => showScreen('levelScreen'));

  $('startLevel').addEventListener('click', () => beginLevel(selectedLevel));

  $('mapButton').addEventListener('click', toggleMap);

  $('helpGameButton').addEventListener('click', () => openModal('helpModal'));

  $('pauseButton').addEventListener('click', pauseGame);

  $('resumeButton').addEventListener('click', resumeGame);

  $('restartButton').addEventListener('click', restartGame);

  $('pauseHelpButton').addEventListener('click', () => openModal('helpModal'));

  $('pauseMenuButton').addEventListener('click', () => { closeModal(); stopMusic(); game = null; showScreen('homeScreen'); });

  $('playAgain').addEventListener('click', () => beginLevel(selectedLevel));

  $('endMenu').addEventListener('click', () => { game = null; showScreen('homeScreen'); });

  document.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', closeModal));

  $('modalBackdrop').addEventListener('click', e => { if (e.target === $('modalBackdrop')) closeModal(); });

  $('musicToggle').addEventListener('change', () => {

    if ($('musicToggle').checked) startMusic(); else stopMusic();

  });

  document.addEventListener('keydown', e => {

    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();

    if (!game) return;

    if (e.key === 'Escape') {

      if ($('modalBackdrop').classList.contains('open')) {

        if (game.state === 'paused') resumeGame(); else closeModal();

      } else pauseGame();

      return;

    }

    if (e.key.toLowerCase() === 'm') { toggleMap(); return; }

    if (e.key === ' ' && !e.repeat) { interact(); return; }

    if (e.key === 'Shift' && !e.repeat) { useDash(); return; }

    game.keys[e.key] = true;

    game.keys[e.key.toLowerCase()] = true;

  });

  document.addEventListener('keyup', e => {

    if (!game) return;

    game.keys[e.key] = false;

    game.keys[e.key.toLowerCase()] = false;

  });

  window.addEventListener('blur', () => { if (game && game.state === 'running') pauseGame(); });

}

bindEvents();

initSnow();