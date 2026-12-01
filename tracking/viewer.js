// Presentation only. No credentials/order tokens in the URL or network calls.
// The embedding storefront owns its receipt authorization and refresh request.
import {openShipmentTracking} from '../src/account/shippingTracking.js';
let parentOrigin='',view=null,initial=null,pending=null,next=0;
const send=data=>{if(parentOrigin)parent.postMessage(data,parentOrigin);};
window.addEventListener('message',event=>{
  if(event.source!==parent||parent===window||!/^https?:\/\//.test(event.origin))return;
  const msg=event.data;
  if(msg?.type==='po:tracking:init'&&!parentOrigin){
    parentOrigin=event.origin;initial=msg.tracking;
    document.documentElement.dataset.theme=msg.theme==='dark'?'dark':'light';
    const allowed=['--brand-600','--ink','--muted','--border','--surface-2','--surface-3','--bg-deep'];
    for(const key of allowed)if(typeof msg.colors?.[key]==='string'&&CSS.supports('color',msg.colors[key]))document.documentElement.style.setProperty(key,msg.colors[key]);
    document.getElementById('waiting').remove();
    view=openShipmentTracking({onClosed:()=>send({type:'po:tracking:close'}),read:async()=>{
      if(initial){const data=initial;initial=null;return data;}
      const id=++next;
      return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending=null;reject(new Error('The store did not return tracking. Try again.'));},15000);pending={id,resolve,reject,timer};send({type:'po:tracking:refresh',id});});
    }});
  }else if(event.origin===parentOrigin&&msg?.type==='po:tracking:result'&&pending?.id===msg.id){
    const p=pending;pending=null;clearTimeout(p.timer);if(msg.error)p.reject(new Error(String(msg.error)));else p.resolve(msg.tracking);
  }
});
window.addEventListener('pagehide',()=>{view?.close();if(pending){clearTimeout(pending.timer);pending.reject(new Error('Tracking closed.'));pending=null;}});
if(parent!==window)parent.postMessage({type:'po:tracking:ready'},'*');
