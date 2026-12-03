import { is_send_press } from '../../../../script.js';
import { is_group_generating } from '../../../group-chats.js';
import { getRegexScripts, runRegexScript } from '../../regex/engine.js';
import { countTokensOpenAIAsync, getTokenizerModel } from '../../../tokenizers.js';
import { applicable, compare, compact, isSaver } from './core.js';
import { displayScope, displayCache, validRecap } from './display-cache.mjs';
const SELECTOR='[data-pm-identifier="chatHistory"]', BADGE='sola-recap-savings';
const cache=new Map();
const saved=displayCache(globalThis.localStorage,'sola-recap-display-v1',validRecap);
let session='',timer,busy=false,revision=0,pending=false,dirty=true;
let lastRow=null,lastSignature='',lastMessages=[],lastResult=null;
const generating=()=>is_send_press||is_group_generating;
const context=()=>globalThis.SillyTavern?.getContext?.();
const scope=()=>displayScope(context(),getTokenizerModel());
const row=()=>document.querySelector(SELECTOR);
const visible=el=>!!el?.isConnected&&el.getClientRects().length>0&&!document.hidden;
const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
function syncScope(){let k='';try{k=scope();}catch{}if(k!==session){session=k;revision++;cache.clear();lastResult=saved.get(k);lastSignature='';lastMessages=[];dirty=true;}return k;}
function scriptsFor(ctx){return (ctx.extensionSettings?.disabledExtensions?.includes('regex')?[]:getRegexScripts({allowedOnly:true})).filter(s=>!s.disabled&&s.promptOnly&&s.placement?.includes(2));}
function clear(el){el?.querySelector(`.${BADGE}`)?.remove();}
function render(el,result,stale){if(!el)return;const name=el.querySelector('[data-pm-name], .completion_prompt_manager_prompt_name');if(!name)return;let b=name.querySelector(`.${BADGE}`);if(!b){b=document.createElement('span');b.className=BADGE;b.setAttribute('aria-live','off');name.append(b);}
 // Match Sola Chronicle's compact savings display without custom CSS.
 b.style.setProperty('font-size','0.65em','important');
 b.style.setProperty('margin-inline-start','0.3em','important');
 b.style.setProperty('letter-spacing','-0.02em','important');
 const label=result?`−${compact(result.saved)} t${stale?' last':''}`:'…';if(b.textContent!==label)b.textContent=label;const title=result?`${stale?'Last measured estimate (refresh pending). ':''}Recap savings: approx. ${result.saved.toLocaleString('en-US')} tokens across ${result.posts} compressed assistant posts in the eligible full chat. Same prompt-only regex pipeline with/without Russian Narrative saver. Excludes header and pose savings. Not a provider bill or exact final context count; native ST already applies regex.`:'Calculating recap savings…';if(b.title!==title)b.title=title;}
function restore(){const el=row(),c=context(),k=syncScope();if(!el||!k||c?.mainApi!=='openai'||el.className.includes('prompt_manager_prompt_disabled')){clear(el);return false;}try{if(!scriptsFor(c).some(isSaver)){clear(el);return false;}}catch{if(lastResult)render(el,lastResult,true);return false;}render(el,lastResult,dirty);return true;}
function schedule(invalidate=true){if(invalidate){revision++;dirty=true;}restore();pending=true;clearTimeout(timer);timer=setTimeout(refresh,300);}
const sameMessages=(a,b)=>a.length===b.length&&a.every((x,i)=>x.text===b[i].text&&x.user===b[i].user);
async function refresh(){const k=syncScope();if(!restore()||busy||generating()||!visible(row()))return;pending=false;const c=context();let scripts;try{scripts=scriptsFor(c);}catch{return;}if(!scripts.some(isSaver))return;
 const messages=(c.chat||[]).filter(m=>!m.is_system).map(m=>({text:String(m.mes??''),user:!!m.is_user}));const sig=JSON.stringify(scripts);
 if(lastResult&&!scripts.some(s=>/\{\{/.test(`${s.findRegex} ${s.replaceString}`))&&sig===lastSignature&&sameMessages(messages,lastMessages)){dirty=false;render(row(),lastResult,false);return;}
 busy=true;const runRevision=revision;const cancelled=()=>revision!==runRevision||generating()||!visible(row())||scope()!==k;
 try{let total=0,posts=0;for(let i=0;i<messages.length;i++){if(cancelled())return;const m=messages[i],depth=messages.length-i-1;if(m.user||!/<ru\s*>/i.test(m.text))continue;const active=scripts.filter(s=>applicable(s,depth));if(!active.some(isSaver))continue;const ruleKey=JSON.stringify(active.map(s=>[s.id,s.scriptName,s.findRegex,s.replaceString,s.trimStrings,s.substituteRegex]));let entry=cache.get(i);const dynamic=active.some(s=>/\{\{/.test(`${s.findRegex} ${s.replaceString}`));if(!entry||entry.text!==m.text||entry.key!==ruleKey||dynamic){const pair=compare(m.text,active,depth,runRegexScript);let delta=0;if(pair){const before=await countTokensOpenAIAsync({role:'assistant',content:pair.before},true);if(cancelled())return;const after=await countTokensOpenAIAsync({role:'assistant',content:pair.after},true);if(cancelled())return;if(!Number.isSafeInteger(before)||before<0||!Number.isSafeInteger(after)||after<0||(before===0&&pair.before.trim())||(after===0&&pair.after.trim()))throw Error('Invalid tokenizer response');delta=before-after;}entry={text:m.text,key:ruleKey,delta,compressed:!!pair};if(!dynamic)cache.set(i,entry);}total+=entry.delta;posts+=Number(entry.compressed);if(i%12===0)await yieldUI();}
 if(cancelled())return;for(const i of cache.keys())if(i>=messages.length)cache.delete(i);lastResult={saved:Math.max(0,total),posts};lastSignature=sig;lastMessages=messages;dirty=false;saved.put(k,lastResult);render(row(),lastResult,false);
 }catch(e){console.warn('[Sola Recap Savings] Token count failed',e);if(session===k&&syncScope()===k){dirty=true;restore();}}finally{busy=false;if(pending)schedule(false);}}
function init(){const c=context();if(!c)return;const events=c.eventTypes||c.event_types||{};for(const key of ['CHAT_CHANGED','MESSAGE_RECEIVED','MESSAGE_SENT','MESSAGE_EDITED','MESSAGE_UPDATED','MESSAGE_DELETED','MESSAGE_SWIPED','OAI_PRESET_CHANGED','CHATCOMPLETION_SOURCE_CHANGED','CHATCOMPLETION_MODEL_CHANGED','SETTINGS_UPDATED','GENERATION_ENDED','GENERATION_STOPPED'])if(events[key])c.eventSource.on(events[key],()=>schedule());
 if(events.GENERATION_STARTED)c.eventSource.on(events.GENERATION_STARTED,(...args)=>{if(args[2]===true)return;revision++;pending=true;dirty=true;restore();});
 let wasVisible=false,wasGenerating=false;setInterval(()=>{const el=row(),now=visible(el),active=generating();if(el!==lastRow||now!==wasVisible||(wasGenerating&&!active)){lastRow=el;wasVisible=now;if(now)schedule(false);}else if(now&&!el.querySelector(`.${BADGE}`))restore();wasGenerating=active;},500);
 document.addEventListener('change',()=>{if(visible(row()))schedule();},true);document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(false);});schedule(false);}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
