// Same message objects as the WebSocket transport, without serialization/network.
export function openLocal({onMessage,onClose}){
  const worker=new Worker(new URL('../workers/simulation-worker.js',import.meta.url),{type:'module'});
  let closed=false;
  function fail(){
    if(closed)return;
    closed=true;worker.terminate();
    onClose('Local simulation stopped. Try restarting it.');
  }
  worker.onmessage=({data})=>{if(!closed)onMessage(data);};
  worker.onerror=fail;
  worker.onmessageerror=fail;
  return {
    send(message){if(closed)return false;worker.postMessage(message);return true;},
    close(){closed=true;worker.terminate();}
  };
}
