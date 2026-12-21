export function openWebSocket({onMessage,onClose}){
  const url=new URL('game',new URL('../',import.meta.url));
  url.protocol=location.protocol==='https:'?'wss:':'ws:';
  const socket=new WebSocket(url);
  let closed=false;
  socket.onmessage=({data})=>{if(!closed)onMessage(JSON.parse(data));};
  socket.onclose=()=>{if(!closed){closed=true;onClose('Server disconnected. Restart it, then reconnect.');}};
  socket.onerror=()=>{if(!closed)socket.close();};
  return {
    send(message){
      if(closed||socket.readyState!==WebSocket.OPEN||socket.bufferedAmount>=65536)return false;
      socket.send(JSON.stringify(message));return true;
    },
    close(){closed=true;socket.close();}
  };
}
