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
  $("soundBtn").onclick=()=>{soundOn=!soundOn;$("soundToggle").checked=soundOn;beep(
