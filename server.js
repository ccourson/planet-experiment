import http from 'node:http';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { WebSocketServer, WebSocket } from 'ws';
import { createWorld, TICK_RATE, PHYSICS_RATE } from './world.js';

export { TICK_RATE };
const files = {
  '/': ['index.html','text/html'],
  '/index.html': ['index.html','text/html'],
  '/main.js': ['main.js','text/javascript'],
  '/simulation.js': ['simulation.js','text/javascript'],
  '/pointer-controls.js': ['pointer-controls.js','text/javascript'],
  '/objects.js': ['objects.js','text/javascript'],
  '/world.js': ['world.js','text/javascript'],
  '/deployment.js': ['deployment.js','text/javascript'],
  '/transport/local.js': ['transport/local.js','text/javascript'],
  '/transport/websocket.js': ['transport/websocket.js','text/javascript'],
  '/workers/simulation-worker.js': ['workers/simulation-worker.js','text/javascript'],
  '/style.css': ['style.css','text/css'],
  '/playcanvas.mjs': ['node_modules/playcanvas/build/playcanvas.mjs','text/javascript']
};

export function createGameServer() {
  const world=createWorld();
  const players=new Map(); // transport-specific socket and rate-limit state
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
    const welcome=world.join();
    if(!welcome){ws.close(1013,'World full');return;}
    const id=welcome.id;
    const p={ws,alive:true,rateStart:performance.now(),messages:0};
    players.set(id,p);
    send(ws,welcome);
    ws.on('pong',()=>p.alive=true);
    ws.on('error',()=>ws.terminate());
    ws.on('close',()=>{players.delete(id);world.leave(id);});
    ws.on('message',raw=>{
      const now = performance.now();
      if(now-p.rateStart>1000){p.rateStart=now;p.messages=0;}
      if(++p.messages>120){ws.close(1008,'Rate limit');return;}
      let m; try{m=JSON.parse(raw.toString());}catch{return;}
      const reply=world.receive(id,m);
      if(reply)send(ws,reply);
    });
  });
  const loop=setInterval(()=>{
    const msg=world.advance();
    if(msg)for(const p of players.values())send(p.ws,msg);
  },1000/PHYSICS_RATE);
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
