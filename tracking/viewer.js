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
    const allowed=['--brand','--brand-600','--on-brand','--ink','--muted','--border','--surface-2','--surface-3','--bg-deep','--glass','--glass-2'];
    for(const key of allowed)if(typeof msg.colors?.[key]==='string'&&CSS.supports('color',msg.colors[key]))document.documentElement.style.setProperty(key,msg.colors[key],key==='--bg-deep'?'important':'');
    const ground=msg.colors?.['--bg-deep'];
    if(typeof ground==='string'&&CSS.supports('color',ground))document.documentElement.style.setProperty('--grad',ground);
    // A merchant's single accent must also govern hover and title highlights.
    const accent=msg.colors?.['--brand-600'];
    if(typeof accent==='string'&&CSS.supports('color',accent)){
      document.documentElement.style.setProperty('--brand-purp',accent);
      for(const key of ['--brandsoft','--brandsoft-purp'])document.documentElement.style.setProperty(key,`color-mix(in srgb, ${accent} 22%, transparent)`);
    }
    if(typeof msg.fontFamily==='string'&&CSS.supports('font-family',msg.fontFamily))document.body.style.fontFamily=msg.fontFamily;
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
