export type PeerAction={userId:string;action:'hide'|'block'|'show'|'unblock'};
const eventName='spellful:peer-safety';
let channel:BroadcastChannel|undefined;
function emit(action:PeerAction){
  window.dispatchEvent(new CustomEvent(eventName,{detail:action}));
}
export function connectPeerSafety(viewer:string){
  if(typeof BroadcastChannel==='undefined')return;
  const bus=new BroadcastChannel('spellful-safety-'+viewer);
  channel=bus;
  bus.onmessage=({data})=>{
    if(typeof data?.userId==='string'&&['hide','show','block','unblock'].includes(data.action))emit(data);
  };
  return ()=>{bus.close();if(channel===bus)channel=undefined};
}
export function notifyPeerSafety(action:PeerAction){
  channel?.postMessage(action);
  emit(action);
}
