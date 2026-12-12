// doneby app code, moved unchanged from index.html (Vite move, step 2).
// It is being split into typed modules under src/core, src/fx and src/ui.
{
const DEF={
 walk:{t:'Morning walk',m:30,w:'mid',ic:'🚶',d:'Straight out the door.',s:['10-minute walk round the block',10]},
 brk:{t:'Breakfast',m:15,w:'minor',ic:'🍳',d:'With a full glass of water.',s:['Just a glass of water and something quick',5]},
 shower:{t:'Shower',m:10,w:'minor',ic:'🚿',d:'',s:['2-minute rinse',3]},
 med:{t:'Meditation',m:15,w:'minor',ic:'🧘',d:'Focus on your breathing.',s:['5 minutes of breathing',5]},
 read:{t:'Reading',m:25,reps:3,w:'major',ic:'📖',d:'Phone away. One rep at a time.',s:['One 10-minute rep',10]}
};
const GENERAL=['brk','shower','med','walk','read'];
const STARTER=[{k:'brk',t:DEF.brk.t,m:DEF.brk.m,w:DEF.brk.w,ic:DEF.brk.ic}];
const MINS=[15,20,30,60],GAPS=[0,5,10,15];
const EXTRAS=[
 {t:'Lunch',m:30,w:'minor',ic:'🥪',d:''},
 {t:'Coffee',m:15,w:'minor',ic:'☕',d:''},
 {t:'Cooking & shopping',m:45,w:'minor',ic:'🛒',d:'Check the fridge first.'},
 {t:'Dinner',m:30,w:'minor',ic:'🍝',d:''},{t:'Run',m:30,w:'major',ic:'🏃',d:''},{t:'Gym',m:60,w:'major',ic:'🏋️',d:''},
 {t:'Free time: games',m:60,w:'major',ic:'🎮',d:'This is planned. Enjoy it without guilt.'},
 {t:'Fun reading',m:30,w:'major',ic:'📚',d:'Whatever you feel like reading.'}
];
const REASONS=['Tired','No time','Not feeling it','Something came up'];
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const hm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())};
const eur=n=>'€'+(Math.round(n*100)/100).toFixed(2);
const DATE=today(),LS='dp-'+DATE,C=2*Math.PI*96;
const TICK='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const GRIP='<svg viewBox="0 0 14 14" fill="currentColor"><circle cx="4" cy="3" r="1.3"/><circle cx="10" cy="3" r="1.3"/><circle cx="4" cy="7" r="1.3"/><circle cx="10" cy="7" r="1.3"/><circle cx="4" cy="11" r="1.3"/><circle cx="10" cy="11" r="1.3"/></svg>';
let RM=false,RETRO=false;
let day=null,db=null,dl=null,dict=null,sample=null,timer=null,actx=null,dragging=false;
const CAFES=[{n:'Home',p:0}];
const DRINKS=['Cappuccino','Flat white','Latte','Americano','Espresso','Mocha'];
const THEMES=[['Red','#d71921','#fff'],['Mono','var(--ink)','var(--bg)'],['Blue','#2f6bff','#fff'],['Violet','#7c5cff','#fff'],['Green','#19c37d','#04170d'],['Amber','#ffb020','#1b1200'],['Pink','#ff3d8b','#fff'],['Cyan','#00b8d9','#00161b']];
let set={reps:3,cafes:CAFES.slice(),cafesV:1,lastCafe:'Home',theme:'Red',scheme:'system',widgets:{coffee:true,links:false},lib:[],libV:1},setLoaded=false,pendingRender=false;
try{const s=localStorage.getItem(LS);if(s)day=JSON.parse(s)}catch(e){}
try{const s=localStorage.getItem('dp-timer');if(s){const t=JSON.parse(s);if(t.date===DATE)timer=t}}catch(e){}
try{const s=localStorage.getItem('dp-settings');if(s){const o=JSON.parse(s);if(o.cafesV)set=Object.assign(set,o);else set.reps=o.reps||3}}catch(e){}

const dt=new Date();
$('date').textContent=dt.toLocaleDateString('en-IE',{weekday:'short',day:'numeric',month:'short'});

function applyTheme(){if(!set.motion||set.motion==='full'||set.motion==='retro')set.motion='smooth';RM=set.motion==='reduced';RETRO=false;document.documentElement.classList.toggle('calm',RM);document.documentElement.classList.remove('retro');const t=THEMES.find(x=>x[0]===set.theme)||THEMES[0],r=document.documentElement.style;r.setProperty('--acc',t[1]);r.setProperty('--on',t[2]);r.colorScheme=set.scheme==='light'?'light':set.scheme==='dark'?'dark':'';
 const w=set.widgets||{};$('cofSec').hidden=w.coffee===false;window.dispatchEvent(new Event('themechange'))}
const dayTpl=()=>(Array.isArray(set.day)&&set.day.length?set.day:STARTER);
const uid=()=>'a'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const mkFrom=(t,used)=>{const k=t.k||'c',it={id:(t.k&&!used.has(t.k))?t.k:uid(),k,t:(k==='read'&&t.t==='Japanese reading')?'Reading':t.t,m:t.m,w:t.w||'major',ic:t.ic||'',d:t.d||'',status:'todo'};if(t.side)it.side=t.side;if(!DEF[k]||t.extra)it.extra=!DEF[k];if(k==='read'||t.reps!=null){it.reps=t.reps??3;it.repsDone=0}used.add(it.id);return it};
const fromTpl=tpl=>{const used=new Set();return tpl.map(t=>mkFrom(t,used))};
const mk=k=>mkFrom(Object.assign({k},DEF[k]),new Set(D().items.map(i=>i.id)));
function migrate(d){
 if(!d.v3){d.v3=1;const w=d.items.find(i=>i.k==='walk'&&i.status==='todo'&&i.m===20);if(w)w.m=30;const b=d.items.find(i=>i.k==='brk');if(b&&/Porridge/.test(b.t))b.t='Breakfast'}
 const rs=d.items.filter(i=>/^r[123]$/.test(i.k));
 if(rs.length){const at=d.items.indexOf(rs[0]),done=rs.filter(i=>i.status==='done');
  const it={id:'read',k:'read',t:DEF.read.t,m:rs[0].m,reps:3,repsDone:done.length,status:'todo'};if(done.length===3){it.status='done';it.doneAt=Math.max(...done.map(i=>i.doneAt||0))}
  d.items=d.items.filter(i=>!rs.includes(i));d.items.splice(at,0,it)}
 {const so=new Set(),si=new Set();d.items=d.items.filter(i=>{if(!i||so.has(i))return false;so.add(i);return true});d.items.forEach(i=>{if(si.has(i.id))i.id=uid();si.add(i.id)})}
 d.items.forEach(i=>{if(i.k==='read'&&i.t==='Japanese reading')i.t='Reading'});
 if(!d.v4){d.v4=1;d.items.forEach(i=>{if(DEF[i.k])i.w=DEF[i.k].w})}
 {let prev=null;d.items.forEach((i,ix)=>{if(!i.side)i.side=prev?(prev==='L'?'R':'L'):(ix%2?'R':'L');prev=i.side})}
 d.items.forEach(i=>{const df=DEF[i.k]||EXTRAS.find(x=>x.t===i.t)||{};if(!i.w)i.w=df.w||'major';if(i.ic==null)i.ic=df.ic||'';if(!i.t)i.t=df.t||'Activity'});
 // time moves forward: finished activities sit at the top, in the order they were finished
 const dn=d.items.filter(i=>i.status==='done').sort((a,b)=>(a.doneAt||0)-(b.doneAt||0));
 if(dn.length){const rest=d.items.filter(i=>i.status!=='done');const nx=dn.concat(rest);if(nx.some((x,i)=>x!==d.items[i]))d.items=nx}
}
const D=()=>{if(!day)day={date:DATE,brief:{}};if(!day.items||!day.items.length)day.items=fromTpl(dayTpl());migrate(day);if(!day.coffee)day.coffee=[];return day};
const lastDone=()=>{const dn=D().items.filter(i=>i.status==='done');return dn[dn.length-1]};
const gap=()=>(D().gap??5);
const isRep=x=>!!x&&(x.k==='read'||(x.reps||0)>0||x.repsDone>0);
const left=it=>isRep(it)?(it.reps-(it.repsDone||0)):1;
const dur=it=>{const n=left(it);return n<=0?0:n*it.m+(n-1)*gap()};
const title=it=>it.t||(DEF[it.k]&&DEF[it.k].t)||'Activity';
const info=it=>{
 const b=D().brief||{};
 if(it.extra||!DEF[it.k])return{t:title(it),d:it.d||''};
 if(it.shrunk)return{t:it.t,d:'Smaller version of: '+DEF[it.k].t};
 let d=(set.desc&&set.desc[it.k])||DEF[it.k].d;
 return{t:title(it),d};
};
const todo=()=>D().items.filter(i=>i.status==='todo');
const cur=()=>D().startedAt?todo()[0]:null;

let chain=Promise.resolve();
let lastSaved='';
function save(){scanNext=true;
 const snap=JSON.parse(JSON.stringify(D()));lastSaved=JSON.stringify(snap);
 try{localStorage.setItem(LS,JSON.stringify(snap))}catch(e){}
 if(!db){$('saveState').textContent='local';return}
 $('saveState').textContent='saving';
 chain=chain.then(()=>db.doc('days/'+DATE).set(snap)).then(()=>{$('saveState').textContent='saved '+hm(Date.now())}).catch(()=>{$('saveState').textContent='local only'});
}
function saveSet(){
 try{localStorage.setItem('dp-settings',JSON.stringify(set))}catch(e){}
 if(db&&setLoaded)db.doc('settings/main').set(JSON.parse(JSON.stringify(set))).catch(()=>{});
}
const tid=c=>c?c.id+'#'+(isRep(c)?(c.repsDone||0):0):'';
const tOf=it=>timer&&timer.id.split('#')[0]===it.id;
const elapsed=()=>timer?timer.acc+(timer.run?Date.now()-timer.run:0):0;
function project(){
 const now=Date.now(),g=gap()*60000,c=cur(),out={};let t=now;
 todo().forEach((it,i)=>{
  let start=i===0?now:t+(it.gb??gap())*60000,end=start+dur(it)*60000;
  if(c&&it.id===c.id&&timer&&timer.id===tid(c)){const el=elapsed();start=now-el;end=now+Math.max(0,dur(it)*60000-el)}
  out[it.id]=start;t=end;
 });
 return{map:out,end:t};
}

let lastFin='',scanNext=false;
const GLY='0123456789#%&@$*+=?';
function scan(el,to,delay,mag){
 const from=el.textContent;if(RM||from===to||!from){el.textContent=to;return}
 if(el._scan)cancelAnimationFrame(el._scan);
 el.classList.add('scan');el.classList.remove('glow');const n=to.length,chars=[];el.textContent='';
 for(let i=0;i<n;i++){const c=document.createElement('span');c.textContent=to[i];el.appendChild(c);chars.push(c)}
 const fixed=ch=>/[\s:.,·\/€]/.test(ch);
 const m=mag??20,t0=performance.now()+(delay??250),SCR=Math.min(520,140+m*5),LOCK=Math.min(1600,Math.max(320,240+m*14)),lockAt=i=>SCR+(i+1)*LOCK/n;
 let last=0;
 const step=t=>{const e=t-t0;
  if(e>=SCR+LOCK+40){el._scan=0;chars.forEach((c,i)=>{c.className='';c.textContent=to[i]});el.textContent=to;void el.offsetWidth;el.classList.add('glow');return}
  const re=t-last>(RETRO?110:55);if(re)last=t;
  chars.forEach((c,i)=>{const ch=to[i];
   if(e<0){c.textContent=from[i]??ch;return}
   if(fixed(ch)){c.textContent=ch;return}
   if(e>=lockAt(i)){if(c.className!=='lk'){c.className='lk';c.textContent=ch}}
   else if(re){c.className='sc';c.textContent=GLY[(Math.random()*GLY.length)|0]}});
  el._scan=requestAnimationFrame(step)};
 el._scan=requestAnimationFrame(step);
}
/* split-flap: only the characters that change flip over, one after another */
// split-flap entrance: each digit clacks through a couple of random digits, then lands; left to right, no fade
function flapIn(el){flapIn.stop(el);if(RM)return;el.flaps=[];const sp=[...el.children];
 sp.forEach((s,i)=>{const isD=/\d/.test(s.textContent),n=isD?3:1;let t=60+i*55;
  for(let j=0;j<n;j++){const last=j===n-1,at=t;
   el.flaps.push(setTimeout(()=>{const fin=(el.dataset.v||'')[i]??s.textContent;s.textContent=last?fin:String(Math.floor(Math.random()*10));
    s.animate([{transform:'perspective(220px) rotateX(-90deg)'},{transform:'none'}],{duration:last?280:80,easing:last?'cubic-bezier(.34,1.56,.64,1)':'linear'})},at));
   if(j===0)el.flaps.push(s.animate([{transform:'perspective(220px) rotateX(-90deg)'},{transform:'perspective(220px) rotateX(-90deg)'}],{duration:at}));
   t+=last?0:85}})}
flapIn.stop=el=>{(el.flaps||[]).forEach(f=>typeof f==='number'?clearTimeout(f):f.cancel());el.flaps=[];const v=el.dataset.v;if(v&&el.children.length===v.length)[...el.children].forEach((s,i)=>s.textContent=v[i])};
function flipTo(el,to,quiet){
 const from=el.textContent;
 if(RM||!from||from.length!==to.length){el.innerHTML=to.split('').map((c,i)=>'<span style="--i:'+i+'">'+esc(c)+'</span>').join('');return}
 if([...el.children].length!==from.length||[...el.children].some(c=>c.tagName!=='SPAN'))el.innerHTML=from.split('').map((c,i)=>'<span style="--i:'+i+'">'+esc(c)+'</span>').join('');
 const sp=[...el.children];let k=0;
 to.split('').forEach((c,i)=>{const s=sp[i];if(s.textContent===c)return;s.style.display='inline-block';const d=k++*70;
  const a=s.animate([{transform:'perspective(240px) rotateX(0)'},{transform:'perspective(240px) rotateX(88deg)',opacity:.6}],{duration:150,delay:d,fill:'forwards'});
  a.onfinish=()=>{s.textContent=c;a.cancel();s.animate([{transform:'perspective(240px) rotateX(-88deg)',opacity:.6,color:quiet?'inherit':'var(--acc)'},{transform:'none',opacity:1}],{duration:200})}});
}
function countUp(el,to){
 const from=parseFloat(el.dataset.v||'0');el.dataset.v=to;
 if(RM||from===to){el.textContent=eur(to);return}
 const t0=performance.now(),D0=RETRO?1500:1100;let lastS=0;
 const step=t=>{const p=Math.min(1,(t-t0)/D0),e=1-Math.pow(1-p,3);if(RETRO&&p<1&&t-lastS<90){requestAnimationFrame(step);return}lastS=t;el.textContent=eur(from+(to-from)*e);
  if(p<1)requestAnimationFrame(step);else{el.classList.remove('glow');void el.offsetWidth;el.classList.add('glow')}};
 requestAnimationFrame(step);
}
const hmin=m=>{const h=Math.floor(m/60),r=m%60;return(h?h+'h ':'')+pad(r)+'m'};
function renderHead(){
 const d=D(),p=project(),c=cur(),td=todo();
 const brief=d.brief&&d.brief.note;$('brief').hidden=!brief;$('brief').textContent=brief||'';
 const all=d.items.filter(i=>i.status!=='dropped');
 const doneM=all.reduce((a,i)=>a+(i.status==='done'?(isRep(i)?i.reps:1)*i.m:(isRep(i)?(i.repsDone||0)*i.m:0)),0),leftM=td.reduce((a,i)=>a+left(i)*i.m,0);
 $('barI').style.width=(doneM+leftM?Math.round(doneM/(doneM+leftM)*100):0)+'%';
 const nd=d.items.filter(i=>i.status==='done').length;
 $('barA').textContent=nd+'/'+(nd+td.length)+' done';$('barB').textContent=td.length?hmin(leftM)+' left':'';
 document.querySelector('.capS small').textContent=d.startedAt?'started '+hm(d.startedAt):'tap when you’re ready';document.querySelector('.capS').classList.toggle('on',!!d.startedAt);$('planN').textContent=td.length?td.length+' · '+hmin(td.reduce((a,i)=>a+dur(i),0)):'';
 let fin,chip='';
 if(!d.startedAt){$('finLbl').textContent='done by';fin=td.length?hm(p.end):'--:--';$('finSub').textContent='if you start now'}
 else if(!c){const last=Math.max(d.startedAt,...d.items.filter(i=>i.doneAt).map(i=>i.doneAt));$('finLbl').textContent='finished';fin=hm(last);$('finSub').textContent='started '+hm(d.startedAt)+' · plan '+hm(d.plannedEnd)}
 else{$('finLbl').textContent='done by';fin=hm(p.end);const diff=Math.round((p.end-d.plannedEnd)/60000);
  if(diff>=3)chip='+'+diff+' min';$('chip').classList.toggle('bad',diff>0);
  $('finSub').textContent='started '+hm(d.startedAt)+' · plan '+hm(d.plannedEnd)}
 $('chip').hidden=!chip;if(chip&&$('chip').textContent!==chip)$('chip').textContent=chip;
 {const ce=document.querySelector('.capE small');if(ce)ce.textContent=fin;}
 renderCaps(d.startedAt&&!c?Math.max(d.startedAt,...d.items.filter(i=>i.doneAt).map(i=>i.doneAt)):p.end);
 if($('miniT').dataset.v!==fin){const mt=$('miniT');mt.dataset.v=fin;flapIn.stop(mt);if(mt.textContent&&$('brand').closest('.top').classList.contains('stuck'))flipTo(mt,fin);else mt.innerHTML=fin.split('').map((ch,i)=>'<span style="--i:'+i+'">'+esc(ch)+'</span>').join('')}
 const f=$('fin');if(fin!==lastFin){const mm=x=>{const q=/^(\d\d):(\d\d)$/.exec(x);return q?+q[1]*60+ +q[2]:null},a=mm(lastFin),b=mm(fin),mag=a!=null&&b!=null?Math.min(Math.abs(b-a),1440-Math.abs(b-a)):20;
  if(lastFin&&scanNext)scan(f,fin,250,mag);else f.textContent=fin;lastFin=fin}
}

function renderNow(){
 const d=D(),el=$('now'),c=cur(),key=d.startedAt?(c?c.id+'|'+(c.repsDone||0)+'|'+c.m+'|'+(c.shrunk?1:0)+'|'+(timer&&timer.id===tid(c)?(timer.run?'r':'p'):'-'):'end'):'pre'+todo().length;
 if(el.dataset.key===key&&key!=='pre0')return;el.dataset.key=key;
 if(!d.startedAt){
  el.innerHTML=todo().length?'<p class="hint pre">tap <b>wake up</b> in your plan to start the day</p>':'';
  if($('go'))$('go').onclick=start;return;
 }
 if(!c){el.innerHTML='<div class="card end"><h2>Done for today</h2></div>';return}
 const i=info(c),own=timer&&timer.id===tid(c),running=own&&timer.run,isR=isRep(c);
 const rem=c.m*60000-(own?elapsed():0);
 const repBar=isR?'<div class="reps">'+Array.from({length:c.reps},(_,k)=>'<button data-k="'+k+'" class="'+(k<(c.repsDone||0)?'on':k===(c.repsDone||0)?'now':'')+'">'+(k<(c.repsDone||0)?'✓ ':'')+'Rep '+(k+1)+'</button>').join('')+'</div>':'';
 el.innerHTML='<div class="card nowc'+(running?' running':'')+'"><span class="crn"></span><div class="nl"><div class="kind">&gt; NOW'+(isR?' · '+((c.repsDone||0)+1)+'/'+c.reps:'')+(c.extra?' <span class="pill">bonus</span>':'')+(c.shrunk?' <span class="pill">small</span>':'')+'</div>'+
 '<h2>'+(c.ic?'<span class="ic">'+esc(c.ic)+'</span> ':'')+esc(i.t)+'</h2><p class="det">'+esc(i.d)+'</p>'+repBar+kit(c)+'</div><div class="nr">'+
 '<div class="ringbox" id="rb"><svg viewBox="0 0 220 220" id="ticks">'+TICKS+'<path class="hv" id="hv" d="M104 -2 L116 -2 L110 9 Z"/></svg><div class="tip" id="tip"></div>'+
 '<div class="c"><div><div class="clock" id="clock">'+fmt(rem)+'</div><div class="adj"><button id="minus" aria-label="5 minutes less">−5</button>'+c.m+' min<button id="plus" aria-label="5 minutes more">+5</button></div></div></div></div>'+
 '</div><div class="acts"><button class="w" id="tbtn">'+(running?'❚❚ Pause':own?'▶ Resume':'▶ Start timer')+'</button><button class="p" id="done">'+(isR&&(c.repsDone||0)+1<c.reps?'Rep done':'Done')+'</button><button id="skip">'+(isR&&c.repsDone?'Stop here':'Skip')+'</button></div></div>';
 $('done').onclick=()=>isR?repDone(c):markDone(c);
 bindRing(c);setTicks(rem);
 el.querySelectorAll('.reps button').forEach(b=>b.onclick=()=>setRep(c,+b.dataset.k));$('skip').onclick=openSkip;$('tbtn').onclick=toggleTimer;
 $('minus').onclick=()=>{c.m=Math.max(5,c.m-5);save();render()};
 $('plus').onclick=()=>{c.m+=5;save();render()};
}
function bindRing(c){
 const rb=$('rb'),hv=$('hv'),tip=$('tip'),sv=$('ticks');if(!rb)return;
 const at=e=>{const r=rb.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;let a=Math.atan2(x,-y);if(a<0)a+=2*Math.PI;return{r,min:Math.max(1,Math.round(a/(2*Math.PI)*60))||60}};
 const mv=e=>{const {r,min}=at(e),aa=min/60*2*Math.PI;
  hv.setAttribute('transform','rotate('+(min*6)+' 110 110)');
  sv.querySelectorAll('.tk').forEach((t,i)=>t.classList.toggle('pv',i<min));
  tip.innerHTML='<b>'+min+' min</b>set length';
  tip.style.left=(r.width/2+Math.sin(aa)*r.width*.66)+'px';tip.style.top=(r.height/2-Math.cos(aa)*r.height*.66)+'px';
  rb.classList.add('scrub')};
 rb.onpointermove=mv;rb.onpointerleave=()=>{rb.classList.remove('scrub');sv.querySelectorAll('.tk.pv').forEach(t=>t.classList.remove('pv'))};
 rb.onclick=e=>{if(e.target.closest('button'))return;const {min}=at(e);c.m=min;
  if(timer&&timer.id===tid(c))timer.rang=false;
  rb.classList.remove('scrub');ding(1);save();render()};
}
const KIT={read:[['ッツ Reader','https://reader.ttsu.app'],['Lo-fi','https://www.youtube.com/watch?v=jfKfPfyJRdk']]};
const kit=c=>KIT[c.k]&&!c.shrunk&&(set.widgets||{}).links!==false?'<div class="kit">'+KIT[c.k].map(([n,u])=>'<a href="'+u+'" target="_blank" rel="noopener">'+n+' ↗</a>').join('')+'</div>':'';
const TICKS='<circle class="o1" cx="110" cy="110" r="106"/><circle class="o2" cx="110" cy="110" r="84"/>'+
 Array.from({length:60},(_,i)=>'<rect class="tk'+(i%5?'':' q')+'" x="'+(i%5?108.5:108)+'" y="'+(i%5?13:11)+'" width="'+(i%5?3:4)+'" height="'+(i%5?3:7)+'" transform="rotate('+(i*6+3)+' 110 110)"/>').join('')+
 [0,90,180,270].map(a=>'<line class="cx" x1="110" y1="0" x2="110" y2="8" transform="rotate('+a+' 110 110)"/>').join('')+
 [45,135,225,315].map(a=>'<path class="br" d="M102 3 L110 0 L118 3" transform="rotate('+a+' 110 110)"/>').join('')+
 [['00',110,30],['15',190,113],['30',110,196],['45',30,113]].map(([t,x,y])=>'<text class="ql" x="'+x+'" y="'+y+'">'+t+'</text>').join('')+
 '<circle class="arc" id="arc" cx="110" cy="110" r="98" pathLength="60" stroke-dasharray="0 60" transform="rotate(-90 110 110)"/>';
function setTicks(rem){const sv=$('ticks');if(!sv)return;const lit=Math.max(0,Math.min(60,Math.ceil(rem/60000)));const a=$('arc');if(a)a.setAttribute('stroke-dasharray',Math.max(0,Math.min(60,rem/60000))+' 60');sv.querySelectorAll('.tk').forEach((t,i)=>{t.classList.toggle('on',i<lit);t.classList.toggle('edge',i===lit-1)})}
const ringOff=(rem,m)=>C*(1-Math.min(1,Math.max(0,rem/3600000)));
const fmt=ms=>{const neg=ms<0,s=Math.ceil(Math.abs(ms)/1000);return(neg?'+':'')+pad(Math.floor(s/60))+':'+pad(s%60)};

function rowHTML(it,p,c,ix){
 const done=it.status==='done',isC=c&&c.id===it.id,isR=isRep(it),minor=it.w==='minor',side=it.side||(ix%2?'R':'L'),ld=lastDone(),locked=done&&ld&&ld.id!==it.id;
 const time=done?(it.early?'earlier':hm(it.doneAt)):isC?'now':hm(p.map[it.id]);
 const len=isR?(it.reps||0)+'×'+it.m+'m':it.m+'m';
 let subs='';
 if(isR){const rd=done?(it.repsDone||it.reps||0):(it.repsDone||0),t0=p.map[it.id],n=it.reps||0,cols=Math.min(3,Math.max(1,n));
  const remOk=done?!locked:n>Math.max(1,rd);const ctl='<span class="setc"><button class="sadd" aria-label="Add a rep"'+(done&&locked?' disabled':'')+'>+</button><button class="srem" aria-label="'+(done?'Take off the last rep (unticks it)':'Remove a rep')+'"'+(remOk?'':' disabled')+'>−</button></span>';
  // 10+ reps: just a progress bar (no cube split); tapping it ticks the next rep, the − button takes one off
  if(n>9){subs='<div class="subs sets sq"><div class="sqw"><button class="set bar'+(isC?' now':'')+'" style="--f:'+(n?rd/n*100:0)+'%" data-k="'+rd+'" aria-label="'+(done?'All '+n+' reps done':'Tick rep '+(rd+1)+' of '+n)+'"'+(done?' disabled':'')+'><b>'+rd+'/'+n+'</b><span>reps</span></button></div>'+ctl+'</div>'}
  else subs='<div class="subs sets"><div class="sgrid">'+Array.from({length:Math.ceil(n/3)},(_,rw)=>'<div class="srow">'+Array.from({length:Math.min(3,n-rw*3)},(_,j)=>{const k=rw*3+j;const st=k<rd?'ok':isC&&k===rd?'now':'';
   const tt=k<rd?'✓':isC&&k===rd?'now':t0?hm(t0+(k-rd)*(it.m+gap())*60000):'';
   return '<button class="set '+st+'" data-k="'+k+'" aria-label="'+(k<rd?'Undo':'Tick')+' rep '+(k+1)+'"'+(done||k<rd-1?' disabled':'')+'><b>'+(k+1)+'</b><span>'+tt+'</span></button>'}).join('')+'</div>').join('')+'</div>'+ctl+'</div>'}
 const ic=it.ic?'<span class="ic" aria-hidden="true">'+esc(it.ic)+'</span>':'';
 return '<div class="row '+side+(it.w==='major'?' big':'')+(done?' done':'')+(isC?' cur':'')+(minor?' minor':'')+(locked?' locked':'')+'" data-id="'+esc(it.id)+'">'+(done?'<div class="brk sp"></div>':'<button class="brk'+(it.gb!=null?' ed':'')+'" aria-label="Change the break before this"><b>'+(it.gb??gap())+' min</b></button>')+
 '<span class="node"></span><div class="it"><span class="lnk"></span><span class="crn"></span><span class="fade"></span><span class="rail"></span>'+'<button class="h" aria-label="Reorder '+esc(title(it))+(done?' (drag down to untick)':' (drag, or use arrow keys)')+'">'+GRIP+'</button>'+
 '<div class="nm"><span class="tt">'+ic+esc(info(it).t)+'</span>'+(done||minor?'':'<i class="dd" style="width:'+Math.min(36,Math.round((isR?(it.reps||0)*it.m:it.m)/5))*7+'px"></i>')+''+'</div>'+
 (done?'<div class="tm"><b>'+time+'</b>'+len+'</div>':'<button class="tm" aria-label="Edit '+esc(title(it))+'"><b>'+time+'</b><span class="ln">'+len+'</span></button>')+
 '<button class="tick" aria-label="'+(done?(locked?'Finished (only the latest can be undone)':'Undo '):'Mark done: ')+esc(title(it))+'"'+(locked?' aria-disabled="true"':'')+'>'+TICK+'</button></div>'+subs+'</div>';
}
function flip(fn){
 const rows=[...document.querySelectorAll('.row')],before=new Map(rows.map(r=>[r.dataset.id,r.getBoundingClientRect().top]));
 fn();
 if(RM)return;
 document.querySelectorAll('.row').forEach(r=>{const b=before.get(r.dataset.id),a=r.getBoundingClientRect().top;
  if(b===undefined){r.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:420,easing:'cubic-bezier(.32,1.25,.6,1)'});return}
  const dy=b-a;if(Math.abs(dy)>1)r.animate([{transform:'translateY('+dy+'px)'},{transform:'none'}],{duration:520,easing:'cubic-bezier(.32,1.25,.6,1)'})});
}
let lastLH='',justDone=new Set(),openReps=new Set(),rowCache=new Map();
// fill to the current card, creeping through it as its minutes pass
function progBar(){const pg=$('prog');if(!pg||dragging)return;const sec=pg.parentElement,sr=sec.getBoundingClientRect(),a=sec.querySelector('.capS i').getBoundingClientRect(),b=sec.querySelector('.capE i').getBoundingClientRect();
 const top=a.top+a.height/2-sr.top,h=Math.max(0,b.top+b.height/2-sr.top-top),d=D(),c=cur();let y=0;
 if(d.startedAt){if(!c)y=h;else{const r=document.querySelector('.row[data-id="'+c.id+'"]');if(r){const rr=r.getBoundingClientRect(),run=timer&&timer.id===tid(c)?elapsed():(c.startAt?Date.now()-c.startAt:0);
  const f=isRep(c)?Math.min(1,((c.repsDone||0)+Math.min(1,run/(c.m*60000||1)))/(c.reps||1)):Math.min(1,run/((dur(c)||1)*60000));y=Math.max(0,Math.min(h,rr.top-sr.top-top+f*rr.height))}}}
 const st=pg.style;st.setProperty('--pt',top+'px');st.setProperty('--ph',h+'px');st.setProperty('--px',(a.left+a.width/2-sr.left)+'px');st.setProperty('--pf',y+'px');pg.classList.toggle('on',!!d.startedAt&&!!c)}
function renderList(){
 if(dragging)return;
 const list=$('list'),d=D(),p=project(),c=cur(),vis=d.items.filter(i=>i.status!=='dropped');
 if(!vis.length){list.innerHTML='<p class="empty">Nothing on the plan.</p>';rowCache.clear();return}
 const em=list.querySelector('.empty');if(em)em.remove();
 const existing=new Map([...list.querySelectorAll(':scope>.row')].map(r=>[r.dataset.id,r]));
 const tops=new Map([...existing].map(([id,r])=>[id,r.getBoundingClientRect().top]));
 const nodes=[],swapped=[];
 vis.forEach((it,i)=>{const h=rowHTML(it,p,c,i),old=existing.get(it.id);existing.delete(it.id);
  if(old&&rowCache.get(it.id)===h&&!justDone.has(it.id)){nodes.push(old);return}
  const t=document.createElement('div');t.innerHTML=h;const nr=t.firstElementChild;rowCache.set(it.id,h);nodes.push(nr);
  swapped.push({id:it.id,nr,old,txt:old?[old.querySelector('.tm b')?.textContent,old.querySelector('.tm .ln')?.textContent,old.querySelector('.brk b')?.textContent]:null,sets:old?[...old.querySelectorAll('.set')].map(b=>b.getBoundingClientRect()):[]});
  if(old)old.replaceWith(nr)});
 existing.forEach((r,id)=>{r.remove();rowCache.delete(id)});
 nodes.forEach((n,i)=>{const at=list.children[i];if(at!==n)list.insertBefore(n,at||null)});
 if(!RM){
  nodes.forEach(n=>{const b=tops.get(n.dataset.id);if(b===undefined){n.animate([{opacity:0,transform:'translateX('+(n.classList.contains('L')?'-':'')+'16px)'},{opacity:1,transform:'none'}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1)'});return}
   const dy=b-n.getBoundingClientRect().top;if(Math.abs(dy)>1)n.animate([{transform:'translateY('+dy+'px)'},{transform:'none'}],{duration:480,easing:'cubic-bezier(.32,1.2,.6,1)'})});
  swapped.forEach(({nr,sets})=>{const now=[...nr.querySelectorAll('.set')];now.forEach((b,k)=>{const o=sets[k],q=b.getBoundingClientRect();
   if(o){if(Math.abs(o.left-q.left)>1||Math.abs(o.width-q.width)>1||Math.abs(o.top-q.top)>1){b.style.transformOrigin='0 0';b.animate([{transform:'translate('+(o.left-q.left)+'px,'+(o.top-q.top)+'px) scaleX('+(o.width/q.width)+')'},{transform:'none'}],{duration:420,easing:'cubic-bezier(.32,1.2,.6,1)'})}}
   else{const src=sets[sets.length-1];b.style.transformOrigin='0 50%';b.animate([{transform:src?'translate('+(src.left+src.width-q.left)+'px,'+(src.top-q.top)+'px) scaleX(0.02)':'scaleX(0.02)',opacity:.3},{transform:'none',opacity:1}],{duration:460,easing:'cubic-bezier(.32,1.2,.6,1)'})}})});
 }
 justDone.forEach(id=>{const r=list.querySelector('.row[data-id="'+CSS.escape(id)+'"]');if(r&&!RM){r.classList.add('just');setTimeout(()=>r.classList.remove('just'),900)}});justDone.clear();
 bindRows();
 if(scanNext&&!RM)swapped.forEach(({nr,txt})=>{if(!txt)return;{const e=nr.querySelector('.tm b');if(e&&txt[0]&&e.textContent!==txt[0]&&/^\d\d:\d\d$/.test(txt[0])&&/^\d\d:\d\d$/.test(e.textContent)){const t=e.textContent;e.textContent=txt[0];flipTo(e,t,true)}}});
}
function autoTimer(){const d=D(),c=cur();if(!d.startedAt||!c||(timer&&timer.id===tid(c)))return;timer={date:DATE,id:tid(c),acc:0,run:Date.now(),rang:false};try{localStorage.setItem('dp-timer',JSON.stringify(timer))}catch(e){}}
function render(){if(!sheet.hidden){pendingRender=true;return}renderHead();renderNow();renderList();renderCoffee(false);scanNext=false;requestAnimationFrame(progBar);renderPlist();
 const w=$('wrapNote');if(document.activeElement!==w&&!listening)w.value=(D().wrap&&D().wrap.raw)||(D().wrap&&D().wrap.note)||'';
 const t=D().wrap&&D().wrap.tidy;$('tidy').hidden=!t;if(document.activeElement!==$('tidy'))$('tidy').value=t||''}

function bindRows(){
 document.querySelectorAll('.row').forEach(r=>{
  const it=D().items.find(i=>i.id===r.dataset.id);if(!it)return;
  r.querySelector('.tick').onclick=()=>{if(it.status!=='done')return markDone(it);const ld=lastDone();if(ld&&ld.id!==it.id){nope(r);return}undo(it)};
  const tm=r.querySelector('button.tm');if(tm)tm.onclick=()=>openDur(it);
  r.querySelectorAll('.set:not(.bar),.seg').forEach(b=>b.onclick=()=>setRep(it,+b.dataset.k));
  const bar=r.querySelector('.set.bar');if(bar)bar.onclick=()=>{if(it.status!=='done')setRep(it,+bar.dataset.k)};
  const reopen=()=>{const ld=lastDone();if(ld&&ld.id!==it.id){nope(r);return false}it.status='todo';delete it.doneAt;delete it.early;it.startAt=null;return true};
  const sa=r.querySelector('.sadd');if(sa)sa.onclick=()=>{if(it.status==='done'&&!reopen())return;it.reps=(it.reps||0)+1;save();render()};
  const sr=r.querySelector('.srem');if(sr)sr.onclick=()=>{if(it.status==='done'){if(!reopen())return;it.repsDone=Math.max(0,(it.repsDone||it.reps||1)-1);it.repLog=(it.repLog||[]).slice(0,it.repsDone);if(tOf(it))stopTimer();save();render();return}it.reps=Math.max(1,it.repsDone||0,(it.reps||0)-1);save();render()};
  const gb=r.querySelector('button.brk');if(gb)gb.onclick=()=>openGap(it);
  r.querySelectorAll('.rt').forEach(b=>b.onclick=()=>setRep(it,+b.dataset.k));
  const tg=r.querySelector('.rtog');if(tg)tg.onclick=()=>{if(openReps.has(it.id))openReps.delete(it.id);else openReps.add(it.id);renderList()};
  r.querySelectorAll('.rx').forEach(b=>b.onclick=()=>{const sub=b.closest('.rep');const go=()=>{it.reps=Math.max(it.repsDone||0,(it.reps||0)-1);if(it.reps&&(it.repsDone||0)>=it.reps)finishRead(it);save();render()};
   if(RM)go();else sub.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateX(30px) scale(.95)'}],{duration:220,easing:'ease-in'}).onfinish=go});
  const h=r.querySelector('.h');if(!h)return;
  h.onkeydown=e=>{if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;e.preventDefault();
   const ids=todo().map(i=>i.id),ix=ids.indexOf(it.id),j=ix+(e.key==='ArrowUp'?-1:1);if(j<0||j>=ids.length)return;
   [ids[ix],ids[j]]=[ids[j],ids[ix]];commit(ids);const nh=document.querySelector('.row[data-id="'+CSS.escape(it.id)+'"] .h');nh&&nh.focus()};
  h.onpointerdown=e=>startDrag(e,r);
  const card=r.querySelector('.it');
  card.oncontextmenu=e=>{if(e.pointerType!=='mouse')e.preventDefault()};
  card.onpointerdown=e=>{if(e.target.closest('button')||(e.pointerType==='mouse'&&e.button!==0))return;
   const y0=e.clientY,x0=e.clientX;let tmr=0,last=e;
   const off=()=>{clearTimeout(tmr);document.removeEventListener('pointermove',mm);document.removeEventListener('pointerup',off);document.removeEventListener('pointercancel',off);card.classList.remove('press')};
   const mm=ev=>{last=ev;const d=Math.hypot(ev.clientY-y0,ev.clientX-x0);
    if(e.pointerType==='mouse'){if(d>4){off();startDrag(ev,r)}}else if(d>8)off()};
   document.addEventListener('pointermove',mm);document.addEventListener('pointerup',off);document.addEventListener('pointercancel',off);
   if(e.pointerType!=='mouse'){card.classList.add('press');tmr=setTimeout(()=>{off();try{navigator.vibrate&&navigator.vibrate(15)}catch(_){}startDrag({clientY:last.clientY,preventDefault(){}},r)},320)}};
 });
}
function startDrag(e,r){
 e.preventDefault();
 const list=$('list'),rb=r.getBoundingClientRect(),grab=e.clientY-rb.top,x0=e.clientX,wasDone=r.classList.contains('done'),wide=matchMedia('(min-width:720px)').matches;
 dragging=true;list.classList.add('dragging');document.body.classList.add('dragging-now');try{getSelection().removeAllRanges()}catch(_){}
 const block=ev=>ev.preventDefault();document.addEventListener('touchmove',block,{passive:false});
 const ghost=document.createElement('div');ghost.className='slot';ghost.style.height=r.offsetHeight+'px';
 const itH=r.querySelector('.it').offsetHeight;ghost.style.setProperty('--cy',(r.offsetHeight-itH/2)+'px');
 const home=r.nextElementSibling;list.insertBefore(ghost,r);
 const teth=document.createElement('div');teth.className='tether';list.appendChild(teth);
 const cz=document.createElement('div');cz.className='cancelz';cz.innerHTML='<span>✕ drop here to cancel · esc</span>';document.body.appendChild(cz);
 let cancelled=false;
 const tether=()=>{const lr=list.getBoundingClientRect(),cr=r.querySelector('.it').getBoundingClientRect();
  const gx=wide?lr.width/2:15,gy=ghost.offsetTop+(ghost.offsetHeight-itH/2);
  const cx=(cr.left+cr.width/2-lr.left<gx?cr.right:cr.left)-lr.left,cy=cr.top+cr.height/2-lr.top;
  const L=Math.hypot(cx-gx,cy-gy),a=Math.atan2(cy-gy,cx-gx);teth.style.cssText='left:'+gx+'px;top:'+gy+'px;width:'+L+'px;transform:rotate('+a+'rad)'};
 const escK=ev=>{if(ev.key==='Escape'){cancelled=true;up()}};document.addEventListener('keydown',escK);
 const kids=r.querySelector(':scope>.subs');if(kids){if(RM)kids.style.display='none';else{const h=kids.offsetHeight;kids.style.overflow='hidden';kids.animate([{height:h+'px',opacity:1},{height:'0px',opacity:0,marginTop:'0px'}],{duration:200,easing:'cubic-bezier(.4,0,.2,1)'}).onfinish=()=>{kids.style.display='none'}}}
 const unkid=()=>{if(!kids)return;kids.getAnimations().forEach(a=>a.cancel());kids.removeAttribute('style');if(!RM){const h=kids.offsetHeight;kids.animate([{height:'0px',opacity:0,overflow:'hidden'},{height:h+'px',opacity:1,overflow:'hidden'}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'})}};
 const top0=r.offsetTop;r.classList.add('drag');Object.assign(r.style,{position:'absolute',left:0,right:0,top:top0+'px'});
 let lastY=e.clientY,moved=false,dx=0;
 let tl=requestAnimationFrame(function loop(){try{tether()}catch(_){}tl=requestAnimationFrame(loop)});
 const mv=ev=>{
  cz.classList.toggle('hot',ev.clientY>innerHeight-70);
  const vel=ev.clientY-lastY;lastY=ev.clientY;dx=wide?ev.clientX-x0:0;
  r.style.transform='translateX('+dx+'px) rotate('+Math.max(-.8,Math.min(.8,vel*.12))+'deg)';
  const y=ev.clientY-list.getBoundingClientRect().top;r.style.top=(y-grab)+'px';
  if(wide){const cr=r.querySelector('.it').getBoundingClientRect(),lr=list.getBoundingClientRect(),toL=cr.left+cr.width/2<lr.left+lr.width/2;list.classList.toggle('aimL',toL);list.classList.toggle('aimR',!toL);
   // the spine gives off a field: the card's dots always grow from the side facing it, denser the closer the card is
   const sx=lr.left+lr.width/2,dist=toL?Math.max(0,sx-cr.right):Math.max(0,cr.left-sx),k=Math.max(0,Math.min(1,1-dist/320)),fd=r.querySelector('.it>.fade');
   if(fd){const m='linear-gradient('+(toL?90:270)+'deg,transparent '+Math.round(62-34*k)+'%,#000 '+Math.round(96-6*k)+'%)';fd.style.maskImage=fd.style.webkitMaskImage=m;fd.style.opacity=(.45+.55*k).toFixed(2)}}
  const rows=[...list.querySelectorAll('.row')].filter(x=>x!==r),open=rows.filter(x=>!x.classList.contains('done'));let before=null;
  if(wasDone){const dn=rows.filter(x=>x.classList.contains('done'));const lastD=dn[dn.length-1];if(lastD&&y<lastD.offsetTop+lastD.offsetHeight+10){if(ev.clientY<90)scrollBy(0,-10);else if(ev.clientY>innerHeight-90)scrollBy(0,10);return}}
  for(const x of open){if(y<x.offsetTop+x.offsetHeight/2){before=x;break}}
  if(wasDone&&!before&&!open.length){}else if(before!==ghost.nextElementSibling&&before!==ghost){
   const pos=new Map(rows.map(x=>[x,x.getBoundingClientRect().top]));
   if(before)list.insertBefore(ghost,before);else list.appendChild(ghost);moved=true;
   try{navigator.vibrate&&navigator.vibrate(8)}catch(_){}
   if(!RM)rows.forEach(x=>{const d=pos.get(x)-x.getBoundingClientRect().top;if(Math.abs(d)>1)x.animate([{transform:'translateY('+d+'px)'},{transform:'none'}],{duration:420,easing:'cubic-bezier(.34,1.4,.64,1)'})});
  }
  if(ev.clientY<90)scrollBy(0,-10);else if(ev.clientY>innerHeight-130)scrollBy(0,10);
 };
 const up=ev=>{
  if(ev&&ev.clientY>innerHeight-70)cancelled=true;
  document.removeEventListener('pointermove',mv);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',up);document.removeEventListener('touchmove',block);document.removeEventListener('keydown',escK);
  cancelAnimationFrame(tl);teth.remove();{const fd=r.querySelector('.it>.fade');if(fd)fd.removeAttribute('style')}cz.classList.add('out');setTimeout(()=>cz.remove(),250);
  if(cancelled){unkid();list.classList.remove('aimL','aimR','dragging');document.body.classList.remove('dragging-now');ghost.remove();r.removeAttribute('style');r.classList.remove('drag');list.insertBefore(r,home&&home.parentNode===list?home:null);dragging=false;rowCache.clear();render();return}
  const it=D().items.find(i=>i.id===r.dataset.id),card=r.querySelector('.it'),from=card.getBoundingClientRect();
  let sideChanged=false;
  if(wide&&it){const lr=list.getBoundingClientRect(),ns=from.left+from.width/2<lr.left+lr.width/2?'L':'R',cs=r.classList.contains('L')?'L':'R';if(ns!==cs||Math.abs(dx)>40){sideChanged=ns!==cs;it.side=ns;r.classList.remove('L','R');r.classList.add(ns)}}
  list.classList.remove('aimL','aimR');document.body.classList.remove('dragging-now');
  list.insertBefore(r,ghost);ghost.remove();r.removeAttribute('style');unkid();r.classList.remove('drag');list.classList.remove('dragging');
  const changed=moved||sideChanged,ids=[...list.querySelectorAll('.row')].map(x=>x.dataset.id);
  const fin=()=>{dragging=false;if(!changed)return render();
   if(wasDone&&moved&&it){box.innerHTML='<h4>Untick '+esc(title(it))+'?</h4><p>it moves back into your plan</p><div class="opts"><button class="p" id="uY">Untick</button><button id="uN">Keep it done</button></div>';openSheet();
    $('uY').onclick=()=>{it.status='todo';delete it.doneAt;delete it.early;it.startAt=null;if(isRep(it)){it.repsDone=0;it.repLog=[]}if(tOf(it))stopTimer();commit(ids);closeSheet()};
    $('uN').onclick=()=>{rowCache.clear();pendingRender=true;closeSheet()};return}
   commit(ids)};
  if(RM)return fin();
  const to=card.getBoundingClientRect();
  card.animate([{transform:'translate('+(from.left-to.left)+'px,'+(from.top-to.top)+'px) scale(1.04)'},{transform:'translate(0,0) scale(.985)',offset:.75},{transform:'none'}],{duration:520,easing:'cubic-bezier(.34,1.3,.64,1)'});
  r.classList.add('connect');setTimeout(()=>r.classList.remove('connect'),700);
  try{navigator.vibrate&&navigator.vibrate([6,40,12])}catch(_){}
  setTimeout(fin,560);
 };
 document.addEventListener('pointermove',mv);document.addEventListener('pointerup',up);document.addEventListener('pointercancel',up);
}
function commit(ids){
 ids=[...new Set(ids)];
 const d=D(),inList=[...new Set(ids.map(id=>d.items.find(i=>i.id===id)).filter(Boolean))];
 d.items=inList.concat(d.items.filter(i=>!inList.includes(i)));
 const c=cur();if(c&&!c.startAt)c.startAt=Date.now();
 if(timer&&c&&timer.id!==tid(c))stopTimer();
 save();render();
}
function start(){
 const d=D(),now=Date.now();d.startedAt=now;d.plannedEnd=project().end;
 const c=cur();if(c)c.startAt=now;save();render();
 scrollTo({top:0,behavior:'smooth'});
}
// ---- Build B: plan as a list (read + tick) ----
const wideL=()=>matchMedia('(min-width:1200px)').matches;
let plHTML='';
function renderPlist(){const pl=$('plist');if(pl.hidden)return;const d=D(),p=project(),c=cur(),vis=d.items.filter(i=>i.status!=='dropped');
 const h=vis.map(it=>{const dn=it.status==='done',cu=c&&c.id===it.id,t=dn?(it.doneAt?hm(it.doneAt):''):(cu&&!d.startedAt?'':(p.map[it.id]?hm(p.map[it.id]):'')),
  ln=isRep(it)?(!dn&&it.repsDone?it.repsDone+'/'+it.reps:it.reps)+'×'+it.m+'m':it.m+'m';
  return '<li data-id="'+it.id+'" class="'+(dn?'dn':'')+(cu?' cur':'')+(it.w==='minor'?' mn':'')+'"><button class="plk" aria-label="'+(dn?'Untick ':'Mark done: ')+esc(title(it))+'">&#10003;</button><span class="pltm">'+(cu&&d.startedAt?'now':t)+'</span><span class="plt">'+esc(title(it))+'</span><span class="pll">'+ln+'</span></li>'}).join('')||'<li><span></span><span></span><span class="plt" style="color:var(--mut)">Nothing on the plan.</span></li>';
 const ft=(d.wokeAt?'<span>woke <b>'+hm(d.wokeAt)+'</b></span>':'')+'<span>start <b>'+(d.startedAt?hm(d.startedAt):'--:--')+'</b></span><span>done by <b>'+$('capEt').textContent+'</b></span>'+(d.bed?'<span>bed <b>'+hm(d.bed)+'</b></span>':'');
 if(h+ft===plHTML)return;plHTML=h+ft;$('plo').innerHTML=h;$('plf').innerHTML=ft;
 $('plo').querySelectorAll('li[data-id]').forEach(li=>{const it=D().items.find(i=>i.id===li.dataset.id);if(!it)return;
  li.querySelector('.plk').onclick=()=>{if(it.status!=='done')return markDone(it);const ld=lastDone();if(ld&&ld.id!==it.id){if(!RM)li.animate([{transform:'translateX(0)'},{transform:'translateX(-6px)'},{transform:'translateX(5px)'},{transform:'none'}],{duration:300});return}undo(it)}})}
function openPlist(){const pl=$('plist'),sc=$('pscrim');if(!pl.hidden&&!pl.classList.contains('out'))return;plHTML='';pl.hidden=false;sc.hidden=wideL();document.documentElement.classList.add('lvOn');$('lvB').setAttribute('aria-expanded','true');
 pl.classList.add('out');sc.classList.add('out');renderPlist();requestAnimationFrame(()=>requestAnimationFrame(()=>{pl.classList.remove('out');sc.classList.remove('out')}));
 if(wideL()){set.listOpen=true;saveSet()}else $('plX').focus()}
function closePlist(){const pl=$('plist'),sc=$('pscrim');if(pl.hidden)return;document.documentElement.classList.remove('lvOn');$('lvB').setAttribute('aria-expanded','false');if(wideL()){set.listOpen=false;saveSet()}
 const fin=()=>{pl.hidden=true;sc.hidden=true;pl.classList.remove('out');sc.classList.remove('out')};if(RM)return fin();pl.classList.add('out');sc.classList.add('out');setTimeout(fin,320)}
$('lvB').onclick=()=>$('plist').hidden?openPlist():closePlist();$('plX').onclick=closePlist;$('pscrim').onclick=closePlist;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheet.hidden)closePlist()});
setTimeout(()=>{if(set.listOpen&&wideL())openPlist()},0);
// ---- Build B: wake node, 7-day wake average, awake/by bedtime ----
const minOfDay=t=>{const d=new Date(t);return d.getHours()*60+d.getMinutes()};
const atToday=(v,base)=>{const [h,m]=v.split(':').map(Number),d=new Date(base||Date.now());d.setHours(h,m,0,0);return d.getTime()};
const mm2hm=m=>pad(Math.floor(m/60)%24)+':'+pad(Math.round(m)%60);
// average wake time over the last 7 days before today, from days saved on this device
function wakeAvg(){const v=[];for(let k=1;k<=7;k++){const t=new Date();t.setDate(t.getDate()-k);const key='dp-'+t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate());
  try{const x=JSON.parse(localStorage.getItem(key)||'null');if(x&&x.wokeAt)v.push(minOfDay(x.wokeAt))}catch(e){}}
 return v.length?{m:v.reduce((a,b)=>a+b,0)/v.length,n:v.length}:null}
function openWake(){const d=D(),av=wakeAvg(),st=!!d.startedAt;
 box.innerHTML='<h4>'+(st?'Your morning':'Ready to begin?')+'</h4>'+
 '<p class="hint">I woke up at <span style="opacity:.7">(optional)</span></p><input class="tin" id="wk" type="time" value="'+(d.wokeAt?hm(d.wokeAt):'')+'" aria-label="Wake time">'+
 '<p class="hint">'+(av?'average wake-up '+mm2hm(av.m)+' · last '+av.n+' day'+(av.n>1?'s':''):'your average wake-up shows here after a few days')+(st?' · started '+hm(d.startedAt):'')+'</p>'+
 '<div class="opts">'+(st?'<button class="p" id="wkS">Save</button>':'<button class="p" id="wkGo">Start now<small>your plan begins at '+hm(Date.now())+'</small></button>')+'<button id="cx">'+(st?'Cancel':'Not yet')+'</button></div>';
 openSheet();
 const keep=()=>{const v=$('wk').value;if(v){let t=atToday(v);if(t>Date.now())t-=864e5;d.wokeAt=t}else delete d.wokeAt};
 if($('wkGo'))$('wkGo').onclick=()=>{keep();pendingRender=true;closeSheet();start()};
 if($('wkS'))$('wkS').onclick=()=>{keep();save();pendingRender=true;closeSheet()};
 $('cx').onclick=closeSheet}
function openBed(){const d=D();
 box.innerHTML='<h4>awake/by</h4><p class="hint">when you want to be in bed tonight</p><input class="tin" id="bd" type="time" value="'+(d.bed?hm(d.bed):'')+'" aria-label="Bedtime">'+
 '<div class="opts"><button class="p" id="bdS">Save</button>'+(d.bed?'<button id="bdX">Clear bedtime</button>':'')+'<button id="cx">Cancel</button></div>';
 openSheet();
 $('bdS').onclick=()=>{const v=$('bd').value;if(v){let t=atToday(v);const ref=d.wokeAt||d.startedAt||Date.now();if(t<ref-36e5)t+=864e5;d.bed=t}else delete d.bed;save();pendingRender=true;closeSheet()};
 if($('bdX'))$('bdX').onclick=()=>{delete d.bed;save();pendingRender=true;closeSheet()};
 $('cx').onclick=closeSheet}
function renderCaps(endT){const d=D(),av=wakeAvg();
 $('capAvg').textContent=[d.wokeAt?'woke '+hm(d.wokeAt):'',av?'avg '+mm2hm(av.m):''].filter(Boolean).join(' · ');
 const b=$('capB');b.classList.toggle('has',!!d.bed);
 if(!d.bed){$('capBt').textContent='+ bedtime';$('capBf').textContent='';b.classList.remove('over');return}
 $('capBt').textContent=hm(d.bed);const free=Math.round((d.bed-endT)/60000);
 $('capBf').textContent=free>=0?hmin(free)+' free':hmin(-free)+' over';b.classList.toggle('over',free<0)}
{const on=(el,fn)=>{el.onclick=fn;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn()}}};on($('capS'),openWake);on($('capB'),openBed)}
function stopTimer(){timer=null;try{localStorage.removeItem('dp-timer')}catch(e){}}
function advance(){const n=cur();if(n&&!n.startAt)n.startAt=Date.now()}
function markDone(it){justDone.add(it.id);ding();
 const wasCur=cur()&&cur().id===it.id;
 it.status='done';it.doneAt=Date.now();if(isRep(it))it.repsDone=it.reps;
 if(!D().startedAt||!wasCur){it.early=true;it.startAt=null}else if(!it.startAt)it.startAt=it.doneAt;
 if(wasCur||tOf(it))stopTimer();
 advance();save();render();
}
function setRep(it,k){
 const rd=it.repsDone||0;if(k<rd-1)return;
 if(k<rd){it.repsDone=k;it.repLog=(it.repLog||[]).slice(0,k);if(it.status==='done'){it.status='todo';delete it.doneAt}}
 else{it.repsDone=k+1;it.repLog=it.repLog||[];while(it.repLog.length<k+1)it.repLog.push(Date.now());if(it.repsDone>=it.reps)finishRead(it)}
 if(tOf(it))stopTimer();save();render();
}
function finishRead(it){justDone.add(it.id);ding();const wasCur=cur()&&cur().id===it.id;it.repsDone=it.reps;it.status='done';it.doneAt=Date.now();if(!D().startedAt||!wasCur){it.early=!wasCur;}if(!it.startAt&&!it.early)it.startAt=it.doneAt;advance()}
function repDone(it){
 it.repsDone=(it.repsDone||0)+1;(it.repLog=it.repLog||[]).push(Date.now());
 stopTimer();
 if(it.repsDone>=it.reps){it.status='done';it.doneAt=Date.now();if(!it.startAt)it.startAt=it.doneAt;advance()}
 save();render();
}
function nope(r){const it=r.querySelector('.it');if(RM||!it)return;it.animate([{transform:'translateX(0)'},{transform:'translateX(-7px)'},{transform:'translateX(6px)'},{transform:'translateX(-4px)'},{transform:'none'}],{duration:360,easing:'ease-out'});try{navigator.vibrate&&navigator.vibrate([30,40,30])}catch(e){}}
function undo(it){it.status='todo';delete it.doneAt;delete it.early;it.startAt=null;if(isRep(it)){it.repsDone=0;it.repLog=[]}
 if(timer)stopTimer();save();render()}
function toggleTimer(){
 const c=cur();if(!c)return;
 try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();actx.resume()}catch(e){}
 if(!timer||timer.id!==tid(c))timer={date:DATE,id:tid(c),acc:0,run:Date.now(),rang:false};
 else if(timer.run){timer.acc+=Date.now()-timer.run;timer.run=null}else timer.run=Date.now();
 try{localStorage.setItem('dp-timer',JSON.stringify(timer))}catch(e){}
 render();
}
function ding(soft){try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();actx.resume();const t=actx.currentTime;[[1318.5,0],[1975.5,.09]].forEach(([f,o])=>{const g=actx.createGain(),os=actx.createOscillator();os.type='sine';os.frequency.value=f;g.gain.setValueAtTime(.0001,t+o);g.gain.exponentialRampToValueAtTime(soft?.12:.22,t+o+.01);g.gain.exponentialRampToValueAtTime(.0001,t+o+.6);os.connect(g).connect(actx.destination);os.start(t+o);os.stop(t+o+.62)})}catch(e){}}
function beep(times){
 try{if(!actx)return;const t=actx.currentTime;for(let r=0;r<(times||3);r++)[0,.18,.36].forEach((o,j)=>{const at=t+r*1.1+o,g=actx.createGain(),os=actx.createOscillator();os.type='triangle';os.frequency.value=[988,1319,1568][j];g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(.35,at+.02);g.gain.exponentialRampToValueAtTime(.0001,at+.35);os.connect(g).connect(actx.destination);os.start(at);os.stop(at+.37)})}catch(e){}
 try{navigator.vibrate&&navigator.vibrate([300,120,300,120,300])}catch(e){}
}
document.addEventListener('pointerdown',()=>{try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();actx.resume()}catch(e){}},{capture:true});
setInterval(()=>{
 const c=cur();
 if(c&&timer&&timer.id===tid(c)){
  const rem=c.m*60000-elapsed(),ck=$('clock'),rg=$('ring');
  if(ck)ck.textContent=fmt(rem);setTicks(rem);
  const card=ck&&ck.closest('.card');if(card)card.classList.toggle('over',rem<=0);
  if(rem<=0&&!timer.rang){timer.rang=true;beep(3);try{localStorage.setItem('dp-timer',JSON.stringify(timer))}catch(e){}}
 }
 renderHead();progBar();renderPlist();
},1000);
setInterval(()=>{if(!dragging&&!document.activeElement?.closest?.('#list'))renderList()},60000);

const sheet=$('sheet'),box=$('box');
const spot=e=>{const it=e.target.closest&&e.target.closest('.it');if(!it)return;const r=it.getBoundingClientRect();it.style.setProperty('--mx',(e.clientX-r.left)+'px');it.style.setProperty('--my',(e.clientY-r.top)+'px')};
document.addEventListener('pointermove',spot,{passive:true});document.addEventListener('pointerdown',spot,{passive:true});
document.addEventListener('pointerout',e=>{const it=e.target.closest&&e.target.closest('.it');if(it&&!it.contains(e.relatedTarget)){it.style.removeProperty('--mx');it.style.removeProperty('--my')}},{passive:true});
document.addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(!b||RM||b.classList.contains('h'))return;
 const r=b.getBoundingClientRect(),d=Math.max(r.width,r.height)*2.2,s=document.createElement('span');s.className='rip';
 s.style.left=(e.clientX-r.left)+'px';s.style.top=(e.clientY-r.top)+'px';s.style.setProperty('--r',d+'px');b.appendChild(s);setTimeout(()=>s.remove(),600)},true);
function closeSheet(){if(sheet.hidden||sheet.classList.contains('out'))return;const fin=()=>{sheet.hidden=true;sheet.classList.remove('out');if(pendingRender){pendingRender=false;scanNext=true;render()}};if(RM)return fin();sheet.classList.add('out');setTimeout(fin,200)}
function openSheet(){sheet.classList.remove('out');sheet.hidden=false}
sheet.onclick=e=>{if(e.target===sheet)closeSheet()};
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});
const chipRow=(id,vals,on,lab)=>'<div class="chips" id="'+id+'">'+vals.map(v=>'<button data-v="'+v+'" aria-pressed="'+(v===on)+'">'+(lab?lab(v):v)+'</button>').join('')+'</div>';

function stepper(lbl,val,presets,min,unit,onSet){
 let v=val;
 const h='<p>'+lbl+'</p><div class="step"><button data-d="-5" aria-label="5 less">−5</button><label><input type="number" inputmode="numeric" min="'+min+'" step="1" value="'+v+'" aria-label="'+lbl+' in minutes"><span>'+unit+'</span></label><button data-d="5" aria-label="5 more">+5</button></div>'+
 '<div class="chips pre">'+presets.map(p=>'<button data-v="'+p+'" aria-pressed="'+(p===v)+'">'+p+' min</button>').join('')+'</div>';
 const bind=root=>{
  const inp=root.querySelector('input'),chips=root.querySelectorAll('.pre button');
  const apply=n=>{const nv=Math.max(min,Math.round(n)||0),dir=nv>v?1:-1;v=nv;inp.value=v;if(!RM)inp.animate([{transform:'translateY('+(dir*-22)+'px)',opacity:0},{transform:'none',opacity:1}],{duration:420,easing:'cubic-bezier(.34,1.56,.64,1)'});chips.forEach(c=>c.setAttribute('aria-pressed',String(+c.dataset.v===v)));onSet(v);save();render()};
  root.querySelectorAll('.step>button').forEach(b=>b.onclick=()=>apply(v+ +b.dataset.d));
  chips.forEach(c=>c.onclick=()=>apply(+c.dataset.v));
  inp.onchange=()=>apply(+inp.value);
 };
 return{h,bind};
}
function openDur(it){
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
  const d=D();d.items.splice(d.items.indexOf(it),1);if(tOf(it))stopTimer();save();closeSheet()};
 $('cx').onclick=()=>{sv();closeSheet()};
}
function openGap(it){
 const st=stepper('before '+esc(title(it)),it.gb??gap(),GAPS,0,'min',v=>{if(v===gap())delete it.gb;else it.gb=v});
 box.innerHTML='<h4>Break</h4><div id="stp">'+st.h+'</div>'+
 '<div class="opts"><button class="p" id="cx">Done</button></div>';
 openSheet();st.bind($('stp'));
 $('cx').onclick=closeSheet;
}
function openSkip(){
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
$('addBtn').onclick=()=>{
 const have=new Set(D().items.filter(i=>i.status!=='dropped').map(i=>i.k!=='c'&&DEF[i.k]?i.k:'t:'+title(i)));
 const asT=x=>typeof x==='string'?(DEF[x]?{k:x,t:DEF[x].t,m:DEF[x].m,w:DEF[x].w,ic:DEF[x].ic,reps:DEF[x].reps,d:DEF[x].d}:null):x;
 const keyOf=t=>t.k&&DEF[t.k]?t.k:'t:'+t.t;
 const gen=GENERAL.map(asT).concat(EXTRAS).filter(t=>t&&!have.has(keyOf(t)));
 const yours=(set.lib||[]).map(asT).filter(t=>t&&!have.has(keyOf(t))&&!gen.some(g=>keyOf(g)===keyOf(t)));
 const pool=gen.concat(yours);
 const tile=(x,i)=>'<button data-i="'+i+'" class="'+(x.w==='minor'?'sm':'')+'"><b>'+(x.ic?esc(x.ic)+' ':'')+esc(x.t)+'</b><span>'+(x.reps?x.reps+'×':'')+x.m+' min</span></button>';
 let w='mid';
 box.innerHTML='<h4>Add to today</h4><div class="lab">general</div><div class="tiles">'+gen.map((x,i)=>tile(x,i)).join('')+'</div>'+
 '<div class="lab">yours</div>'+(yours.length?'<div class="tiles">'+yours.map((x,i)=>tile(x,gen.length+i)).join('')+'</div>':'<p class="hint">Anything you add below is kept here for next time.</p>')+
 '<div class="lab">or your own</div><div class="fld"><input id="cT" placeholder="Name" aria-label="Activity name"><input id="cM" type="number" inputmode="numeric" value="30" min="1" step="5" aria-label="Minutes"></div>'+
 chipRow('cW',['small','medium','big'],'medium')+
 '<div class="opts"><button class="p" id="cA">Add</button><button id="cx">Cancel</button></div>';
 openSheet();
 box.querySelectorAll('#cW button').forEach(b=>b.onclick=()=>{w={small:'minor',medium:'mid',big:'major'}[b.dataset.v];box.querySelectorAll('#cW button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))});
 const add=t=>{const d=D(),it=mkFrom(t,new Set(d.items.map(i=>i.id)));d.items.push(it);justDone.add('');advance();save();pendingRender=true;closeSheet()};
 box.querySelectorAll('.tiles button').forEach(b=>b.onclick=()=>add(pool[+b.dataset.i]));
 $('cA').onclick=()=>{const t=$('cT').value.trim();if(!t){$('cT').focus();return}const o={t,m:Math.max(1,parseInt($('cM').value)||30),w,ic:''};set.lib=(set.lib||[]).filter(x=>typeof x==='string'||x.t.toLowerCase()!==t.toLowerCase()).concat([o]);saveSet();add(Object.assign({extra:true},o))};
 $('cx').onclick=closeSheet;
};
$('menuBtn').onclick=()=>{
 const d=D();let armed=false;
 const w=set.widgets||{};
 box.innerHTML='<h4>Settings</h4><div class="lab">colour</div><div class="sw" id="sw">'+THEMES.map(t=>'<button data-t="'+t[0]+'" aria-pressed="'+(t[0]===set.theme)+'" aria-label="'+t[0]+'" style="--c:'+t[1]+'"><i></i>'+t[0]+'</button>').join('')+'</div>'+
 '<div class="lab">appearance</div>'+chipRow('sc',['system','light','dark'],set.scheme||'system')+
 '<div class="lab">animations</div>'+chipRow('mo',['smooth','reduced'],set.motion||'smooth')+
 '<div class="lab">widgets</div><div class="tg"><button id="wC" aria-pressed="'+(w.coffee!==false)+'">Coffee<i></i></button><button id="wL" aria-pressed="'+(w.links!==false)+'">Reading links<i></i></button></div>'+
 '<div class="lab">all breaks</div><div class="chips" id="gG">'+GAPS.map(g=>'<button data-v="'+g+'" aria-pressed="'+(g===gap())+'">'+g+' min</button>').join('')+'</div>'+
 '<div class="opts">'+
 '<div class="lab">your day</div>'+
 (d.startedAt?'<button id="mBack">Back to planning<small>keeps ticks</small></button>':'')+
 '<button id="mReset">Reset today to my day<small>clears ticks and changes · coffee + notes stay</small></button>'+
 '<button id="mSave">Save today as my day<small>order, lengths, sizes and icons become your default</small></button>'+
 '<button id="mStarter">Try the fresh start<small>what a new person sees: wake up, breakfast, finish</small></button>'+
 '<div class="lab">your data</div><button id="mExp">Export everything (.json)<small>every day, coffee and settings</small></button>'+
 '<button id="mMd">Copy as Markdown</button><button id="mCsv">Coffee log (.csv)</button><button class="p" id="cx">Done</button></div>';
 openSheet();
 box.querySelectorAll('#sw button').forEach(b=>b.onclick=()=>{set.theme=b.dataset.t;box.querySelectorAll('#sw button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));applyTheme();saveSet()});
 box.querySelectorAll('#mo button').forEach(b=>b.onclick=()=>{set.motion=b.dataset.v;box.querySelectorAll('#mo button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));applyTheme();saveSet()});
 box.querySelectorAll('#sc button').forEach(b=>b.onclick=()=>{set.scheme=b.dataset.v;box.querySelectorAll('#sc button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));applyTheme();saveSet()});
 const tg=(id,k)=>{$(id).onclick=()=>{set.widgets=Object.assign({coffee:true,links:true},set.widgets);set.widgets[k]=!set.widgets[k];$(id).setAttribute('aria-pressed',String(set.widgets[k]));applyTheme();saveSet();pendingRender=true;$('now').dataset.key=''}};tg('wC','coffee');tg('wL','links');
 box.querySelectorAll('#gG button').forEach(b=>b.onclick=()=>{d.gap=+b.dataset.v;d.items.forEach(i=>delete i.gb);box.querySelectorAll('#gG button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));save();render()});
 const bk=$('mBack');if(bk)bk.onclick=()=>{delete d.startedAt;delete d.plannedEnd;d.items.forEach(i=>{if(i.status==='todo')i.startAt=null});stopTimer();save();closeSheet();render()};
 $('mReset').onclick=()=>{if(!armed){armed=true;$('mReset').innerHTML='Tap again';$('mReset').classList.add('p');return}
  const keep={coffee:d.coffee,wrap:d.wrap,brief:d.brief};day=Object.assign({date:DATE},keep);stopTimer();D();rowCache.clear();$('list').innerHTML='';save();closeSheet();render()};
 $('mSave').onclick=()=>{set.day=D().items.filter(i=>i.status!=='dropped').map(i=>{const t={k:DEF[i.k]?i.k:undefined,t:title(i),m:i.shrunk&&i.orig?i.orig.m:i.m,w:i.w,ic:i.ic,side:i.side};if(isRep(i))t.reps=i.reps||3;return t});saveSet();$('mSave').innerHTML='Saved as my day ✓'};
 let armS=false;$('mStarter').onclick=()=>{if(!armS){armS=true;$('mStarter').innerHTML='Tap again · replaces today';$('mStarter').classList.add('p');return}
  const keep={coffee:d.coffee,wrap:d.wrap,brief:d.brief};day=Object.assign({date:DATE},keep);day.items=fromTpl(STARTER);stopTimer();D();rowCache.clear();$('list').innerHTML='';save();closeSheet();render()};
 $('mExp').onclick=async()=>{let days=[D()];if(db){try{const q=await db.collection('days').get();days=q.docs.map(x=>x.data());if(!days.some(x=>x.date===DATE))days.push(D())}catch(e){}}
  const json=JSON.stringify({app:'doneby',exported:new Date().toISOString(),settings:set,days},null,2);
  if(dl){try{await dl.save({filename:'doneby export '+DATE+'.json',data:json});return}catch(e){}}try{await navigator.clipboard.writeText(json);$('mExp').innerHTML='Copied to clipboard'}catch(e){}};
 $('mMd').onclick=async()=>{try{await navigator.clipboard.writeText(md());$('mMd').textContent='Copied'}catch(e){}};
 $('mCsv').onclick=async()=>{const csv=await coffeeCSV();if(dl){try{await dl.save({filename:'coffee log.csv',data:csv});return}catch(e){}}try{await navigator.clipboard.writeText(csv);$('mCsv').textContent='Copied'}catch(e){}};
 $('cx').onclick=closeSheet;
};

/* coffee */
function renderCoffee(pop){
 const d=D(),n=d.coffee.length,spent=d.coffee.reduce((a,c)=>a+(c.p||0),0);
 const b=$('cofN');if(b.textContent!==String(n)){if(pop&&b.textContent.length===String(n).length)flipTo(b,String(n));else b.textContent=n}
 if(!$('cofE'))$('cofMeta').innerHTML='<b id="cofE"></b>today';const ce=$('cofE');if(ce.dataset.v!==String(spent)){if(pop&&ce.textContent)countUp(ce,spent);else{ce.textContent=eur(spent);ce.dataset.v=spent}}
 const lc=set.cafes.find(c=>c.n===set.lastCafe&&c.n!=='Home');
 $('cCafe').innerHTML='Café<small>'+(lc?esc(lc.n)+' · '+eur(lc.p):'pick a café')+'</small>';
 const sig=JSON.stringify(d.coffee);if($('cups').dataset.sig===sig)return;$('cups').dataset.sig=sig;
 $('cups').innerHTML=d.coffee.map((c,i)=>'<div class="cup"><span>'+hm(c.t)+'</span><span class="w">'+esc(c.w)+(c.dr&&c.dr!=='Cappuccino'&&c.w!=='Home'?' · '+esc(c.dr):'')+'</span><span>'+(c.p?eur(c.p):'free')+'</span><button data-i="'+i+'" aria-label="Remove this cup">✕</button></div>').join('');
 $('cups').querySelectorAll('button').forEach(x=>x.onclick=()=>{const row=x.closest('.cup'),go=()=>{D().coffee.splice(+x.dataset.i,1);save();renderCoffee(true)};if(RM)go();else row.animate([{opacity:1},{opacity:0,transform:'translateX(30px)'}],{duration:200}).onfinish=go});
}
function logCup(c,btn){D().coffee.push(c);save();renderCoffee(true);
 if(!RM&&btn){const f=document.createElement('span');f.className='plus1';f.textContent='+1';const card=btn.closest('.card'),r=btn.getBoundingClientRect(),cr=card.getBoundingClientRect();f.style.left=(r.left-cr.left+r.width/2)+'px';f.style.top=(r.top-cr.top)+'px';card.appendChild(f);setTimeout(()=>f.remove(),950)}
 try{navigator.vibrate&&navigator.vibrate(10)}catch(e){}}
$('cHome').onclick=()=>logCup({t:Date.now(),w:'Home',dr:'Home coffee',p:0},$('cHome'));
$('cCafe').onclick=()=>openCafePick();
function openCafePick(){
 const cafes=set.cafes.filter(c=>c.n!=='Home');let sel=cafes.find(c=>c.n===set.lastCafe)||cafes[0],drink='Cappuccino';
 box.innerHTML='<h4>Café coffee</h4><div class="cl" id="cl">'+cafes.map(c=>'<button data-n="'+esc(c.n)+'" aria-pressed="'+(!!sel&&c.n===sel.n)+'">'+esc(c.n)+'<span>'+eur(c.p)+'</span></button>').join('')+'<button id="newC" style="background:none;border:1px dashed var(--line);justify-content:center">+ New café</button></div>'+
 '<div class="lab">drink</div><div class="chips" id="dk">'+DRINKS.map(x=>'<button data-v="'+esc(x)+'" aria-pressed="'+(x===drink)+'">'+esc(x)+'</button>').join('')+'</div>'+
 '<div class="lab">price</div><div class="fld" style="grid-template-columns:1fr"><input id="pr" type="number" inputmode="decimal" step="0.05" min="0" value="'+(sel?sel.p.toFixed(2):'')+'" aria-label="Price in euro" style="text-align:center;font:700 20px Space Mono,monospace"></div>'+
 '<div class="opts"><button class="p" id="logC"'+(sel?'':' disabled')+'>Log coffee</button><button id="cx">Cancel</button></div>';
 box.querySelectorAll('#cl button[data-n]').forEach(b=>b.onclick=()=>{sel=cafes.find(c=>c.n===b.dataset.n);box.querySelectorAll('#cl button[data-n]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('pr').value=sel.p.toFixed(2);$('logC').disabled=false});
 box.querySelectorAll('#dk button').forEach(b=>b.onclick=()=>{drink=b.dataset.v;box.querySelectorAll('#dk button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))});
 $('newC').onclick=openNewCafe;
 $('logC').onclick=()=>{if(!sel)return;const p=Math.max(0,parseFloat($('pr').value)||0);set.lastCafe=sel.n;saveSet();closeSheet();logCup({t:Date.now(),w:sel.n,dr:drink,p},$('cCafe'))};
 $('cx').onclick=closeSheet;
 openSheet();
}
function openNewCafe(){
 box.innerHTML='<h4>New café</h4><div class="fld"><input id="kN" placeholder="Name" aria-label="Café name"><input id="kP" type="number" inputmode="decimal" step="0.05" min="0" placeholder="€" aria-label="Cappuccino price in euro"></div>'+
 '<div class="opts"><button class="p" id="kA">Add</button></div>'+
 (set.cafes.length>1?'<div class="lab">remove</div><div class="chips" id="kR">'+set.cafes.filter(c=>c.n!=='Home').map(c=>'<button data-n="'+esc(c.n)+'">✕ '+esc(c.n)+'</button>').join('')+'</div>':'')+
 '<div class="opts"><button id="cx">Back</button></div>';
 $('kN').focus();
 $('kA').onclick=()=>{const n=$('kN').value.trim();if(!n){$('kN').focus();return}
  const p=Math.max(0,parseFloat($('kP').value)||0),ex=set.cafes.find(c=>c.n.toLowerCase()===n.toLowerCase());
  if(ex)ex.p=p;else set.cafes.push({n,p});set.lastCafe=ex?ex.n:n;saveSet();renderCoffee(false);openCafePick()};
 box.querySelectorAll('#kR button').forEach(b=>b.onclick=()=>{set.cafes=set.cafes.filter(c=>c.n!==b.dataset.n);saveSet();renderCoffee(false);openNewCafe()});
 $('cx').onclick=openCafePick;
}
async function coffeeCSV(){
 let days=[D()];
 if(db){try{const q=await db.collection('days').get();days=q.docs.map(x=>x.data());if(!days.some(x=>x.date===DATE))days.push(D())}catch(e){}}
 const rows=[['date','time','cafe','drink','price_eur']];
 days.sort((a,b)=>String(a.date).localeCompare(String(b.date))).forEach(x=>(x.date===DATE?D():x).coffee?.forEach(c=>rows.push([x.date,hm(c.t),c.w,c.dr||'Cappuccino',(c.p||0).toFixed(2)])));
 return rows.map(r=>r.map(v=>/[",\n]/.test(String(v))?'"'+String(v).replace(/"/g,'""')+'"':v).join(',')).join('\n');
}

/* notes: raw text is the source; a tidy version is made automatically */
let listening=false,tidyFor='',tidyBusy=false,tidyTimer=0;
function saveNote(){const d=D(),raw=$('wrapNote').value;d.wrap=Object.assign({},d.wrap,{raw,note:raw});save();queueTidy()}
function queueTidy(){clearTimeout(tidyTimer);tidyTimer=setTimeout(runTidy,1500)}
async function runTidy(){
 const raw=$('wrapNote').value.trim();
 if(!sample||tidyBusy||listening||!raw||raw===tidyFor)return;
 if(raw.length<60){const d=D();d.wrap=Object.assign({},d.wrap,{tidy:''});tidyFor=raw;save();render();return}
 tidyBusy=true;$('tidy').hidden=false;$('tidy').value='…';
 try{
  const r=await sample('Below is a spoken, stream-of-thought note someone dictated about their day. Rewrite it as 2–6 short plain bullet points ("- " each) in their own voice, first person, keeping every concrete fact, feeling and reason, and adding nothing. No heading, no intro.\n\nNOTE:\n'+raw,{modelTier:'quick',onText:({text})=>{$('tidy').value=text}});
  tidyFor=raw;const d=D();d.wrap=Object.assign({},d.wrap,{raw,tidy:r.text.trim()});save();
 }catch(e){if(e&&e.code==='not_granted')sample=null;$('tidy').hidden=true}
 tidyBusy=false;render();
 if($('wrapNote').value.trim()!==tidyFor)queueTidy();
}
$('wrapNote').addEventListener('change',saveNote);
$('tidy').addEventListener('change',()=>{const d=D();d.wrap=Object.assign({},d.wrap,{tidy:$('tidy').value});save()});
$('wrapNote').addEventListener('input',()=>{clearTimeout(tidyTimer)});
$('mic').onclick=()=>{
 if(!dict)return;
 if(listening){dict.stop().catch(()=>{});return}
 dict.start().catch(err=>{if(err&&err.code==='not_granted')$('mic').hidden=true});
};

function md(){
 const d=D(),it=d.items,L=['# '+DATE+' doneby','',(d.startedAt?'Started '+hm(d.startedAt)+' · Planned finish '+hm(d.plannedEnd):' · Not started'),''];
 const ex=i=>(isRep(i)?' ('+(i.repsDone||0)+'/'+(i.stoppedEarly?i.orig?.reps||i.reps:i.reps)+' reps of '+i.m+' min'+(i.stoppedEarly?', stopped early':'')+')':'');
 const done=it.filter(i=>i.status==='done').sort((a,b)=>a.doneAt-b.doneAt);
 if(done.length){L.push('## Done');done.forEach(i=>L.push('- '+(i.early?'(before start) ':hm(i.doneAt)+' ')+title(i)+ex(i)+(i.extra?' (bonus)':'')+(i.shrunk?' (smaller version of '+(i.orig?i.orig.t:'')+')':'')+(isRep(i)?'':' · planned '+i.m+' min')+(i.startAt&&!i.early?', took '+Math.round((i.doneAt-i.startAt)/60000)+' min':'')+(i.reason?' · reason: '+i.reason:'')));L.push('')}
 const dr=it.filter(i=>i.status==='dropped');if(dr.length){L.push('## Dropped');dr.forEach(i=>L.push('- '+title(i)+ex(i)+(i.reason?' · '+i.reason:'')));L.push('')}
 const lf=it.filter(i=>i.status==='todo');if(lf.length){L.push('## Not reached');lf.forEach(i=>L.push('- '+title(i)+ex(i)+(i.pushed?' (pushed '+i.pushed+'×)':'')+(i.reason?' · '+i.reason:'')));L.push('')}
 if(d.coffee.length){const s=d.coffee.reduce((a,c)=>a+(c.p||0),0);L.push('## Coffee','',d.coffee.length+' cups'+(s?' · '+eur(s):'')+': '+d.coffee.map(c=>hm(c.t)+' '+c.w+(c.dr&&c.w!=='Home'?' ('+c.dr+')':'')).join(', '),'')}
 if(d.wrap&&(d.wrap.tidy||d.wrap.raw))L.push('## Note','',d.wrap.tidy||d.wrap.raw,'');
 return L.join('\n');
}
applyTheme();
{const tb=$('brand').closest('.top');const st=()=>document.documentElement.style.setProperty('--toph',tb.offsetHeight+'px');st();try{new ResizeObserver(st).observe(tb)}catch(_){}}
new IntersectionObserver(([e])=>{const top=$('brand').closest('.top'),was=top.classList.contains('stuck');top.classList.toggle('stuck',!e.isIntersecting);if(!was&&!e.isIntersecting)flapIn($('miniT'));else if(was&&e.isIntersecting)flapIn.stop($('miniT'))},{rootMargin:'-60px 0px 0px 0px'}).observe($('fin'));
new IntersectionObserver(([e])=>$('fab').classList.toggle('hide',e.isIntersecting)).observe($('notesSec'));
$('fab').onclick=()=>{$('notesSec').scrollIntoView({behavior:RM?'auto':'smooth',block:'center'});setTimeout(()=>$('wrapNote').focus({preventScroll:true}),RM?0:450)};

/* hero dot field: dots swell and turn red near the pointer */
(()=>{
 const cv=$('dots'),hero=$('hero'),ctx=cv.getContext('2d');let W=0,H=0,dpr=1,px=-999,py=-999,act=0,raf=0,cols={};
 const probe=document.createElement('i');probe.style.display='none';hero.appendChild(probe);
 const res=v=>{probe.style.color=v;return getComputedStyle(probe).color};
 const css=()=>{cols={dot:res('var(--mut)'),acc:res('var(--acc)')}};
 window.addEventListener('themechange',()=>{css();draw()});
 const size=()=>{const r=hero.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);css();draw()};
 const G=14,R0=1.1,REACH=130;
 function draw(){
  ctx.clearRect(0,0,W,H);
  for(let y=G/2;y<H;y+=G)for(let x=G/2;x<W;x+=G){
   const fade=Math.min(1,y/(H*.25),(H-y)/(H*.3));if(fade<=0)continue;
   const d=Math.hypot(x-px,y-py),k=act*Math.max(0,1-d/REACH),e0=k*k*(3-2*k),e=RETRO?Math.round(e0*4)/4:e0;
   const r=R0+e*2.6,ox=d?(x-px)/d*e*4:0,oy=d?(y-py)/d*e*4:0;
   ctx.globalAlpha=fade*(e>.05?.4+e*.6:.32);ctx.fillStyle=e>.12?cols.acc:cols.dot;
   ctx.beginPath();ctx.arc(x+ox,y+oy,r,0,6.283);ctx.fill();
  }
  ctx.globalAlpha=1;
 }
 let lastD=0;
 const loop=t=>{if(RETRO&&t-lastD<80){raf=requestAnimationFrame(loop);return}lastD=t;draw();if(inside){act=Math.min(1,act+(RETRO?.14:.12))}else{act*=RETRO?.8:.88}if(inside||act>.01){raf=requestAnimationFrame(loop)}else{act=0;raf=0;draw()}};
 let inside=false;
 const kick=()=>{if(!raf&&!RM)raf=requestAnimationFrame(loop)};
 hero.addEventListener('pointermove',e=>{const r=hero.getBoundingClientRect();px=e.clientX-r.left;py=e.clientY-r.top;inside=true;kick()},{passive:true});
 hero.addEventListener('pointerdown',e=>{const r=hero.getBoundingClientRect();px=e.clientX-r.left;py=e.clientY-r.top;inside=true;kick()},{passive:true});
 hero.addEventListener('pointerleave',()=>{inside=false;kick()});
 hero.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse'){inside=false;kick()}});
 new ResizeObserver(size).observe(hero);
 matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{css();draw()});
 new MutationObserver(()=>{css();draw()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
})();

render();

(async()=>{try{dl=await claude.use('downloads')}catch(e){}})();
(async()=>{try{sample=await claude.use('sample')}catch(e){}})();
(async()=>{try{
 dict=await claude.use('dictation');if(!dict)return;
 $('mic').hidden=false;
 let base='';
 dict.onState(({state})=>{listening=state==='listening';$('mic').setAttribute('aria-pressed',String(listening));$('mic').textContent=listening?'Stop':'Speak';
  if(listening){base=$('wrapNote').value;if(base&&!/\s$/.test(base))base+=' '}else saveNote()});
 dict.onPartial(({text})=>{$('wrapNote').value=base+text});
 dict.onFinal(({text})=>{base+=text+' ';$('wrapNote').value=base});
}catch(e){}})();
(async()=>{try{
 db=await claude.use('db');if(!db)return;
 db.doc('settings/main').onSnapshot(s=>{
  if(s.metadata.fromCache&&!s.exists)return;
  if(s.exists){const rd=JSON.parse(JSON.stringify(s.data()));set=Object.assign(set,rd);if(!rd.cafesV){const have=new Set(set.cafes.map(c=>c.n));CAFES.forEach(c=>{if(!have.has(c.n))set.cafes.push(c)});set.cafesV=1;setTimeout(saveSet,0)}try{localStorage.setItem('dp-settings',JSON.stringify(set))}catch(e){}}
  applyTheme();const first=!setLoaded;setLoaded=true;if(first&&!s.exists)saveSet();renderCoffee(false);
 },()=>{});
 db.doc('days/'+DATE).onSnapshot(s=>{
  if(s.exists){const r=JSON.parse(JSON.stringify(s.data()));if(JSON.stringify(r)===lastSaved||JSON.stringify(r)===JSON.stringify(day))return;
   const touched=x=>x&&(x.startedAt||x.items?.some(i=>i.status!=='todo')||x.coffee?.length||x.wrap);
   if(!touched(day)||touched(r))day=r;else{day.brief=r.brief||day.brief;save()}
   try{localStorage.setItem(LS,JSON.stringify(day))}catch(e){}
   render();
  }else if(!s.metadata.fromCache&&(day&&(day.startedAt||day.items?.some(i=>i.status!=='todo')||day.coffee?.length)))save();
 },()=>{});
}catch(e){}})();
}
