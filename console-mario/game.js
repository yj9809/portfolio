"use strict";
const VIEW=30, WORLD=60, TOP=9, PW=.76, PH=.88, GROUND=25.75;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const overlap=(x,w,left,right)=>x+w>left+.0001 && x<right-.0001;
function newScene(mode){return {mode,x:mode==='ride'?4.8:6,y:TOP-PH,vy:0,on:true,px:9,t:0,cam:0,step:0,auto:false,stage:0,won:false,fail:false,distance:0};}
function cp(s,dt,keys){
  if(s.won||s.fail)return;
  const lastX=s.x,lastCamera=s.cam,old=s.px;
  const onDeck=s.mode==='ride' && s.on && Math.abs(s.y+PH-TOP)<.001 && overlap(s.x,PW,old,old+5.8);
  s.t+=dt;
  const phase=(Math.max(0,s.t-1.8)*2.5)%20;
  s.px=9+Math.round(Math.min(phase,20-phase)*4)/4;
  const hop=keys.jump&&s.on;
  if(hop){s.vy=-10.2;s.on=false;}
  if(onDeck&&!hop){
    s.x+=s.px-old; s.step=Math.max(s.step,1);
    if(!keys.left&&!keys.right){s.distance+=Math.abs(s.px-old);if(s.distance>=1)s.step=Math.max(s.step,2);}
  }
  // The original blocks leftward movement at the current camera edge.
  s.x=clamp(s.x+(+keys.right-+keys.left)*6.8*dt,s.cam,WORLD-PW);
  const previousBottom=s.y+PH;
  s.vy+=21*dt; s.y+=s.vy*dt; s.on=false;
  const surfaces=s.mode==='ride'?[[s.px,s.px+5.8],[0,9],[GROUND,WORLD]]:[[0,WORLD]];
  if(s.vy>=0&&previousBottom<=TOP+.001&&s.y+PH>=TOP && surfaces.some(([a,b])=>overlap(s.x,PW,a,b))){
    s.y=TOP-PH;s.vy=0;s.on=true;
  }
  if(s.mode==='ride'){
    if(s.y>13){s.fail=true;return;}
    if(s.x>=28.6 && s.on){s.won=true;if(s.step>=2)s.step=3;}
  }
  s.cam=clamp(Math.max(s.cam,s.x-VIEW/2),0,WORLD-VIEW);
  if(s.mode==='camera'){
    if(s.cam>0)s.step=Math.max(s.step,1);
    if(s.step>=1&&lastX>s.x+.001&&Math.abs(lastCamera-s.cam)<.001)s.step=Math.max(s.step,2);
    if(s.step>=2&&s.cam>=WORLD-VIEW)s.step=3;
  }
}
function automatic(s){
  const off={left:false,right:false,jump:false};
  if(s.mode==='camera'){
    if(!s.stage&&s.x>=27)s.stage=1;
    if(s.stage===1&&s.x<=21)s.stage=2;
    if(s.stage===2&&s.cam>=WORLD-VIEW)s.stage=3;
    return {...off,left:s.stage===1,right:s.stage===0||s.stage===2};
  }
  if(s.stage===0&&s.x>=9.6)s.stage=1;
  if(s.stage===1&&s.px>=18.95&&s.step>=2){s.stage=2;return {...off,right:true,jump:true};}
  return {...off,right:s.stage===0||s.stage===2};
}
if(typeof module!=="undefined")module.exports={newScene,cp,automatic};
if(typeof document!=="undefined"){
const $=id=>document.getElementById(id),canvas=$('view'),ctx=canvas.getContext('2d'), C=28, tabs=[$('ride-tab'),$('camera-tab')];
const keys=new Set(),touch=new Map();
let jumpQueue=false, started=false, s=newScene('ride'), last=0,carry=0, oldState='',inView=true;
const readouts={
ride:['발판에 올라타기','입력 없이 같이 이동하기','점프로 건너가기'],
camera:['가운데를 지나 오른쪽으로 가기','왼쪽으로 돌아가도 화면이 멈추는지 보기','오른쪽 끝까지 가기']};
const notes={
ride:['오른쪽으로 움직여 노란 발판에 올라탄 뒤, 이동 버튼에서 손을 떼 보세요.','발판에 올라탔어요. 이동 버튼에서 손을 떼면 발판이 캐릭터를 데려갑니다.','입력 없이 이동했어요. 발판이 오른쪽 끝에 가까워지면 오른쪽으로 점프하세요.','건너편에 도착했어요. 입력 없이 발판과 함께 이동한 뒤 직접 점프해 건넜습니다.'],
camera:['오른쪽으로 걸어 가운데 점선을 지나 보세요. 그때부터 화면이 따라갑니다.','이번에는 왼쪽으로 움직여 보세요. 화면은 그대로이고, 캐릭터는 화면 왼쪽 끝에서 멈춥니다.','화면이 왼쪽으로 돌아가지 않았어요. 다시 오른쪽으로 가서 맵 끝을 확인하세요.','맵 끝에 도착하면 캐릭터가 더 오른쪽으로 가도 화면은 더 움직이지 않습니다.']};
function reset(mode=s.mode,auto=false){
  s=newScene(mode);s.auto=auto;started=auto;jumpQueue=false;oldState='';keys.clear();touch.clear();carry=0;
  const i=mode==='ride'?0:1;
  tabs.forEach((t,j)=>{t.setAttribute('aria-selected',String(i===j));t.tabIndex=i===j?0:-1;});
  $('scene').setAttribute('aria-labelledby',tabs[i].id);
  canvas.setAttribute('aria-label',i?'문자로 그린 카메라 체험. 화면 가운데 점선과 위치 눈금이 있습니다.':'문자로 그린 발판 체험. M 캐릭터와 노란 발판, 오른쪽 도착 깃발이 있습니다.');
  $('stage-name').textContent=i?'CAMERA':'PLATFORM';
  $('lab-heading').textContent=i?'오른쪽으로만 따라가는 카메라':'직접 타 보는 움직이는 발판';
  $('second-label').textContent=i?'카메라 X':'발판 X';
  $('third-label').textContent=i?'화면 안의 캐릭터 X':'입력 없이 이동한 거리';
  $('scene-caption').textContent=i?'M 캐릭터 · 점선 화면 가운데 · CAM 화면의 시작 위치':'M 캐릭터 · = 움직이는 발판 · G 도착';
  Array.from($('steps').children).forEach((li,j)=>{li.textContent=readouts[mode][j];});
  draw();writeState();
}
function line(txt,x,y,color='#77905b',size=17,bold=false){ctx.font=(bold?'700 ':'')+size+'px ui-monospace, Consolas, monospace';ctx.fillStyle=color;ctx.fillText(txt,x,y);}
function draw(){
  if(!ctx)return;
  const w=canvas.width,h=canvas.height, cam=s.cam;
  ctx.fillStyle='#101810';ctx.fillRect(0,0,w,h);
  const left=Math.floor(cam);
  const X=n=>(n-cam)*C;
  ctx.strokeStyle='#243422';ctx.lineWidth=1;ctx.beginPath();
  for(let i=left;i<=left+VIEW+1;i++){const x=X(i);ctx.moveTo(x,0);ctx.lineTo(x,h);}
  for(let y=0;y<h;y+=C){ctx.moveTo(0,y);ctx.lineTo(w,y);}ctx.stroke();
  for(let i=left;i<=left+VIEW+1;i++){if(i%5===0){const x=X(i);ctx.fillStyle='#283c25';ctx.fillRect(x,0,1,21);line(String(i).padStart(2,'0'),x+4,17,'#91a281',13);}}
  if(s.mode==='camera'){
    ctx.strokeStyle='#91a85c';ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(w/2,24);ctx.lineTo(w/2,C*TOP);ctx.stroke();ctx.setLineDash([]);
    line('CENTER',w/2+6,42,'#b5c983',14,true);
  } else {
    const guideStart=X(9),guideEnd=X(19+5.8);
    ctx.strokeStyle='#615435';ctx.setLineDash([4,5]);ctx.beginPath();ctx.moveTo(guideStart,C*(TOP+2.1));ctx.lineTo(guideEnd,C*(TOP+2.1));ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle='#635131';ctx.fillRect(X(s.px)+3,TOP*C,5.8*C-6,C*1.33);
    for(let i=0;i<5.8;i++){line('=',X(s.px+i)+7,(TOP+.75)*C,'#ffce70',23,true);line('=',X(s.px+i)+7,(TOP+1.35)*C,'#cea459',19,true);}
    ctx.fillStyle='#c5e485';ctx.fillRect(X(29)+7,C*6.7,2,C*2.3);
    ctx.fillStyle='#c5e485';ctx.fillRect(X(29)+8,C*6.7,C*.84,C*.72);line('G',X(29)+12,C*7.27,'#223116',17,true);
  }
  for(let x=left;x<=left+VIEW+1;x++){
    if(s.mode==='camera'||x<9||x>=Math.floor(GROUND)){
      let start=x, width=1;if(s.mode==='ride'&&x===Math.floor(GROUND)){start=GROUND;width=x+1-GROUND;}
      ctx.fillStyle='#34462b';ctx.fillRect(X(start),TOP*C,width*C,h-TOP*C);
      ctx.fillStyle='#7b985c';ctx.fillRect(X(start),TOP*C,width*C,2);
      for(let j=0;j<5;j++)line(j===0?'#':'+',X(start)+6,C*(TOP+j+.83),j===0?'#b7c490':'#607552',21,false);
    }
  }
  const x=X(s.x), y=s.y*C;
  ctx.fillStyle='#d5f38c';ctx.fillRect(x+1,y+2,20,22);line('M',x+5,y+19,'#162014',16,true);
}
function writeState(){
  const standing=s.mode==='ride'&&s.on&&overlap(s.x,PW,s.px,s.px+5.8);
  $('stat').textContent='CAM '+String(Math.floor(s.cam)).padStart(2,'0');
  $('scene-mode').textContent=s.fail?'RETRY':s.won?'CLEAR':s.auto?'DEMO':s.step===3&&!started?'END':!started?'READY':standing?'ON PLATFORM':'PLAY';
  const metric=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
  metric('world-x',s.x.toFixed(2));
  metric('second-value',(s.mode==='ride'?s.px:s.cam).toFixed(2));
  metric('third-value',s.mode==='ride'?s.distance.toFixed(2)+'칸':(s.x-s.cam).toFixed(2));
  const label=s.won&&s.auto?'시범 완료. 이동 입력 없이 발판을 타고 간 다음, 점프로 건너편에 도착했습니다.':s.won&&s.step<3?'건너편에 도착했어요. 다시 시작해 발판에서 손을 떼고 이동한 거리도 확인해 보세요.':s.fail?'아래로 떨어졌어요. 다시 시작하거나 시범을 볼 수 있어요.':notes[s.mode][s.step];
  if(oldState!==label){
    oldState=label;$('instruction').textContent=label;$('live').textContent=label;
    Array.from($('steps').children).forEach((li,i)=>li.classList.toggle('done',i<s.step));
  }
  $('demo').textContent=s.auto&&!s.won&&!s.fail?'시범 멈추기':'시범 보기';
  document.querySelectorAll('[data-key]').forEach(b=>{b.classList.toggle('held',[...touch.values()].includes(b.dataset.key)||keys.has(b.dataset.key));});
}
canvas.addEventListener('pointerdown',()=>canvas.focus({preventScroll:true}));
const mappings={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'jump',w:'jump',' ':'jump'};
function action(){if(s.auto||s.won||s.fail)reset(s.mode);started=true;canvas.focus({preventScroll:true});}
window.addEventListener('keydown',e=>{
  const k=mappings[e.key.length===1?e.key.toLowerCase():e.key];
  if(!k||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,textarea,[contenteditable],[role=tab]')||e.key===' '&&e.target.closest?.('button,a,summary'))return;
  if(!inView||!$('scene').contains(document.activeElement))return;e.preventDefault(); if(e.repeat)return;
  action();keys.add(k);if(k==='jump')jumpQueue=true;
});
window.addEventListener('keyup',e=>{const k=mappings[e.key.length===1?e.key.toLowerCase():e.key];if(k)keys.delete(k);});
window.addEventListener('blur',()=>{keys.clear();touch.clear();jumpQueue=false;});
document.querySelectorAll('[data-key]').forEach(button=>{
  button.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();action();touch.set(e.pointerId,button.dataset.key);button.setPointerCapture(e.pointerId);if(button.dataset.key==='jump')jumpQueue=true;});
  const up=e=>touch.delete(e.pointerId);
  ['pointerup','pointercancel','lostpointercapture'].forEach(x=>button.addEventListener(x,up));
  button.addEventListener('click',e=>{if(e.detail!==0)return;action();if(button.dataset.key==='jump'){jumpQueue=true;return;}const k=button.dataset.key;keys.add(k);setTimeout(()=>keys.delete(k),190);});
});
tabs.forEach((t,i)=>{
 t.addEventListener('click',()=>reset(i?'camera':'ride'));
 t.addEventListener('keydown',e=>{if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?1:1-i;reset(j?'camera':'ride');tabs[j].focus();});
});
$('demo').addEventListener('click',()=>{if(s.auto&&!s.won&&!s.fail){reset(s.mode);return;}
  reset(s.mode,true);
  if(canvas.getBoundingClientRect().top<56||canvas.getBoundingClientRect().bottom>window.innerHeight)
    $('scene').scrollIntoView({block:'start',behavior:'instant'});});
$('reset').addEventListener('click',()=>reset());
if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{inView=entry.isIntersecting; if(!inView){keys.clear();touch.clear();jumpQueue=false;}},{threshold:.15}).observe(canvas);
function frame(now){
 const dt=clamp((now-(last||now))/1000,0,.05);last=now;
 if(started&&inView&&!document.hidden){
   carry+=dt;while(carry>=1/120){
      let input;
      if(s.auto)input=automatic(s);
      else{const held=[...touch.values()];input={left:keys.has('left')||held.includes('left'),right:keys.has('right')||held.includes('right'),jump:jumpQueue};}
      cp(s,1/120,input);jumpQueue=false;carry-=1/120;
   }
   if(s.mode==='camera'&&s.auto&&s.stage===3){s.auto=false;started=false;}
   draw();writeState();if(s.won||s.fail)started=false;
 }
 requestAnimationFrame(frame);
}
reset();requestAnimationFrame(frame);
}
