(() => {

"use strict";

const $ = id => document.getElementById(id);

const screens = ["menuScreen","levelsScreen","howtoScreen","optionsScreen","gameScreen"];

const canvas = $("gameCanvas"), ctx = canvas.getContext("2d");

const TILE = 48, COLS = 20, ROWS = 13, ROUND_SECONDS = 120;

const GIFTS = ["★","❄","🔔","🍬"];

const GIFT_NAMES = ["Star","Snowflake","Bell","Candy"];

const COLORS = ["#ffd34e","#bdefff","#ffdf73","#ff8c9d"];

const levelInfo = [

  {name:"Tiny Town",houses:5,obstacles:13,trees:18,factory:false},

  {name:"Snowy Streets",houses:7,obstacles:23,trees:25,factory:false},

  {name:"Santa's Final Delivery",houses:9,obstacles:31,trees:30,factory:true}

];

let levelIndex=0, score=0, seconds=ROUND_SECONDS, carrying=null, delivered=0;

let walls=[], trees=[], houses=[], station={x:10,y:6}, player={x:2.5,y:2.5,dx:0,dy:0,face:1};

let keys={}, paused=false, mapOpen=false, ended=false, dashUntil=0, dashReadyAt=0;

let lastTime=0, snow=[], soundOn=true, snowOn=true, audioCtx=null, animationId=0;

let currentScreen="menuScreen";

 

function showScreen(id){screens.forEach(s=>$(s).classList.toggle("hidden",s!==id));currentScreen=id;}

function beep(freq=660,duration=.08){if(!soundOn)return;try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.frequency.value=freq;o.type="sine";g.gain.setValueAtTime(.05,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+duration);}catch(e){}}

function shuffle(a){return a.sort(()=>Math.random()-.5);}

function cellKey(x,y){return `${x},${y}`;}

function blocked(x,y){return x<0||y<0||x>=COLS||y>=ROWS||walls.some(w=>w.x===x&&w.y===y)||houses.some(h=>h.x===x&&h.y===y)||trees.some(t=>t.x===x&&t.y===y);}

function buildLevel(){

  const cfg=levelInfo[levelIndex];walls=[];trees=[];houses=[];delivered=0;carrying=null;

  station={x:10,y:6};player={x:2.5,y:2.5,dx:0,dy:0,face:1};

  // Boundary snowbanks and a few deliberate internal snow-wall clusters.

  for(let x=0;x<COLS;x++){walls.push({x,y:0},{x,y:ROWS-1});}

  for(let y=1;y<ROWS-1;y++){walls.push({x:0,y},{x:COLS-1,y});}

  const clusters=[[[5,2],[5,3],[5,4]],[[14,2],[14,3]],[[7,8],[8,8],[9,8]],[[13,9],[14,9],[15,9]],[[3,10],[4,10]]];

  clusters.slice(0,levelIndex+2).flat().forEach(([x,y])=>walls.push({x,y}));

  const reserved=new Set([cellKey(2,2),cellKey(10,6),cellKey(10,5),cellKey(10,7)]);

  const houseSpots=shuffle([[3,4],[3,8],[7,2],[8,5],[8,10],[11,2],[12,5],[16,4],[16,7],[17,10],[6,6],[13,11],[2,6],[17,2]]);

  for(let i=0;i<cfg.houses;i++){

    let spot=houseSpots.find(([x,y])=>!reserved.has(cellKey(x,y))&&!blocked(x,y));

    if(!spot)break;

    reserved.add(cellKey(...spot));houses.push({x:spot[0],y:spot[1],gift:i%4,done:false});

  }

  const treeSpots=shuffle([[2,3],[2,9],[4,6],[6,1],[6,11],[9,2],[11,10],[15,1],[17,5],[17,8],[5,5],[12,3],[8,11],[3,11],[16,11],[12,8],[7,6],[14,6],[9,9],[4,2],[15,5],[6,9],[13,2],[2,5],[18,3],[18,9],[11,3],[9,4],[15,10],[4,8],[7,3],[12,11]]);

  for(const [x,y] of treeSpots){if(trees.length>=cfg.trees)break;if(!reserved.has(cellKey(x,y))&&!blocked(x,y)&&!(x===10&&Math.abs(y-6)<2))trees.push({x,y});}

  $("levelName").textContent=cfg.name;updateHud();drawMapLegend();

}

function updateHud(){

  $("timer").textContent=`${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(Math.max(0,Math.ceil(seconds%60))).padStart(2,"0")}`;

  $("score").textContent=score;$("carrying").textContent=carrying===null?"None":GIFT_NAMES[carrying];

  const now=performance.now()/1000;

  $("dashStatus").textContent=now<dashUntil?"ACTIVE":now<dashReadyAt?`${Math.ceil(dashReadyAt-now)}s`:"Ready";

}

function drawMapLegend(){$("mapLegend").innerHTML=`<span class="legend-chip">🎁 Gift Station</span>${houses.map(h=>`<span class="legend-chip">${h.done?"✓":GIFTS[h.gift]} House</span>`).join("")}<span class="legend-chip">🎄 Trees / ❄ Snow walls</span>`;}

function startLevel(index,resetScore=false){

  levelIndex=index;if(resetScore)score=0;seconds=ROUND_SECONDS;paused=false;mapOpen=false;ended=false;dashUntil=0;dashReadyAt=0;keys={};

  $("pauseOverlay").classList.add("hidden");$("endOverlay").classList.add("hidden");$("mapOverlay").classList.add("hidden");

  buildLevel();showScreen("gameScreen");lastTime=performance.now();cancelAnimationFrame(animationId);animationId=requestAnimationFrame(loop);

}

function startNext(){if(levelIndex<2)startLevel(levelIndex+1,false);else finishGame(true);}

function finishGame(won){

  ended=true;paused=true;$("endTitle").textContent=won?"Christmas Saved!":"Time's Up!";

  $("endMessage").textContent=`Final score: ${score} · Deliveries: ${delivered}/${houses.length}`;

  $("nextBtn").classList.toggle("hidden",!won||levelIndex===2);

  $("endOverlay").classList.remove("hidden");beep(won?880:220,.2);

}

function near(x,y,px=player.x,py=player.y){return Math.hypot(x+.5-px,y+.5-py)<1.05;}

function action(){

  if(ended||paused||mapOpen)return;

  if(carrying===null){

    if(near(station.x,station.y)){carrying=Math.floor(Math.random()*4);beep(760);updateHud();return;}

    const h=houses.find(h=>!h.done&&near(h.x,h.y));

    if(h){score-=25;beep(180);updateHud();}

  }else{

    const h=houses.find(h=>!h.done&&near(h.x,h.y));

    if(h){if(h.gift===carrying){h.done=true;delivered++;score+=100;beep(900,.13);carrying=null;updateHud();drawMapLegend();if(delivered===houses.length)finishGame(true);}

      else{score-=25;beep(180);updateHud();}}

    else if(near(station.x,station.y)){carrying=null;beep(420);updateHud();}

  }

}

function tryMove(dx,dy,dt){

  const now=performance.now()/1000, speed=now<dashUntil?5.2:2.65;

  const nx=player.x+dx*speed*dt,ny=player.y+dy*speed*dt;

  const can=(x,y)=>{const cx=Math.floor(x),cy=Math.floor(y);return !blocked(cx,cy);};

  if(can(nx,player.y))player.x=nx;if(can(player.x,ny))player.y=ny;

  if(dx)player.face=Math.sign(dx);

}

function loop(ts){

  if(currentScreen!=="gameScreen")return;

  const dt=Math.min((ts-lastTime)/1000,.05);lastTime=ts;

  if(!paused&&!ended){

    seconds=Math.max(0,seconds-dt);

    let dx=0,dy=0;

    if(keys.ArrowLeft||keys.a||keys.A)dx--;

    if(keys.ArrowRight||keys.d||keys.D)dx++;

    if(keys.ArrowUp||keys.w||keys.W)dy--;

    if(keys.ArrowDown||keys.s||keys.S)dy++;

    if(dx&&dy){dx*=.707;dy*=.707;}

    if(dx||dy)tryMove(dx,dy,dt);

    if(seconds<=0)finishGame(false);

  }

  draw();updateHud();animationId=requestAnimationFrame(loop);

}

function drawTree(x,y){const px=x*TILE,py=y*TILE;ctx.fillStyle="#65452f";ctx.fillRect(px+20,py+27,9,18);ctx.fillStyle="#17664c";ctx.beginPath();ctx.moveTo(px+24,py+2);ctx.lineTo(px+3,py+32);ctx.lineTo(px+45,py+32);ctx.fill();ctx.beginPath();ctx.moveTo(px+24,py+13);ctx.lineTo(px+1,py+42);ctx.lineTo(px+47,py+42);ctx.fill();ctx.fillStyle="#f5fdff";ctx.beginPath();ctx.moveTo(px+24,py+2);ctx.lineTo(px+3,py+32);ctx.lineTo(px+14,py+28);ctx.lineTo(px+24,py+16);ctx.lineTo(px+34,py+29);ctx.lineTo(px+45,py+32);ctx.fill();ctx.fillStyle="#ffe18b";ctx.fillRect(px+22,py+26,4,4);}

function drawHouse(h){const x=h.x*TILE,y=h.y*TILE;ctx.fillStyle="#9a4e35";ctx.fillRect(x+6,y+17,36,26);ctx.fillStyle="#b94f3c";ctx.beginPath();ctx.moveTo(x+2,y+20);ctx.lineTo(x+24,y+2);ctx.lineTo(x+46,y+20);ctx.fill();ctx.fillStyle="#fff";ctx.beginPath();ctx.moveTo(x,y+19);ctx.lineTo(x+24,y);ctx.lineTo(x+48,y+19);ctx.lineTo(x+43,y+17);ctx.lineTo(x+24,y+7);ctx.lineTo(x+5,y+19);ctx.fill();ctx.fillStyle="#ffd77c";ctx.fillRect(x+11,y+25,8,8);ctx.fillRect(x+29,y+25,8,8);ctx.fillStyle="#5a3025";ctx.fillRect(x+21,y+30,7,13);ctx.font="bold 16px sans-serif";ctx.textAlign="center";ctx.fillStyle=h.done?"#62b887":COLORS[h.gift];ctx.fillText(h.done?"✓":GIFTS[h.gift],x+24,y+14);}

function draw(){

  ctx.clearRect(0,0,canvas.width,canvas.height);

  // Snowy ground with subtle tile variation.

  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){ctx.fillStyle=(x+y)%2?"#d9f0f7":"#e8f8fb";ctx.fillRect(x*TILE,y*TILE,TILE,TILE);ctx.strokeStyle="#c5e5ef";ctx.strokeRect(x*TILE,y*TILE,TILE,TILE);}

  // Icy blue river bands along the outer village edges.

  ctx.fillStyle="#8bd0eb";ctx.fillRect(0,0,canvas.width,18);ctx.fillRect(0,canvas.height-18,canvas.width,18);

  walls.forEach(w=>{const x=w.x*TILE,y=w.y*TILE;ctx.fillStyle="#a8dce9";ctx.fillRect(x,y,TILE,TILE);ctx.fillStyle="#fff";ctx.fillRect(x+2,y+2,TILE-4,8);ctx.fillStyle="#7fb9cc";ctx.fillRect(x+4,y+39,TILE-8,5);});

  trees.forEach(t=>drawTree(t.x,t.y));

  houses.forEach(drawHouse);

  // Gift station and optional factory landmark.

  let sx=station.x*TILE,sy=station.y*TILE;ctx.fillStyle="#8a4a25";ctx.fillRect(sx+5,sy+15,38,27);ctx.fillStyle="#f9e8c6";ctx.fillRect(sx+2,sy+11,44,9);ctx.fillStyle="#c83e3b";ctx.fillRect(sx+19,sy+19,10,13);ctx.fillStyle="#ffd85e";ctx.fillRect(sx+22,sy+19,4,13);ctx.font="bold 18px sans-serif";ctx.textAlign="center";ctx.fillStyle="#a44d21";ctx.fillText("🎁",sx+24,sy+10);

  if(levelInfo[levelIndex].factory){ctx.fillStyle="#6c3d52";ctx.fillRect(16*TILE,10*TILE,3*TILE,2*TILE);ctx.fillStyle="#fff";ctx.fillRect(16*TILE,10*TILE,3*TILE,8);ctx.fillStyle="#ffd36b";ctx.font="bold 13px sans-serif";ctx.fillText("TOY FACTORY",17.5*TILE,11.3*TILE);}

  // Small pixel-style Santa in a sleigh with Rudolph.

  const px=player.x*TILE,py=player.y*TILE;ctx.save();ctx.translate(px,py);

  ctx.fillStyle="#8a3d25";ctx.fillRect(-15,3,30,14);ctx.fillStyle="#c62836";ctx.fillRect(-12,-3,24,13);ctx.fillStyle="#fff";ctx.fillRect(-11,7,22,4);ctx.fillStyle="#f4c6a0";ctx.fillRect(-5,-11,10,9);ctx.fillStyle="#d92735";ctx.fillRect(-7,-17,14,7);ctx.fillStyle="#fff";ctx.fillRect(-7,-18,14,3);ctx.fillStyle="#fff";ctx.fillRect(-4,-2,8,3);ctx.fillStyle="#8a4a25";ctx.fillRect(12,0,10,5);ctx.fillStyle="#a55c32";ctx.fillRect(19,-5,9,8);ctx.fillStyle="#fff";ctx.fillRect(19,-7,8,3);ctx.fillStyle="#c92f39";ctx.fillRect(25,-5,4,4);ctx.restore();

  // Decorative snowflakes.

  if(snowOn){ctx.fillStyle="#fff";snow.forEach(p=>{p.y+=p.v;if(p.y>canvas.height)p.y=0;ctx.globalAlpha=.65;ctx.fillRect(p.x,p.y,2,2);});ctx.globalAlpha=1;}

  if(mapOpen){ctx.fillStyle="#183b5a88";ctx.fillRect(0,0,canvas.width,canvas.height);houses.forEach(h=>{ctx.fillStyle=h.done?"#4ca878":COLORS[h.gift];ctx.beginPath();ctx.arc((h.x+.5)*TILE,(h.y+.5)*TILE,9,0,Math.PI*2);ctx.fill();});ctx.fillStyle="#e2a23b";ctx.beginPath();ctx.arc((station.x+.5)*TILE,(station.y+.5)*TILE,10,0,Math.PI*2);ctx.fill();}

}

function toggleMap(){if(paused||ended)return;mapOpen=!mapOpen;$("mapOverlay").classList.toggle("hidden",!mapOpen);}

function pause(){if(ended)return;paused=!paused;$("pauseOverlay").classList.toggle("hidden",!paused);if(!paused)lastTime=performance.now();}

function menu(){cancelAnimationFrame(animationId);paused=false;ended=false;mapOpen=false;showScreen("menuScreen");}

function bind(){

  $("playBtn").onclick=()=>startLevel(0,true);

  $("levelsBtn").onclick=()=>showScreen("levelsScreen");

  $("howtoBtn").onclick=()=>showScreen("howtoScreen");

  $("optionsBtn").onclick=()=>showScreen("optionsScreen");

  $("soundBtn").onclick=()=>{soundOn=!soundOn;$("soundToggle").checked=soundOn;beep(600);};

  $("giftInfoBtn").onclick=()=>showScreen("howtoScreen");

  $("scoresBtn").onclick=()=>alert("Your score is shown during each delivery run. Scores are not saved.");

  $("settingsBtn").onclick=()=>showScreen("optionsScreen");

  document.querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>showScreen("menuScreen"));

  document.querySelectorAll(".level-card").forEach(b=>b.onclick=()=>startLevel(Number(b.dataset.level),true));

  $("soundToggle").onchange=e=>soundOn=e.target.checked;

  $("snowToggle").onchange=e=>snowOn=e.target.checked;

  $("resumeBtn").onclick=pause;

  $("restartBtn").onclick=()=>startLevel(levelIndex,true);

  $("pauseHelpBtn").onclick=()=>{paused=false;$("pauseOverlay").classList.add("hidden");showScreen("howtoScreen");};

  $("pauseMenuBtn").onclick=menu;$("gameMenuBtn").onclick=menu;$("endMenuBtn").onclick=menu;

  $("nextBtn").onclick=startNext;$("replayBtn").onclick=()=>startLevel(levelIndex,true);

  $("closeMap").onclick=toggleMap;

  window.addEventListener("keydown",e=>{

    if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key))e.preventDefault();

    if(currentScreen!=="gameScreen")return;

    if(e.key==="Escape"){if(mapOpen){toggleMap();return;}pause();return;}

    if(e.key.toLowerCase()==="m"){toggleMap();return;}

    if(e.key===" "){if(!e.repeat)action();return;}

    if(e.key==="Shift"&&!e.repeat&&!paused&&!ended){const now=performance.now()/1000;if(now>=dashReadyAt){dashUntil=now+5;dashReadyAt=now+20;beep(1000,.12);}return;}

    keys[e.key]=true;

  });

  window.addEventListener("keyup",e=>{keys[e.key]=false;});

  window.addEventListener("blur",()=>{keys={};if(currentScreen==="gameScreen"&&!paused&&!ended)pause();});

}

function init(){

  snow=Array.from({length:90},()=>({x:Math.random()*canvas.width,y:Math.random()*canvas.height,v:.3+Math.random()*.8}));

  bind();showScreen("menuScreen");

}

init();

})();