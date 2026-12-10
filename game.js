(() => {

  "use strict";

 

  const $ = (id) => document.getElementById(id);

  const menuScreen = $("menuScreen");

  const gameScreen = $("gameScreen");

  const overlay = $("overlay");

  const overlayContent = $("overlayContent");

  const canvas = $("gameCanvas");

  const ctx = canvas.getContext("2d");

 

  const TILE = 48, COLS = 20, ROWS = 13;

  const giftTypes = [

    { id: "star", name: "Star", emoji: "⭐", color: "#f6c84d" },

    { id: "snowflake", name: "Snowflake", emoji: "❄️", color: "#75d7ee" },

    { id: "bell", name: "Bell", emoji: "🔔", color: "#e9b74d" },

    { id: "candy", name: "Candy", emoji: "🍬", color: "#ef7d83" }

  ];

  const levels = [

    { name: "Tiny Town", houses: 4, gifts: 4, trees: 22, seconds: 120 },

    { name: "Snowy Streets", houses: 6, gifts: 6, trees: 28, seconds: 120 },

    { name: "Santa's Final Delivery", houses: 8, gifts: 8, trees: 34, seconds: 120 }

  ];

 

  let levelIndex = 0, score = 0, timeLeft = 120, heldGift = null;

  let houses = [], pickups = [], trees = [], walls = new Set();

  let player = { x: 10, y: 6, dirX: 0, dirY: 1 };

  let keys = {}, paused = false, ended = false, mapVisible = false;

  let lastTick = 0, moveClock = 0, dashUntil = 0, dashReadyAt = 0;

  let animationId = null, toastTimer = null;

 

  function showToast(message) {

    const toast = $("toast");

    toast.textContent = message;

    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => toast.classList.remove("show"), 1500);

  }

  function showOverlay(title, body, buttons = []) {

    overlayContent.innerHTML = `<h2>${title}</h2>${body}<div class="dialog-actions">${buttons.map((b, i) => `<button data-action="${i}" class="${b.secondary ? "secondary" : ""}">${b.label}</button>`).join("")}</div>`;

    overlay.classList.remove("hidden");

    overlayContent.querySelectorAll("[data-action]").forEach((el) => {

      el.addEventListener("click", () => buttons[Number(el.dataset.action)].action());

    });

  }

  function closeOverlay() { overlay.classList.add("hidden"); }

  function goMenu() {

    stopLoop();

    overlay.classList.add("hidden");

    gameScreen.classList.add("hidden");

    menuScreen.classList.remove("hidden");

  }

  function startGame(index = 0) {

    levelIndex = index;

    score = 0;

    beginLevel();

    menuScreen.classList.add("hidden");

    gameScreen.classList.remove("hidden");

    closeOverlay();

    stopLoop();

    lastTick = performance.now();

    animationId = requestAnimationFrame(loop);

  }

  function beginLevel() {

    const cfg = levels[levelIndex];

    timeLeft = cfg.seconds;

    heldGift = null;

    paused = false;

    ended = false;

    mapVisible = false;

    player = { x: 10, y: 6, dirX: 0, dirY: 1 };

    houses = [];

    pickups = [];

    trees = [];

    walls = new Set();

 

    // Keep a clear central plaza and the paths leading out from it.

    const reserved = new Set();

    for (let y = 5; y <= 7; y++) for (let x = 8; x <= 11; x++) reserved.add(key(x, y));

    const houseSpots = [[2,2],[17,2],[2,10],[17,10],[6,1],[13,1],[6,11],[13,11]];

    houseSpots.slice(0, cfg.houses).forEach((spot, i) => {

      const type = giftTypes[i % giftTypes.length];

      houses.push({ x: spot[0], y: spot[1], type, delivered: false });

      reserved.add(key(spot[0], spot[1]));

      reserved.add(key(spot[0], spot[1] + 1));

    });

    const giftSpots = [[9,5],[10,5],[9,7],[10,7],[7,6],[12,6],[8,4],[11,8]];

    giftSpots.slice(0, cfg.gifts).forEach((spot, i) => {

      pickups.push({ x: spot[0], y: spot[1], type: giftTypes[i % giftTypes.length], collected: false });

      reserved.add(key(spot[0], spot[1]));

    });

    let attempts = 0;

    while (trees.length < cfg.trees && attempts < 1200) {

      attempts++;

      const x = 1 + Math.floor(Math.random() * (COLS - 2));

      const y = 1 + Math.floor(Math.random() * (ROWS - 2));

      const k = key(x, y);

      if (reserved.has(k) || trees.some(t => t.x === x && t.y === y)) continue;

      // Leave a cross-shaped path from the plaza to the village.

      if ((x >= 8 && x <= 11) || (y >= 5 && y <= 7)) continue;

      trees.push({ x, y });

    }

    updateHUD();

    draw();

  }

  function key(x, y) { return `${x},${y}`; }

  function blocked(x, y) {

    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;

    return trees.some(t => t.x === x && t.y === y);

  }

  function updateHUD() {

    $("levelName").textContent = levels[levelIndex].name;

    $("score").textContent = score;

    $("heldGift").textContent = heldGift ? `${heldGift.emoji} ${heldGift.name}` : "None";

    const mins = Math.floor(timeLeft / 60).toString().padStart(2, "0");

    const secs = Math.ceil(timeLeft % 60).toString().padStart(2, "0");

    $("timer").textContent = `${mins}:${secs}`;

    $("timer").classList.toggle("urgent", timeLeft <= 20);

  }

  function move(dx, dy) {

    if (paused || ended) return;

    player.dirX = dx; player.dirY = dy;

    const nx = player.x + dx, ny = player.y + dy;

    if (!blocked(nx, ny)) { player.x = nx; player.y = ny; }

  }

  function interact() {

    if (paused || ended) return;

    const pickup = pickups.find(p => !p.collected && p.x === player.x && p.y === player.y);

    if (pickup) {

      if (heldGift) { showToast("Deliver your current gift first!"); return; }

      pickup.collected = true;

      heldGift = pickup.type;

      showToast(`${pickup.type.emoji} ${pickup.type.name} collected!`);

      updateHUD(); draw(); return;

    }

    const house = houses.find(h => h.x === player.x && h.y === player.y);

    if (house) {

      if (house.delivered) { showToast("This house has its gift!"); return; }

      if (!heldGift) { showToast("Collect a gift from the plaza first."); return; }

      if (heldGift.id === house.type.id) {

        house.delivered = true; heldGift = null; score += 100;

        showToast("Perfect delivery! +100 points");

        updateHUD(); draw();

        if (houses.every(h => h.delivered)) winLevel();

      } else {

        score = Math.max(0, score - 25);

        showToast("Wrong gift! -25 points. Keep trying.");

        updateHUD();

      }

      return;

    }

    showToast("Nothing to collect or deliver here.");

  }

  function winLevel() {

    ended = true;

    if (levelIndex < levels.length - 1) {

      showOverlay("Wonderful work! 🎄", `<p>Every house in <b>${levels[levelIndex].name}</b> has received its present.</p><p>Your score: <b>${score}</b></p>`, [

        { label: "Next Level →", action: () => startGame(levelIndex + 1) },

        { label: "Main Menu", secondary: true, action: goMenu }

      ]);

    } else {

      showOverlay("Christmas is saved! 🎅", `<p>All three villages are delivered. Santa can head home!</p><p>Final score: <b>${score}</b></p>`, [

        { label: "Play Again", action: () => startGame(0) },

        { label: "Main Menu", secondary: true, action: goMenu }

      ]);

    }

  }

  function loseGame() {

    ended = true;

    showOverlay("Time's up! ⏰", `<p>Santa's delivery time has run out.</p><p>Score: <b>${score}</b></p>`, [

      { label: "Try Again", action: () => startGame(levelIndex) },

      { label: "Main Menu", secondary: true, action: goMenu }

    ]);

  }

  function togglePause() {

    if (ended) return;

    paused = !paused;

    if (paused) {

      showOverlay("Game Paused", "<p>Take a little break. Your timer is paused.</p>", [

        { label: "Resume", action: () => { paused = false; closeOverlay(); lastTick = performance.now(); } },

        { label: "Main Menu", secondary: true, action: goMenu }

      ]);

    } else closeOverlay();

  }

  function loop(now) {

    if (!gameScreen.classList.contains("hidden")) {

      const dt = Math.min((now - lastTick) / 1000, 0.05);

      lastTick = now;

      if (!paused && !ended) {

        timeLeft -= dt;

        if (timeLeft <= 0) { timeLeft = 0; updateHUD(); draw(); loseGame(); return; }

        moveClock += dt;

        const dash = now < dashUntil;

        const interval = dash ? 0.075 : 0.16;

        if (moveClock >= interval) {

          moveClock = 0;

          if (keys.ArrowUp || keys.w) move(0, -1);

          else if (keys.ArrowDown || keys.s) move(0, 1);

          else if (keys.ArrowLeft || keys.a) move(-1, 0);

          else if (keys.ArrowRight || keys.d) move(1, 0);

        }

        updateHUD();

      }

      draw();

      animationId = requestAnimationFrame(loop);

    }

  }

  function stopLoop() {

    if (animationId) cancelAnimationFrame(animationId);

    animationId = null;

  }

 

  function draw() {

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Snowy ground and subtle tile seams.

    ctx.fillStyle = "#dceff0"; ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {

      ctx.fillStyle = (x + y) % 2 ? "#e4f2ed" : "#dceee8";

      ctx.fillRect(x*TILE, y*TILE, TILE, TILE);

      ctx.strokeStyle = "#c5e0dc"; ctx.lineWidth = 1;

      ctx.strokeRect(x*TILE, y*TILE, TILE, TILE);

    }

    // Winding icy lanes, with a central plaza.

    ctx.fillStyle = "#a8dce6";

    ctx.fillRect(8*TILE, 0, 4*TILE, canvas.height);

    ctx.fillRect(0, 5*TILE, canvas.width, 3*TILE);

    ctx.fillStyle = "#c8edf0";

    ctx.fillRect(8*TILE+5, 0, 4*TILE-10, canvas.height);

    ctx.fillRect(0, 5*TILE+5, canvas.width, 3*TILE-10);

    ctx.fillStyle = "#f7f4e6"; ctx.fillRect(8*TILE, 5*TILE, 4*TILE, 3*TILE);

    // Trees

    trees.forEach(t => {

      const cx = t.x*TILE + TILE/2, cy = t.y*TILE + TILE/2;

      ctx.fillStyle = "#805637"; ctx.fillRect(cx-4, cy+8, 8, 13);

      ctx.fillStyle = "#24654d";

      ctx.beginPath(); ctx.moveTo(cx,cy-20);ctx.lineTo(cx-18,cy+10);ctx.lineTo(cx+18,cy+10);ctx.closePath();ctx.fill();

      ctx.beginPath();ctx.moveTo(cx,cy-9);ctx.lineTo(cx-20,cy+18);ctx.lineTo(cx+20,cy+18);ctx.closePath();ctx.fill();

      ctx.fillStyle = "#f7ffff";ctx.beginPath();ctx.arc(cx,cy-12,5,0,Math.PI*2);ctx.fill();

    });

    // Houses

    houses.forEach(h => {

      const x = h.x*TILE, y = h.y*TILE;

      ctx.fillStyle = h.delivered ? "#9cc9aa" : "#e7c99a";

      ctx.fillRect(x+6,y+15,36,28);

      ctx.fillStyle = h.delivered ? "#4f876b" : "#a94f48";

      ctx.beginPath();ctx.moveTo(x+2,y+18);ctx.lineTo(x+24,y-1);ctx.lineTo(x+46,y+18);ctx.closePath();ctx.fill();

      ctx.fillStyle = "#fff";ctx.fillRect(x+3,y+15,42,4);

      ctx.fillStyle = "#70442f";ctx.fillRect(x+20,y+27,9,16);

      ctx.font = "16px Arial";ctx.textAlign="center";ctx.fillText(h.delivered ? "✓" : h.type.emoji,x+24,y+12);

    });

    // Gifts in the plaza

    pickups.forEach(p => {

      if (p.collected) return;

      const cx = p.x*TILE+24, cy = p.y*TILE+24;

      ctx.fillStyle = "#fff";ctx.beginPath();ctx.arc(cx,cy,17,0,Math.PI*2);ctx.fill();

      ctx.font = "23px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(p.type.emoji,cx,cy+1);

    });

    // Santa sleigh marker

    const px = player.x*TILE+24, py = player.y*TILE+24;

    ctx.fillStyle = "#174b43";ctx.beginPath();ctx.ellipse(px,py+10,19,8,0,0,Math.PI*2);ctx.fill();

    ctx.font = "30px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("🎅",px,py-5);

    if (heldGift) { ctx.font="16px Arial";ctx.fillText(heldGift.emoji,px+18,py-20); }

    // Optional minimap

    if (mapVisible) {

      ctx.fillStyle = "#123b36eF";ctx.fillRect(700,12,245,160);

      ctx.fillStyle="#fff";ctx.font="bold 12px Arial";ctx.textAlign="left";ctx.fillText("VILLAGE MAP",714,31);

      houses.forEach(h=>{ctx.fillStyle=h.delivered?"#81d39b":"#f5cf80";ctx.fillRect(714+h.x*10,42+h.y*8,8,7);});

      ctx.fillStyle="#fff";ctx.fillRect(714+player.x*10,42+player.y*8,7,7);

    }

    ctx.textBaseline="alphabetic";

  }

 

  $("playBtn").addEventListener("click", () => startGame(0));

  $("levelsBtn").addEventListener("click", () => {

    showOverlay("Choose your level", `<p>Choose a village to deliver gifts in.</p><div class="level-choice">${levels.map((l,i)=>`<button data-level="${i}">${i+1}. ${l.name} — ${l.houses} houses</button>`).join("")}</div>`, []);

    overlayContent.querySelectorAll("[data-level]").forEach(btn => btn.addEventListener("click", () => startGame(Number(btn.dataset.level))));

  });

  $("howBtn").addEventListener("click", () => showOverlay("How to Play ❄️", `

    <ul>

      <li>Move Santa with <b>WASD</b> or the <b>arrow keys</b>.</li>

      <li>Stand on a gift and press <b>Space</b> to collect it.</li>

      <li>Take it to the house showing the matching symbol and press <b>Space</b>.</li>

      <li>You can carry only <b>one gift</b> at a time.</li>

      <li>A correct delivery earns <b>100 points</b>. A wrong delivery costs <b>25 points</b>.</li>

      <li>Press <b>Shift</b> to dash for 5 seconds. It has a 15-second cooldown.</li>

      <li>Press <b>M</b> to show the map and <b>Esc</b> to pause.</li>

    </ul>`, [{label:"Let's Play!",action:()=>startGame(0)}]));

  $("pauseBtn").addEventListener("click", togglePause);

  $("closeOverlay").addEventListener("click", closeOverlay);

  $("mapBtn").addEventListener("click", () => { mapVisible = !mapVisible; draw(); });

  document.addEventListener("keydown", (e) => {

    const keyName = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key)) e.preventDefault();

    if (e.key === "Escape" && !gameScreen.classList.contains("hidden")) { togglePause(); return; }

    if ((keyName === " " || e.code === "Space") && !gameScreen.classList.contains("hidden")) { interact(); return; }

    if (keyName === "m" && !gameScreen.classList.contains("hidden")) { mapVisible = !mapVisible; draw(); return; }

    if (e.key === "Shift" && !paused && !ended && !gameScreen.classList.contains("hidden")) {

      const now = performance.now();

      if (now >= dashReadyAt) { dashUntil = now + 5000; dashReadyAt = now + 15000; showToast("Dash activated!"); }

      else showToast("Dash is recharging.");

      return;

    }

    keys[keyName] = true;

  });

  document.addEventListener("keyup", (e) => {

    const keyName = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    keys[keyName] = false;

  });

  window.addEventListener("blur", () => { keys = {}; });

})();