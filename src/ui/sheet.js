// The bottom sheet and the sheets for editing a card, the break before it, and skipping.
import { DEF, GAPS, MINS, REASONS } from '../core/content'
import { D, cur, gap, info, isRep, tOf, title } from '../core/plan'
import { S } from '../core/state'
import { save } from '../core/store'
import { $, esc } from '../core/util'
import { advance, stopTimer } from './actions'
import { render } from './render'

export const sheet=$('sheet'),box=$('box');
export function closeSheet(){if(sheet.hidden||sheet.classList.contains('out'))return;const fin=()=>{sheet.hidden=true;sheet.classList.remove('out');if(S.pendingRender){S.pendingRender=false;S.scanNext=true;render()}};if(S.RM)return fin();sheet.classList.add('out');setTimeout(fin,200)}
export function openSheet(){sheet.classList.remove('out');sheet.hidden=false}
export const chipRow=(id,vals,on,lab)=>'<div class="chips" id="'+id+'">'+vals.map(v=>'<button data-v="'+v+'" aria-pressed="'+(v===on)+'">'+(lab?lab(v):v)+'</button>').join('')+'</div>';
export function stepper(lbl,val,presets,min,unit,onSet){
 let v=val;
 const h='<p>'+lbl+'</p><div class="step"><button data-d="-5" aria-label="5 less">−5</button><label><input type="number" inputmode="numeric" min="'+min+'" step="1" value="'+v+'" aria-label="'+lbl+' in minutes"><span>'+unit+'</span></label><button data-d="5" aria-label="5 more">+5</button></div>'+
 '<div class="chips pre">'+presets.map(p=>'<button data-v="'+p+'" aria-pressed="'+(p===v)+'">'+p+' min</button>').join('')+'</div>';
 const bind=root=>{
  const inp=root.querySelector('input'),chips=root.querySelectorAll('.pre button');
  const apply=n=>{const nv=Math.max(min,Math.round(n)||0),dir=nv>v?1:-1;v=nv;inp.value=v;if(!S.RM)inp.animate([{transform:'translateY('+(dir*-22)+'px)',opacity:0},{transform:'none',opacity:1}],{duration:420,easing:'cubic-bezier(.34,1.56,.64,1)'});chips.forEach(c=>c.setAttribute('aria-pressed',String(+c.dataset.v===v)));onSet(v);save();render()};
  root.querySelectorAll('.step>button').forEach(b=>b.onclick=()=>apply(v+ +b.dataset.d));
  chips.forEach(c=>c.onclick=()=>apply(+c.dataset.v));
  inp.onchange=()=>apply(+inp.value);
 };
 return{h,bind};
}
export function openDur(it){
 const isR=isRep(it);
 const st=stepper(isR?'each rep':'length',it.m,MINS,1,'min',v=>{it.m=v});
 box.innerHTML='<h4>Edit</h4><div class="fld" style="grid-template-columns:64px minmax(0,1fr)"><input id="eI" maxlength="4" value="'+esc(it.ic||'')+'" aria-label="Icon (emoji)" style="text-align:center;font-size:22px"><input id="eN" value="'+esc(title(it))+'" aria-label="Name"></div>'+
 '<div class="lab">size</div>'+chipRow('eW',['small','medium','big'],it.w==='minor'?'small':it.w==='mid'?'medium':'big')+
 '<div id="stp">'+st.h+'</div>'+
 '<div class="lab">sets / reps · 0 = off</div>'+chipRow('dr',[0,1,2,3,4,5,6],it.reps||0)+
 '<div class="opts"><button class="p" id="cx">Done</button><button id="eDel">Remove from today</button></div>';
 openSheet();st.bind($('stp'));
 const sv=()=>{it.t=$('eN').value.trim()||title(it);it.ic=$('eI').value.trim();save();render()};
 $('eN').onchange=sv;$('eI').onchange=sv;
 box.querySelectorAll('#eW button').forEach(b=>b.onclick=()=>{it.w={small:'minor',medium:'mid',big:'major'}[b.dataset.v];box.querySelectorAll('#eW button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));save();render()});
 box.querySelectorAll('#dr button').forEach(b=>b.onclick=()=>{it.reps=Math.max(+b.dataset.v,it.repsDone||0);box.querySelectorAll('#dr button').forEach(x=>x.setAttribute('aria-pressed',String(+x.dataset.v===it.reps)));save();render()});
 let armed=false;
 $('eDel').onclick=()=>{if(!armed){armed=true;$('eDel').textContent='Tap again to remove';$('eDel').classList.add('p');return}
  const d=D();d.items.splice(d.items.indexOf(it),1);if(tOf(it))stopTimer();save();S.pendingRender=true;closeSheet()};
 $('cx').onclick=()=>{sv();closeSheet()};
}
export function openGap(it){
 const st=stepper('before '+esc(title(it)),it.gb??gap(),GAPS,0,'min',v=>{if(v===gap())delete it.gb;else it.gb=v});
 box.innerHTML='<h4>Break</h4><div id="stp">'+st.h+'</div>'+
 '<div class="opts"><button class="p" id="cx">Done</button></div>';
 openSheet();st.bind($('stp'));
 $('cx').onclick=closeSheet;
}
export function openSkip(){
 const c=cur();if(!c)return;
 const isR=isRep(c),s=!c.extra&&!c.shrunk&&DEF[c.k]&&DEF[c.k].s;let reason='';
 box.innerHTML='<h4>'+(isR&&c.repsDone?'Stop reading here?':'Skip '+esc(info(c).t)+'?')+'</h4>'+
 '<div class="chips" id="rs">'+REASONS.map(r=>'<button data-r="'+esc(r)+'" aria-pressed="false">'+esc(r)+'</button>').join('')+'</div><div class="opts">'+
 (isR&&c.repsDone?'<button class="p" id="fin2">Finish at '+c.repsDone+'/'+c.reps+'</button>':'')+
 (s&&!(isR&&c.repsDone)?'<button class="p" id="sm">Smaller: '+esc(s[0])+'<small>'+s[1]+' min</small></button>':'')+
 '<button id="lt">Later today</button><button id="dr">Drop for today</button><button id="cx">Cancel</button></div>';
 openSheet();
 box.querySelectorAll('#rs button').forEach(b=>b.onclick=()=>{reason=b.getAttribute('aria-pressed')==='true'?'':b.dataset.r;box.querySelectorAll('#rs button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.r===reason)))});
 const fin=$('fin2');if(fin)fin.onclick=()=>{c.reps=c.repsDone;c.stoppedEarly=true;c.status='done';c.doneAt=Date.now();c.reason=reason||c.reason;stopTimer();advance();save();closeSheet();render()};
 const sm=$('sm');if(sm)sm.onclick=()=>{c.orig={t:c.t,m:c.m,reps:c.reps};c.t=s[0];c.m=s[1];if(isR){c.reps=1;c.repsDone=0}c.shrunk=true;c.reason=reason||c.reason;stopTimer();save();closeSheet();render()};
 $('lt').onclick=()=>{const d=D();d.items.splice(d.items.indexOf(c),1);d.items.push(c);c.pushed=(c.pushed||0)+1;c.reason=reason||c.reason;c.startAt=null;stopTimer();advance();save();closeSheet();render()};
 $('dr').onclick=()=>{c.status='dropped';c.droppedAt=Date.now();c.reason=reason||c.reason;stopTimer();advance();save();closeSheet();render()};
 $('cx').onclick=closeSheet;(fin||sm||$('lt')).focus();
}