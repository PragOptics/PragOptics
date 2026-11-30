import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source=await readFile(new URL('../src/ui/mfaLayer.js',import.meta.url),'utf8');
const {hasActiveMfa,suspendLoginForMfa}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
function element(open,aria=null,inert=false){
 const classes=new Set(open?['is-open','existing']:['existing']),attrs=new Map(aria===null?[]:[['aria-hidden',aria]]);
 return {inert,hidden:false,classList:{contains:k=>classes.has(k),remove:k=>classes.delete(k),toggle:(k,on)=>on?classes.add(k):classes.delete(k)},
 getAttribute:k=>attrs.get(k)??null,setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};
}
test('MFA suspends both login layers and restores their exact prior accessibility state',()=>{
 const modal=element(true,'false'),mask=element(true,null,true),map={loginModal:modal,loginMask:mask};
 const restore=suspendLoginForMfa({getElementById:id=>map[id]});
 for(const el of [modal,mask]){assert.equal(el.classList.contains('is-open'),false);assert.equal(el.inert,true);assert.equal(el.getAttribute('aria-hidden'),'true');assert.equal(el.classList.contains('existing'),true);}
 restore();assert.equal(modal.classList.contains('is-open'),true);assert.equal(mask.classList.contains('is-open'),true);
 assert.equal(modal.inert,false);assert.equal(mask.inert,true);assert.equal(modal.getAttribute('aria-hidden'),'false');assert.equal(mask.getAttribute('aria-hidden'),null);
 modal.classList.remove('is-open');restore();assert.equal(modal.classList.contains('is-open'),false);
});
test('closing MFA does not invent an underlying sign-in when none was open',()=>{
 const modal=element(false,'true');const restore=suspendLoginForMfa({getElementById:id=>id==='loginModal'?modal:null});
 restore();assert.equal(modal.classList.contains('is-open'),false);assert.equal(modal.getAttribute('aria-hidden'),'true');
 assert.doesNotThrow(()=>suspendLoginForMfa({getElementById:()=>null})());
});
test('only a present visible MFA host holds the sign-in opener',()=>{
 for(const [host,wanted] of [[null,false],[{hidden:true},false],[{hidden:false},true]])assert.equal(hasActiveMfa({getElementById:()=>host}),wanted);
});
