import * as pc from './playcanvas.mjs';
import {openLocal} from './transport/local.js';
import {openWebSocket} from './transport/websocket.js';
import {MULTIPLAYER_AVAILABLE} from './deployment.js';
import {targetObject,placementPreview,carryPose,PICK_REACH} from './objects.js';
import {INPUT_KEYS} from './world.js';
import {bindPointerControls} from './pointer-controls.js';
import {planets,add,sub,mul,dot,len,unit,reset,applyLook,setJetpack,lookDirection,rollAngle} from './simulation.js';

const canvas=document.querySelector('#game'),hud=document.querySelector('#hud');
const notice=document.querySelector('#notice'),connection=document.querySelector('#connection');
const lamp=document.querySelector('#lamp'),connectButton=document.querySelector('#connect');
const menu=document.querySelector('#launch'),menuButton=document.querySelector('#menu-button');
const help=document.querySelector('#help'),crosshair=document.querySelector('#cross');
const singleButton=document.querySelector('#single-player'),multiButton=document.querySelector('#multiplayer');
multiButton.disabled=!MULTIPLAYER_AVAILABLE;
document.querySelector('#multi-description').textContent=MULTIPLAYER_AVAILABLE
  ? 'Join the shared universe on this server.'
  : 'Available in the Node.js server edition.';
const app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:true}});
app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
app.setCanvasResolution(pc.RESOLUTION_AUTO);
app.scene.ambientLight=new pc.Color(.35,.35,.4);
app.start();
window.addEventListener('resize',()=>app.resizeCanvas());
const targets=[],remote=new Map(),cubes=new Map();
const objectPanel=document.querySelector('#object-panel'),interaction=document.querySelector('#interaction');
function material(color,emissive=false){
  const m=new pc.StandardMaterial();m.diffuse=new pc.Color(...color);
  if(emissive){m.useLighting=false;m.emissive=new pc.Color(...color);}
  m.update();return m;
}
function shape(name,type,pos,scale,m,parent=app.root){
  const e=new pc.Entity(name);e.addComponent('render',{type});e.render.material=m;
  parent.addChild(e);e.setLocalPosition(...pos);e.setLocalScale(...scale);return e;
}
for(const p of planets){
  shape(p.name,'sphere',p.center,[p.radius*2,p.radius*2,p.radius*2],material(p.id==='P-01'?[.23,.48,.37]:[.55,.32,.22]));
  targets.push({name:p.name,id:p.id,pos:p.center,radius:p.radius});
}
let seed=42;
function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
const ore=material([.65,.48,.24]);
for(let i=0;i<70;i++){
  const p=planets[i%2],u=i<12?unit([(rand()-.5)*.25,1,(rand()-.5)*.25]):unit([rand()-.5,rand()-.5,rand()-.5]);
  const size=1+rand()*3,pos=add(p.center,mul(u,p.radius+size*.35));
  const e=shape('Ore deposit','box',pos,[size,size,size],ore);
  e.setEulerAngles(rand()*180,rand()*180,rand()*180);
  targets.push({name:'Ore deposit',id:'ORE-'+i,pos,radius:size*.866});
}
const starlight=material([.7,.8,1],true);
for(let i=0;i<220;i++){
  const u=unit([rand()-.5,rand()-.5,rand()-.5]);
  shape('Star','box',mul(u,1800),[2,2,2],starlight);
}
const light=new pc.Entity('Sun');light.addComponent('light',{type:'directional',color:new pc.Color(1,.94,.8),intensity:1.7});
light.setEulerAngles(45,35,0);app.root.addChild(light);
const camera=new pc.Entity('Camera');camera.addComponent('camera',{clearColor:new pc.Color(.015,.022,.04),nearClip:.1,farClip:4000,fov:75});app.root.addChild(camera);

const suit=material([.82,.88,.9]),visor=material([.15,.68,.86]),pack=material([.22,.28,.34]),flame=material([.3,.8,1],true);
function makeAvatar(id){
  const root=new pc.Entity(id);app.root.addChild(root);
  shape('Torso','box',[0,-.61,0],[.58,.73,.38],suit,root);
  for(const sign of [-1,1]){
    shape('Arm','box',[sign*.4,-.63,0],[.18,.66,.22],suit,root);
    shape('Leg','box',[sign*.16,-1.29,0],[.25,.66,.28],suit,root);
    shape('Boot','box',[sign*.16,-1.6,-.07],[.26,.18,.42],pack,root);
  }
  shape('Helmet','sphere',[0,.02,0],[.65,.65,.65],suit,root);
  shape('Visor','box',[0,.04,-.28],[.47,.24,.13],visor,root);
  shape('Pack','box',[0,-.65,.36],[.48,.64,.25],pack,root);
  const exhaust=shape('Jetpack','cone',[0,-1.17,.36],[.2,.4,.2],flame,root);
  exhaust.setLocalEulerAngles(180,0,0);
  return {root,exhaust,view:null,state:null,rotation:new pc.Quat()};
}

// A distinct geometric cargo block with directional markings, not decorative ore.
const cargoMaterial=material([.16,.46,.68]),cargoFace=material([.77,.86,.9]),cargoMark=material([.94,.66,.18]);
function makeCube(id,body=cargoMaterial,face=cargoFace,mark=cargoMark){
  const root=new pc.Entity(id);app.root.addChild(root);
  shape('Cargo body','box',[0,0,0],[1,1,1],body,root);
  shape('Face plate','box',[0,0,-.501],[.68,.68,.006],face,root);
  shape('Directional stripe','box',[.17,0,-.506],[.15,.68,.007],mark,root);
  shape('Top stripe','box',[0,.501,-.25],[.66,.006,.16],mark,root);
  return {root,rotation:new pc.Quat(),view:null,state:null};
}
function ghostMaterial(color,opacity){
  const m=material(color,true);
  m.opacity=opacity;m.blendType=pc.BLEND_NORMAL;m.depthWrite=false;m.update();
  return m;
}
const green=ghostMaterial([.28,.94,.65],.35),red=ghostMaterial([.98,.25,.22],.36);
const ghostStripe=ghostMaterial([1,.85,.35],.85);
const ghost=makeCube('Placement preview',green,green,ghostStripe);
ghost.root.enabled=false;
const ghostBody=ghost.root.children.slice(0,2);
function syncCubes(states){
  const present=new Set(states.map(o=>o.id));
  for(const o of states){
    if(!cubes.has(o.id))cubes.set(o.id,makeCube(o.id));
    cubes.get(o.id).state=o;
  }
  for(const [key,c] of cubes)if(!present.has(key)){c.root.destroy();cubes.delete(key);}
}
function clearCubes(){
  for(const c of cubes.values())c.root.destroy();
  cubes.clear();ghost.root.enabled=false;objectPanel.hidden=true;interaction.hidden=true;
}

let transport=null,mode=null,generation=0,id=null,latest=null,local=null,latency=null,sequence=0,pending=[],lastSnapshot=0;
const actions=[];
function queueAction(action){if(id&&actions.length<8)actions.push(action);}
let yaw=0,pitch=0,toggleJet=false,alignRequested=false,resetRequested=false,fps=60,elapsed=0;
const keys=new Set(),allowed=new Set(INPUT_KEYS);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t));
const fmt=a=>a.map(x=>x.toFixed(2)).join(', ');
// Quaternion interpolation is for rendering only; the server owns the basis.
const rotationMatrix=new pc.Mat4(), targetRotation=new pc.Quat(), cameraRotation=new pc.Quat();
const zero=new pc.Vec3(), basisForward=new pc.Vec3(), basisUp=new pc.Vec3();
function orientation(forward,up,out){
  basisForward.set(...forward);basisUp.set(...up);
  return out.setFromMat4(rotationMatrix.setLookAt(zero,basisForward,basisUp));
}
let cameraReady=false;
const array=v=>[v.x,v.y,v.z];
const fallback=reset();
let view={...fallback};
function status(label,online=false){
  connection.textContent=label;connection.classList.toggle('online',online);lamp.classList.toggle('online',online);
}
function clearInputs(){actions.length=0;keys.clear();yaw=pitch=0;toggleJet=alignRequested=resetRequested=false;}
function resetSession(){
  generation++;
  transport?.close();transport=null;
  connectButton.hidden=true;id=null;latest=local=null;latency=null;pending=[];sequence=0;lastSnapshot=0;
  view=reset();cameraReady=false;clearInputs();
  for(const r of remote.values())r.root.destroy();remote.clear();clearCubes();
}
function showMenu(){
  resetSession();mode=null;
  if(document.pointerLockElement===canvas)document.exitPointerLock();
  menu.hidden=false;menuButton.hidden=true;hud.hidden=true;
  notice.hidden=true;help.hidden=true;crosshair.hidden=true;
}
function connect(selected){
  if(!selected||(selected==='multi'&&!MULTIPLAYER_AVAILABLE))return;
  resetSession();mode=selected;
  menu.hidden=true;menuButton.hidden=false;hud.hidden=false;help.hidden=false;crosshair.hidden=false;
  status('STARTING');notice.textContent=mode==='solo'?'Starting local simulation…':'Connecting to server…';notice.hidden=false;
  const current=generation;
  function onMessage(msg){
    if(current!==generation)return;
    if(msg.type==='welcome'){
      id=msg.id;status(mode==='solo'?'LOCAL SIMULATION':'CONNECTED',true);
      notice.textContent='Click the scene to play';
      notice.hidden=document.pointerLockElement===canvas;
    }
    if(msg.type==='pong')latency=Math.max(0,performance.now()-msg.t);
    if(msg.type!=='snapshot')return;
    latest=msg;lastSnapshot=performance.now();syncCubes(msg.objects??[]);
    local=msg.players.find(p=>p.id===id);
    if(local)pending=pending.filter(p=>p.seq>local.ack);
    const present=new Set();
    for(const p of msg.players){
      if(p.id===id)continue;
      present.add(p.id);
      if(!remote.has(p.id))remote.set(p.id,makeAvatar(p.id));
      remote.get(p.id).state=p;
    }
    for(const [key,r] of remote)if(!present.has(key)){r.root.destroy();remote.delete(key);}
  }
  function onClose(message){
    if(current!==generation)return;
    resetSession();
    status(mode==='solo'?'LOCAL SIMULATION STOPPED':'DISCONNECTED');
    connectButton.textContent=mode==='solo'?'Restart':'Reconnect';
    connectButton.hidden=false;hud.hidden=false;notice.hidden=false;notice.textContent=message;
    if(document.pointerLockElement===canvas)document.exitPointerLock();
  }
  try{
    transport=(mode==='solo'?openLocal:openWebSocket)({onMessage,onClose});
  }catch{
    onClose('Unable to start this mode. Try again or return to the menu.');
  }
}
singleButton.onclick=()=>connect('solo');
multiButton.onclick=()=>connect('multi');
menuButton.onclick=showMenu;
connectButton.onclick=()=>connect(mode);
function send(m){return transport?.send(m)??false;}
setInterval(()=>{
  if(!id)return;
  const m={type:'input',seq:sequence+1,keys:[...keys],yaw:clamp(yaw,-Math.PI,Math.PI),pitch:clamp(pitch,-Math.PI,Math.PI),toggleJet,alignGravity:alignRequested,reset:resetRequested,action:actions[0]??null};
  if(send(m)){if(actions.length)actions.shift();sequence++;pending.push(m);if(pending.length>180)pending.shift();yaw=pitch=0;toggleJet=alignRequested=resetRequested=false;}
},1000/30);
setInterval(()=>send({type:'ping',t:performance.now()}),1000);
bindPointerControls(canvas,document,()=>!!id&&menu.hidden,queueAction);
document.addEventListener('pointerlockchange',()=>{
  const locked=document.pointerLockElement===canvas;
  if(!locked)clearInputs();
  if(id){notice.hidden=locked;notice.textContent='Click the scene to play';}
});
window.addEventListener('blur',clearInputs);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInputs();});
window.addEventListener('keydown',e=>{
  if(mode&&e.code==='F3'){e.preventDefault();if(!e.repeat)hud.hidden=!hud.hidden;return;}
  if(document.pointerLockElement!==canvas)return;
  if(allowed.has(e.code)){e.preventDefault();keys.add(e.code);}
  if(e.repeat)return;
  if(e.code==='KeyJ')toggleJet=!toggleJet;
  if(e.code==='KeyR')resetRequested=true;
  if(e.code==='KeyG')alignRequested=true;
  if(e.code==='KeyF'){e.preventDefault();queueAction('pick');}
  if(e.code==='KeyX'){e.preventDefault();queueAction('drop');}
});
window.addEventListener('keyup',e=>keys.delete(e.code));
document.addEventListener('mousemove',e=>{
  if(document.pointerLockElement!==canvas)return;
  yaw-=e.movementX*.002;pitch-=e.movementY*.002;
});
function pick(pos,dir,objectHit){
  let best=null;
  const candidates=[...targets,...[...remote].filter(([,r])=>r.view).map(([id,r])=>({id,name:'Player',pos:add(r.view.pos,mul(r.view.up,-.42)),radius:.85}))];
  for(const t of candidates){
    const oc=sub(pos,t.pos),b=dot(oc,dir),c=dot(oc,oc)-t.radius*t.radius,disc=b*b-c;
    if(disc<0)continue;
    const d=-b-Math.sqrt(disc);
    if(d>=0&&(!best||d<best.d))best={...t,d};
  }
  if(objectHit&&(!best||objectHit.distance<best.d))
    return {name:'Cargo cube',id:objectHit.object.id,d:objectHit.distance};
  return best;
}
function rows(el,data){
  const list=document.querySelector(el);
  list.replaceChildren(...data.flatMap(([k,v])=>{
    const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;return [dt,dd];
  }));
}
app.on('update',dt=>{
  fps=fps*.95+.05/Math.max(dt,.001);
  const a=1-Math.exp(-22*dt);
  if(local){
    // Smooth server positions; apply unacknowledged look input only for responsive camera.
    const snap=len(sub(view.pos,local.pos))>20;
    view={...local,pos:snap?local.pos:mix(view.pos,local.pos,a),forward:local.forward,pitch:local.pitch};
    for(const m of [...pending,{yaw,pitch,toggleJet}]){
      if(m.reset)continue;
      if(m.toggleJet)setJetpack(view,!view.jet);
      applyLook(view,m.yaw,m.pitch);
    }
    if(snap)cameraReady=false;
  }
  orientation(lookDirection(view),view.up,targetRotation);
  if(!cameraReady||(!view.jet&&!view.aligning))cameraRotation.copy(targetRotation);
  else cameraRotation.slerp(cameraRotation,targetRotation,1-Math.exp(-45*dt));
  cameraReady=true;
  camera.setPosition(...view.pos);camera.setRotation(cameraRotation);
  const dir=array(camera.forward), actualUp=array(camera.up);
  for(const r of remote.values()){
    const p=r.state;
    const snap=!r.view||len(sub(r.view.pos,p.pos))>20;
    orientation(p.forward,p.up,targetRotation);
    if(snap)r.rotation.copy(targetRotation);
    else r.rotation.slerp(r.rotation,targetRotation,a);
    r.view={...p,pos:snap?p.pos:mix(r.view.pos,p.pos,a)};
    r.root.setPosition(...r.view.pos);
    r.root.setRotation(r.rotation);
    r.view.up=array(r.root.up);
    r.exhaust.enabled=p.jet;
  }
  const objectStates=latest?.objects??[];
  // Render the local held object using the smoothed camera pose; other cubes
  // interpolate authoritative snapshots. No object physics runs on this client.
  const actor={...view,forward:dir,up:actualUp,pitch:0};
  for(const c of cubes.values()){
    const o=c.state;
    const next=o.holder===id?{...o,...carryPose(actor,o)}:o;
    const snap=!c.view||c.view.state!==o.state||o.holder===id||len(sub(c.view.pos,next.pos))>20;
    orientation(next.forward,next.up,targetRotation);
    if(snap)c.rotation.copy(targetRotation);
    else c.rotation.slerp(c.rotation,targetRotation,a);
    c.view={...next,pos:snap?next.pos:mix(c.view.pos,next.pos,a)};
    c.root.setPosition(...c.view.pos);c.root.setRotation(c.rotation);
  }
  const displayed=[...cubes.values()].filter(c=>c.state.holder!==id).map(c=>c.view);
  const objectHit=local?targetObject(view.pos,dir,displayed):null;
  const preview=local?.heldObject?placementPreview(actor,objectStates,[actor,...latest.players.filter(p=>p.id!==id)]):null;
  ghost.root.enabled=!!preview?.pos&&document.pointerLockElement===canvas;
  if(ghost.root.enabled){
    ghost.root.setPosition(...preview.pos);
    orientation(preview.forward,preview.up,targetRotation);
    ghost.root.setRotation(targetRotation);
    const material=preview.valid?green:red;
    for(const child of ghostBody)if(child.render.material!==material)child.render.material=material;
  }
  interaction.hidden=!local||!menu.hidden;
  if(local){
    const hint=local.heldObject?(preview?.reason??'Aim at nearby ground')+' · X drop · RMB rotate':
      objectHit&&objectHit.distance<=PICK_REACH&&!objectHit.object.holder?'F pick up '+objectHit.object.id:'Look at a blue cube and press F';
    const message=(local.objectMessage?local.objectMessage+'  |  ':'')+hint;
    if(interaction.textContent!==message)interaction.textContent=message;
  }
  objectPanel.hidden=!local||hud.hidden;
  elapsed+=dt;
  if(elapsed<.12)return;elapsed=0;
  if(id&&lastSnapshot&&performance.now()-lastSnapshot>1500)status('WAITING FOR STATE');
  else if(id)status(mode==='solo'?'LOCAL SIMULATION':'CONNECTED',true);
  const s=local,p=planets.find(p=>p.id===s?.source);
  const nearest=local?planets.reduce((a,b)=>len(sub(s.pos,a.center))-a.radius<len(sub(s.pos,b.center))-b.radius?a:b):null;
  const t=local?pick(view.pos,dir,objectHit):null;
  const referenceUp=p?unit(sub(view.pos,p.center)):[0,1,0];
  const roll=rollAngle(dir,actualUp,referenceUp);
  const elevation=Math.asin(clamp(dot(dir,referenceUp),-1,1));
  rows('#diagnostics',[
    ['Looking at',t?t.name+' ['+t.id+']':'—'],['Distance',t?t.d.toFixed(2)+' m':'—'],
    ['Position',s?fmt(s.pos)+' m':'—'],['Velocity',s?fmt(s.vel)+' m/s':'—'],
    ['Speed',s?len(s.vel).toFixed(2)+' m/s':'—'],
    ['Altitude',nearest?Math.max(0,len(sub(s.pos,nearest.center))-nearest.radius-1.7).toFixed(2)+' m':'—'],
    ['Nearest planet',nearest?.name??'—'],['Gravity',s?s.gravity.toFixed(2)+' m/s²':'—'],['Gravity source',p?.name??'None'],
    ['Look vector',local?fmt(dir):'—'],['Local up',local?fmt(actualUp):'—'],
    ['Pitch',local?(elevation*180/Math.PI).toFixed(1)+'°':'—'],
    ['Roll',local&&roll!==null?(roll*180/Math.PI).toFixed(1)+'°':'—'],
    ['Grounded',s?(s.grounded?'YES':'NO'):'—'],['Jetpack',s?(s.jet?'ON':'OFF'):'—'],
    ['Orientation',s?(s.aligning?'ALIGNING':s.jet?'INERTIAL':p?'GRAVITY ALIGNED':'FREE SPACE'):'—'],
    ['Gravity assist',s?(s.jet?'ON':'OFF'):'—'],['FPS',fps.toFixed(0)]
  ]);
  const inspected=objectHit?.object??objectStates.find(o=>o.id===local?.heldObject);
  rows('#object-diagnostics',[
    ['World objects',objectStates.length],['Held',local?.heldObject??'—'],
    ['Inspect',inspected?.id??'—'],['State',inspected?.state?.toUpperCase()??'—'],
    ['Mass',inspected?inspected.mass+' kg':'—'],['Position',inspected?fmt(inspected.pos)+' m':'—'],
    ['Velocity',inspected?fmt(inspected.vel)+' m/s':'—'],
    ['Added rotation',local?.heldObject?(local.placementTurns*90)+'°':'—']
  ]);
  rows('#network',[
    ['Mode',mode==='solo'?'SINGLE-PLAYER':mode==='multi'?'MULTIPLAYER':'—'],
    ['Player ID',id??'—'],[mode==='solo'?'Local players':'Players online',latest?.players.length??'—'],
    ['Simulation host',mode==='solo'?'WEB WORKER':mode==='multi'?location.host:'—'],
    ['Round-trip time',mode==='solo'?'LOCAL':latency===null?'—':latency.toFixed(1)+' ms'],
    ['Tick rate',latest?latest.tickRate+' Hz':'—'],
    ['Simulation tick',latest?.tick??'—'],['Uptime',latest?Math.floor(latest.uptime)+' s':'—']
  ]);
});
