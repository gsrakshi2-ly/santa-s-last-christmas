(() => {

"use strict";

const canvas=document.getElementById("game"),ctx=canvas.getContext("2d");

const W=960,H=640,T=40,COLS=24,ROWS=16;

const screens=[...document.querySelectorAll(".screen")];

const giftTypes=[

 {id:"candy",name:"Candy Cane",symbol:"C",color:"#ff5964"},

 {id:"star",name:"Golden Star",symbol:"★",color:"#ffd166"},

 {id:"teddy",name:"Teddy Bear",symbol:"T",color:"#b9825c"},

 {id:"train",name:"Toy Train",symbol:"▰",color:"#72c9e7"},

 {id:"globe",name:"Snow Globe",symbol:"◉",color:"#a7e7dc"}

];

document.getElementById("giftLegend").innerHTML=giftTypes.map(g=>`<span class="gift-chip">${g.symbol} ${g.name}</span>`).join("");

const tile=(x,y)=>y*COLS+x;

let map=[],houses=[],decor=[],snow=[],particles=[],popups=[],player,game={},keys={},screen="menu",last=0,acc=0,raf=0;

let musicOn=true,sfxOn=true,snowOn=true,audioCtx=null,musicTimer=null,musicStep=0;

const rand=(a,b)=>Math.random()*(b-a)+a;

function buildMap(){

 map=Array.from({length:ROWS},()=>Array(COLS).fill(1));

 // Main connected cross-shaped corridors and loops.

 const carve=(x1,y1,x2,y2)=>{for(let x=x1;x<=x2;x++)for(let y=y1;y<=y2;y++)map[y][x]=0;};

 carve(1,1,5,4);carve(1,3,22,4);carve(19,1,22,7);carve(3,3,5,13);

 carve(3,11,20,13);carve(18,6,20,13);carve(8,6,20,8);carve(8,6,10,13);

 carve(11,9,16,11);carve(14,8,16,13);carve(1,7,5,9);carve(1,7,3,13);

 carve(1,13,22,14);carve(21,10,22,14);carve(6,2,8,4);carve(6,2,7,8);

 // Additional openings make alternate routes.

 carve(10,3,12,4);carve(12,3,13,8);carve(16,3,17,8);carve(5,8,8,9);

 // A few safe snow-pile obstacles in corridors (not blocking the route).

 [[4,4],[9,7],[12,10],[17,12],[2,8],[20,4],[7,12]].forEach(([x,y])=>map[y][x]=2);

 // Ensure endpoints and house approaches stay clear.

 [[2,2],[3,2],[4,2],[20,12],[21,12],[19,11],[16,10],[14,12],[10,12]].forEach(([x,y])=>map[y][x]=0);

}

function buildWorld(){

 buildMap();

 player={x:2.5*T,y:2.5*T,w:23,h:23,speed:150,dir:"down",frame:0,carry:null,dash:0,dashCooldown:0};

 const spots=[[20,12,0],[19,10,1],[16,10,2],[14,12,3],[10,12,4]];

 houses=spots.map(([x,y,type],i)=>({x:x*T+4,y:y*T+3,w:32,h:31,type,done:false,id:i}));

 game={time:90,score:0,correct:0,wrong:0,started:false,showMap:true,warning:0,elapsed:0};

 decor=[];

 for(let i=0;i<45;i++){let x=Math.floor(rand(1,COLS-1)),y=Math.floor(rand(1,ROWS-1));if(map[y][x]===1)decor.push({x:x*T+rand(5,34),y:y*T+rand(5,34),type:Math.random()<.5?"tree":"lamp"});}

 snow=Array.from({length:90},()=>({x:rand(0,W),y:rand(0,H),r:rand(1,3),v:rand(20,65)}));

 particles=[];popups=[];

}

function show(id){screens.forEach(s=>s.classList.toggle("active",s.id===id));screen=id.replace("Screen","");}

function ensureAudio(){if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==="suspended")audioCtx.resume();}

function tone(freq,dur=0.12,type="sine",vol=.035){if(!sfxOn)return;ensureAudio();const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(vol,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+dur);o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+dur);}

function startMusic(){if(!musicOn||musicTimer)return;ensureAudio();const notes=[523,659,784,659,587,698,880,698,523,659,784,1046,880,784,659,587];musicTimer=setInterval(()=>{if(!musicOn||screen!=="game"){return;}tone(notes[musicStep++%notes.length],.22,"triangle",.014);},280);}

function stopMusic(){if(musicTimer){clearInterval(musicTimer);musicTimer=null;}}

function soundClick(){tone(420,.07,"square",.025);}

function startRush(){ensureAudio();buildWorld();show("gameScreen");screen="game";startMusic();last=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);}

function rectsOverlap(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}

function blocked(x,y,w,h){const left=Math.floor(x/T),right=Math.floor((x+w-1)/T),top=Math.floor(y/T),bottom=Math.floor((y+h-1)/T);for(let ty=top;ty<=bottom;ty++)for(let tx=left;tx<=right;tx++){if(ty<0||tx<0||ty>=ROWS||tx>=COLS||map[ty][tx]!==0)return true;}return false;}

function movePlayer(dt){

 let dx=0,dy=0;if(keys.ArrowLeft||keys.a)dx--;if(keys.ArrowRight||keys.d)dx++;if(keys.ArrowUp||keys.w)dy--;if(keys.ArrowDown||keys.s)dy++;

 if(dx&&dy){dx*=.7071;dy*=.7071;}

 if(dx||dy){player.dir=Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up");player.frame+=dt*10;}

 const boosting=(keys.Shift||keys.ShiftLeft||keys.ShiftRight)&&player.dashCooldown<=0;

 if(boosting){player.dash=Math.min(1.1,player.dash+dt);player.dashCooldown=player.dash>.9?2.5:player.dashCooldown;}

 else player.dash=Math.max(0,player.dash-dt*2);

 player.dashCooldown=Math.max(0,player.dashCooldown-dt);

 const speed=player.speed*(boosting?1.65:1);

 let nx=player.x+dx*speed*dt,ny=player.y+dy*speed*dt;

 if(!blocked(nx,player.y,player.w,player.h))player.x=nx;

 if(!blocked(player.x,ny,player.w,player.h))player.y=ny;

 player.x=Math.max(T,Math.min(W-T-player.w,player.x));player.y=Math.max(T,Math.min(H-T-player.h,player.y));

}

function near(a,b,range=48){return Math.hypot((a.x+a.w/2)-(b.x+b.w/2),(a.y+a.h/2)-(b.y+b.h/2))<range;}

function interact(){

 const station={x:1*T+3,y:11*T+3,w:65,h:65};

 if(near(player,station,72)){

   if(player.carry){pop("Hands full! Deliver your gift first.",player.x,player.y,"gold");tone(180,.12);}

   else {const available=houses.filter(h=>!h.done);if(!available.length){pop("All gifts delivered!",player.x,player.y,"gold");return;}

     // Gift station cycles to the next undelivered house's requested gift.

     const target=available[0];player.carry=giftTypes[target.type];burst(player.x+10,player.y+10,"#ffe08a");pop("Collected: "+player.carry.name,player.x,player.y,"good");tone(700,.1,"triangle");tone(930,.12,"triangle");}

   return;

 }

 const h=houses.find(h=>near(player,h,65)&&!h.done);

 if(h){

   if(!player.carry){pop("Collect a gift at the station!",player.x,player.y,"bad");tone(170,.14);return;}

   if(player.carry.id===giftTypes[h.type].id){h.done=true;game.score+=100;game.correct++;player.carry=null;burst(h.x+16,h.y+12,"#ffe17a");pop("+100 PERFECT DELIVERY!",h.x,h.y,"good");tone(660,.12,"triangle");setTimeout(()=>tone(880,.18,"triangle"),90);}

   else{game.score=Math.max(0,game.score-25);game.wrong++;pop("WRONG HOUSE! −25",h.x,h.y,"bad");tone(140,.22,"sawtooth");}

 }

}

function burst(x,y,color){for(let i=0;i<18;i++)particles.push({x,y,vx:rand(-90,90),vy:rand(-120,45),life:rand(.45,.9),max:.9,color});}

function pop(text,x,y,type){popups.push({text,x,y,life:1.2,type});}

function update(dt){

 game.elapsed+=dt;game.time=Math.max(0,game.time-dt);movePlayer(dt);

 if(game.time<=10&&game.warning===0){game.warning=1;tone(880,.18,"square");}

 particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=110*dt;p.life-=dt;});particles=particles.filter(p=>p.life>0);

 popups.forEach(p=>{p.y-=24*dt;p.life-=dt;});popups=popups.filter(p=>p.life>0);

 if(snowOn)snow.forEach(s=>{s.y+=s.v*dt;if(s.y>H){s.y=-5;s.x=rand(0,W);}});

 if(game.time<=0)endGame();

}

function draw(){

 ctx.clearRect(0,0,W,H);

 const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,"#16364d");sky.addColorStop(1,"#244e5c");ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);

 // Tile map: roads, snow walls, piles.

 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){

   const v=map[y][x],px=x*T,py=y*T;

   if(v===1){ctx.fillStyle="#e9f5ec";ctx.fillRect(px,py,T,T);ctx.fillStyle="#b9d9dc";ctx.fillRect(px,py+34,T,6);ctx.fillStyle="#d2e8e8";ctx.fillRect(px+3,py+3,T-6,T-6);}

   else{ctx.fillStyle=((x+y)%2)?"#b8d9d7":"#c5e2dd";ctx.fillRect(px,py,T,T);ctx.fillStyle="#d8efea";ctx.fillRect(px+2,py+2,T-4,T-4);ctx.strokeStyle="#b0d0cf";ctx.lineWidth=1;ctx.strokeRect(px+.5,py+.5,T-1,T-1);}

   if(v===2){ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(px+20,py+21,13,0,Math.PI*2);ctx.fill();ctx.fillStyle="#d7e8e8";ctx.beginPath();ctx.arc(px+12,py+25,8,0,Math.PI*2);ctx.fill();ctx.fillStyle="#9bb9bd";ctx.fillRect(px+8,py+30,24,4);}

 }

 // Decoration and factory.

 drawFactory(19*T,1*T);decor.forEach(d=>{if(d.type==="tree")drawTree(d.x,d.y);else drawLamp(d.x,d.y);});

 drawStation();

 houses.forEach(drawHouse);

 drawPlayer();

 particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,4,4);});ctx.globalAlpha=1;

 popups.forEach(p=>{ctx.globalAlpha=Math.min(1,p.life);ctx.font="bold 16px Nunito";ctx.textAlign="center";ctx.fillStyle=p.type==="good"?"#236b4c":p.type==="bad"?"#a8323e":"#78551b";ctx.fillText(p.text,p.x,p.y);});ctx.globalAlpha=1;

 if(snowOn){ctx.fillStyle="#fff";snow.forEach(s=>{ctx.globalAlpha=.7;ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fill();});ctx.globalAlpha=1;}

 drawHud();

}

function drawFactory(x,y){ctx.fillStyle="#9b4b4b";ctx.fillRect(x,y+30,150,95);ctx.fillStyle="#eaf5ec";ctx.fillRect(x-8,y+22,166,15);ctx.fillStyle="#477d79";ctx.beginPath();ctx.moveTo(x-10,y+25);ctx.lineTo(x+75,y-18);ctx.lineTo(x+160,y+25);ctx.fill();ctx.fillStyle="#f3d28a";ctx.font="bold 13px Nunito";ctx.fillText("TOY FACTORY",x+28,y+53);ctx.fillStyle="#543b49";ctx.fillRect(x+18,y+72,29,53);ctx.fillRect(x+105,y+72,29,53);ctx.fillStyle="#f5d48c";ctx.fillRect(x+20,y+74,25,3);}

function drawTree(x,y){ctx.fillStyle="#81503f";ctx.fillRect(x-4,y+12,8,13);ctx.fillStyle="#277a65";for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(x,y-18+i*11);ctx.lineTo(x-15+i*2,y+8+i*7);ctx.lineTo(x+15-i*2,y+8+i*7);ctx.fill();}ctx.fillStyle="#ffd166";ctx.fillRect(x-2,y-17,4,4);}

function drawLamp(x,y){ctx.fillStyle="#5a6770";ctx.fillRect(x-2,y-12,4,30);ctx.fillStyle="#ffd166";ctx.fillRect(x-7,y-18,14,9);ctx.fillStyle="#fff3b0";ctx.fillRect(x-4,y-16,8,5);}

function drawStation(){const x=1*T+2,y=11*T+2;ctx.fillStyle="#8d4d43";ctx.fillRect(x,y+17,64,48);ctx.fillStyle="#f7f0df";ctx.fillRect(x-4,y+12,72,9);ctx.fillStyle="#c94f58";ctx.beginPath();ctx.moveTo(x-6,y+15);ctx.lineTo(x+32,y-9);ctx.lineTo(x+70,y+15);ctx.fill();ctx.fillStyle="#ffd166";ctx.font="bold 10px Nunito";ctx.fillText("GIFT HUB",x+7,y+35);ctx.fillStyle="#5c3f49";ctx.fillRect(x+25,y+42,15,23);ctx.fillStyle="#ff5964";ctx.fillRect(x+7,y+45,12,12);ctx.fillStyle="#fff";ctx.fillRect(x+12,y+45,3,12);ctx.fillRect(x+7,y+49,12,3);}

function drawHouse(h){

 const x=h.x,y=h.y,done=h.done;

 ctx.save();

 // Soft footprint keeps each tiny house visually grounded in its road tile.

 ctx.fillStyle="#557d78";ctx.globalAlpha=.22;

 ctx.beginPath();ctx.ellipse(x+16,y+29,19,5,0,0,Math.PI*2);ctx.fill();

 ctx.globalAlpha=1;

 

 // Compact gingerbread walls with a clean rectangular silhouette.

 ctx.fillStyle=done?"#6da78e":"#a85f4d";

 ctx.fillRect(x+4,y+11,24,19);

 ctx.fillStyle=done?"#4f8d78":"#7e493f";

 ctx.fillRect(x+4,y+26,24,4);

 

 // Roof: symmetrical gable with a snow cap and crisp edges.

 ctx.fillStyle=done?"#3d806d":"#8b4148";

 ctx.beginPath();

 ctx.moveTo(x-3,y+13);ctx.lineTo(x+16,y-8);ctx.lineTo(x+35,y+13);

 ctx.closePath();ctx.fill();

 ctx.strokeStyle="#fffaf0";ctx.lineWidth=3;ctx.lineJoin="round";

 ctx.beginPath();ctx.moveTo(x-4,y+12);ctx.lineTo(x+16,y-9);ctx.lineTo(x+36,y+12);ctx.stroke();

 

 // Frosting trim along the eaves.

 ctx.strokeStyle="#fff4df";ctx.lineWidth=2;

 ctx.beginPath();ctx.moveTo(x+2,y+13);ctx.lineTo(x+30,y+13);ctx.stroke();

 for(let i=0;i<5;i++){

   ctx.fillStyle="#fff4df";ctx.beginPath();ctx.arc(x+5+i*5.5,y+15,1.3,0,Math.PI*2);ctx.fill();

 }

 

 // Two bright windows and a centered door.

 ctx.fillStyle="#f7d78e";ctx.fillRect(x+7,y+17,6,6);ctx.fillRect(x+19,y+17,6,6);

 ctx.strokeStyle="#fff0c8";ctx.lineWidth=1;

 ctx.strokeRect(x+7,y+17,6,6);ctx.strokeRect(x+19,y+17,6,6);

 ctx.fillStyle="#63434a";ctx.fillRect(x+14,y+22,5,8);

 ctx.fillStyle="#f6d58d";ctx.fillRect(x+17,y+25,1,1);

 

 // Small candy decorations on the front wall.

 ctx.fillStyle="#f6e8cf";ctx.fillRect(x+5,y+25,3,2);ctx.fillRect(x+24,y+25,3,2);

 

 // Requested-gift marker is a separate badge, not text painted over the roof.

 ctx.fillStyle="#17384a";ctx.beginPath();ctx.arc(x+16,y-12,8,0,Math.PI*2);ctx.fill();

 ctx.fillStyle=done?"#a8f0cf":"#fff0c2";

 ctx.font="bold 11px Nunito";ctx.textAlign="center";ctx.textBaseline="middle";

 ctx.fillText(done?"✓":giftTypes[h.type].symbol,x+16,y-12);

 ctx.textAlign="left";ctx.textBaseline="alphabetic";

 ctx.restore();

}

function drawPlayer(){const x=player.x,y=player.y;const bob=Math.sin(player.frame*1.3)*1.5;ctx.save();ctx.translate(x+player.w/2,y+player.h/2+bob);

 if(player.dash>0){ctx.globalAlpha=.25;ctx.fillStyle="#ffe38b";ctx.beginPath();ctx.ellipse(-12,5,28,10,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}

 // sleigh runners

 ctx.strokeStyle="#9d4f3e";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-19,11);ctx.quadraticCurveTo(0,18,19,11);ctx.stroke();

 // Rudolph

 ctx.fillStyle="#946343";ctx.fillRect(7,-5,15,11);ctx.fillRect(17,-9,7,8);ctx.fillStyle="#d94148";ctx.fillRect(22,-7,5,5);ctx.strokeStyle="#e6d5a6";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(19,-10);ctx.lineTo(16,-17);ctx.lineTo(13,-19);ctx.moveTo(20,-10);ctx.lineTo(24,-17);ctx.lineTo(28,-18);ctx.stroke();

 // Santa pixel-art body/head

 ctx.fillStyle="#c83e4e";ctx.fillRect(-13,-6,19,17);ctx.fillStyle="#f5e8d4";ctx.fillRect(-13,5,19,4);ctx.fillStyle="#fff";ctx.fillRect(-10,-15,14,9);ctx.fillStyle="#e8c5a4";ctx.fillRect(-8,-21,12,10);ctx.fillStyle="#c83e4e";ctx.fillRect(-10,-25,15,6);ctx.fillRect(1,-29,7,7);ctx.fillStyle="#fff";ctx.fillRect(-11,-19,15,3);ctx.fillRect(-5,-12,8,5);ctx.fillStyle="#f8d87c";ctx.fillRect(-5,-2,4,4);

 ctx.restore();}

function drawHud(){ctx.fillStyle="#0c2539e8";ctx.fillRect(0,0,W,42);ctx.fillStyle="#fff";ctx.font="bold 18px Nunito";ctx.fillText("SLEIGH WHAT?!",18,27);ctx.fillStyle=game.time<=10?"#ff7379":"#ffd166";ctx.font="bold 22px Nunito";ctx.fillText("00:"+String(Math.ceil(game.time)).padStart(2,"0"),270,29);ctx.fillStyle="#fff";ctx.font="bold 16px Nunito";ctx.fillText("SCORE  "+game.score,390,27);ctx.fillText("DELIVERIES  "+game.correct+"/5",540,27);ctx.font="12px Nunito";ctx.fillText("GIFT: "+(player.carry?player.carry.name:"EMPTY"),700,26);

 // station prompt

 ctx.font="bold 12px Nunito";ctx.fillStyle="#143449";ctx.fillText("SPACE: COLLECT / DELIVER",18,61);

 if(game.showMap){const mw=156,mh=104,mx=W-mw-16,my=H-mh-16;ctx.fillStyle="#0b2039e8";ctx.fillRect(mx-5,my-5,mw+10,mh+10);for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){ctx.fillStyle=map[y][x]===1?"#f0f5e8":map[y][x]===2?"#93b7b8":"#477b80";ctx.fillRect(mx+x*mw/COLS,my+y*mh/ROWS,mw/COLS+.4,mh/ROWS+.4);}ctx.fillStyle="#ffcc63";ctx.fillRect(mx+1.5*mw/COLS,my+11.5*mh/ROWS,5,5);houses.forEach(h=>{ctx.fillStyle=h.done?"#76d2a9":"#ff6970";ctx.fillRect(mx+(h.x/T+.4)*mw/COLS,my+(h.y/T+.4)*mh/ROWS,5,5);});ctx.fillStyle="#fff";ctx.fillRect(mx+(player.x/T)*mw/COLS,my+(player.y/T)*mh/ROWS,4,4);}

}

function loop(now){if(screen!=="game")return;const dt=Math.min(.04,(now-last)/1000||0);last=now;update(dt);draw();if(screen==="game")raf=requestAnimationFrame(loop);}

function endGame(){if(screen!=="game")return;stopMusic();show("endScreen");screen="end";document.getElementById("endTitle").textContent=game.correct===5?"SLEIGH-BELL SUCCESS!":game.correct>=3?"NICE WORK, SANTA!":"NORTH POLE NEEDS A REMATCH";document.getElementById("endMessage").textContent=game.correct===5?"Every present found its home. Legendary delivery work!":"You made the village brighter. The remaining gifts can wait for the next run.";document.getElementById("finalScore").textContent=game.score;document.getElementById("correctCount").textContent=game.correct;document.getElementById("wrongCount").textContent=game.wrong;document.getElementById("timeLeft").textContent="0s";}

function pause(){if(screen!=="game")return;show("pauseScreen");screen="pause";stopMusic();cancelAnimationFrame(raf);}

function resume(){show("gameScreen");screen="game";last=performance.now();startMusic();raf=requestAnimationFrame(loop);}

function goMenu(){stopMusic();show("menuScreen");screen="menu";cancelAnimationFrame(raf);}

document.getElementById("playBtn").onclick=()=>{soundClick();ensureAudio();show("briefScreen");screen="brief";};

document.getElementById("howBtn").onclick=()=>{soundClick();show("howScreen");screen="how";};

document.getElementById("settingsBtn").onclick=()=>{soundClick();show("settingsScreen");screen="settings";};

document.getElementById("startGameBtn").onclick=startRush;

document.getElementById("resumeBtn").onclick=resume;

document.getElementById("restartBtn").onclick=startRush;

document.getElementById("pauseMenuBtn").onclick=goMenu;

document.getElementById("replayBtn").onclick=startRush;

document.getElementById("endMenuBtn").onclick=goMenu;

document.querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>{soundClick();show(b.dataset.back);screen=b.dataset.back.replace("Screen","");});

document.getElementById("musicToggle").onchange=e=>{musicOn=e.target.checked;if(musicOn&&screen==="game")startMusic();else stopMusic();};

document.getElementById("sfxToggle").onchange=e=>{sfxOn=e.target.checked;};

document.getElementById("snowToggle").onchange=e=>{snowOn=e.target.checked;};

document.getElementById("soundQuick").onclick=()=>{musicOn=!musicOn;document.getElementById("musicToggle").checked=musicOn;if(musicOn&&screen==="game")startMusic();else stopMusic();document.getElementById("soundQuick").textContent=musicOn?"♫":"♪";};

window.addEventListener("keydown",e=>{if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key))e.preventDefault();keys[e.key]=true;keys[e.key.toLowerCase()]=true;if(e.key==="Escape"){if(screen==="game")pause();else if(screen==="pause")resume();}if(e.key.toLowerCase()==="m"&&screen==="game")game.showMap=!game.showMap;if(e.code==="Space"&&screen==="game"&&!e.repeat)interact();});

window.addEventListener("keyup",e=>{keys[e.key]=false;keys[e.key.toLowerCase()]=false;});

window.addEventListener("blur",()=>{keys={};if(screen==="game")pause();});

buildWorld();draw();

})();