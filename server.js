import http from 'node:http';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { WebSocketServer, WebSocket } from 'ws';
import { planets, reset, step, rotate, unit, mul, add } from './simulation.js';

export const TICK_RATE = 30;
const keysAllowed = new Set(['KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft']);
const clamp = (x,min,max) => Math.max(min, Math.min(max,x));
const files = {
  '/': ['index.html','text/html'],
  '/index.html': ['index.html','text/html'],
  '/main.js': ['main.js','text/javascript'],
  '/simulation.js': ['simulation.js','text/javascript'],
  '/style.css': ['style.css','text/css'],
  '/playcanvas.mjs': ['node_modules/playcanvas/build/playcanvas.mjs','text/javascript']
};

function spawn(slot) {
  const s = reset();
  // Separate adjacent arrivals by about 4 metres, on the planet surface.
  const angle = Math.PI/2 + (slot-1)*2.399963;
  const r = 4 * Math.sqrt(slot);
  s.up = unit([r*Math.cos(angle),150,r*Math.sin(angle)]);
  s.pos = add(planets[0].center,mul(s.up,151.7));
  s.forward = unit([0,s.up[2],-s.up[1]]);
  return s;
}

export function createGameServer() {
  const players = new Map();
  let serial = 0, tick = 0;
  const started = performance.now();
  const server = http.createServer(async (req,res) => {
    const file = files[req.url?.split('?')[0]];
    if (!file || !['GET','HEAD'].includes(req.method)) {
      res.writeHead(404); res.end('Not found'); return;
    }
    try {
      const bytes = await readFile(new URL(file[0],import.meta.url));
      res.writeHead(200,{'Content-Type':file[1]+'; charset=utf-8','Cache-Control':'no-cache'});
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch { res.writeHead(500); res.end('File missing. Run npm ci first.'); }
  });
  const wss = new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false});
  server.on('upgrade',(req,socket,head) => {
    // Reject cross-origin browser connections. Non-browser test clients may omit Origin.
    let sameOrigin = !req.headers.origin;
    try { sameOrigin ||= new URL(req.headers.origin).host === req.headers.host; } catch {}
    if (req.url !== '/game' || !sameOrigin || players.size >= 32) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return;
    }
    wss.handleUpgrade(req,socket,head,ws => wss.emit('connection',ws));
  });
  const send = (ws,msg) => {
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 256*1024)
      ws.send(JSON.stringify(msg));
  };
  wss.on('connection',ws => {
    const id = 'PLAYER-'+String(++serial).padStart(3,'0');
    const used = new Set([...players.values()].map(p=>p.slot));
    let slot = 0; while(used.has(slot)) slot++;
    const p = {id,slot,ws,state:spawn(slot),keys:new Set(),ack:0,lastInput:performance.now(),alive:true,rateStart:performance.now(),messages:0};
    players.set(id,p);
    send(ws,{type:'welcome',id,tickRate:TICK_RATE});
    ws.on('pong',()=>p.alive=true);
    ws.on('error',()=>ws.terminate());
    ws.on('close',()=>players.delete(id));
    ws.on('message',raw=>{
      const now = performance.now();
      if(now-p.rateStart>1000){p.rateStart=now;p.messages=0;}
      if(++p.messages>120){ws.close(1008,'Rate limit');return;}
      let m; try{m=JSON.parse(raw.toString());}catch{return;}
      if(!m || typeof m!=='object')return;
      if(m.type==='ping' && Number.isFinite(m.t)){send(ws,{type:'pong',t:m.t});return;}
      if(m.type!=='input'||!Number.isSafeInteger(m.seq)||m.seq<=p.ack||
         !Array.isArray(m.keys)||!Number.isFinite(m.yaw)||!Number.isFinite(m.pitch))return;
      p.ack=m.seq;
      p.lastInput=now;
      p.keys=new Set(m.keys.filter(k=>keysAllowed.has(k)));
      if(m.reset===true){p.state=spawn(p.slot);p.keys.clear();}
      const s=p.state;
      if(m.toggleJet===true){
        s.jet=!s.jet;
        s.aligning=false; // enabling flight freezes the current reference frame
      }
      if(m.alignGravity===true && s.jet && s.source)s.aligning=true;
      s.forward=rotate(s.forward,s.up,clamp(m.yaw,-Math.PI,Math.PI));
      s.pitch=clamp(s.pitch+clamp(m.pitch,-Math.PI,Math.PI),-1.54,1.54);
    });
  });
  let previous=performance.now(), accumulator=0;
  const loop=setInterval(()=>{
    const now=performance.now();
    accumulator+=Math.min((now-previous)/1000,0.25);
    previous=now;
    let advanced=false;
    while(accumulator>=1/TICK_RATE){
      accumulator-=1/TICK_RATE;tick++;advanced=true;
      for(const p of players.values()){
        if(now-p.lastInput>500)p.keys.clear();
        for(let i=0;i<4;i++)step(p.state,p.keys,1/120);
      }
    }
    if(!advanced)return;
    const msg={type:'snapshot',tick,tickRate:TICK_RATE,uptime:(now-started)/1000,
      players:[...players.values()].map(p=>({id:p.id,ack:p.ack,...p.state,source:p.state.source?.id??null}))};
    for(const p of players.values())send(p.ws,msg);
  }, 1000/120);
  const heartbeat=setInterval(()=>{
    for(const p of players.values()){
      if(!p.alive){p.ws.terminate();continue;}
      p.alive=false;p.ws.ping();
    }
  },10000);
  async function close(){
    clearInterval(loop);clearInterval(heartbeat);
    for(const p of players.values())p.ws.terminate();
    await new Promise(resolve=>wss.close(resolve));
    if(server.listening)await new Promise(resolve=>server.close(resolve));
  }
  return {server,close};
}

if(process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const port=Number(process.env.PORT||8000), host=process.env.HOST||'0.0.0.0';
  const game=createGameServer();
  game.server.listen(port,host,()=>console.log('Planet Experiment — http://localhost:'+port+' (bind '+host+')'));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>game.close().then(()=>process.exit(0)));
}
