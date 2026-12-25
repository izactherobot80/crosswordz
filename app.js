'use strict';
const RAW='https://raw.githubusercontent.com/doshea/nyt_crosswords/master/';
const TREE='https://api.github.com/repos/doshea/nyt_crosswords/git/trees/master?recursive=1';
const $=s=>document.querySelector(s);
const MONTHS='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const SAMPLE={title:'Sample 5×5 Mini',author:'Built in',size:{rows:5,cols:5},
  grid:[...'HEARTEMBERABUSERESINTREND'],gridnums:[1,2,3,4,5,6,0,0,0,0,7,0,0,0,0,8,0,0,0,0,9,0,0,0,0],
  clues:{across:['1. Organ that pumps blood','6. Glowing coal','7. Treat cruelly','8. Sticky tree product','9. What is in fashion'],
         down:['1. Center of the matter','2. Last bit of a campfire','3. Misuse','4. Substance related to rosin','5. General direction']}};

/* IndexedDB */
let dbp;
function db(store,mode,fn){
  dbp=dbp||new Promise((ok,no)=>{const r=indexedDB.open('crosswords',1);
    r.onupgradeneeded=()=>{r.result.createObjectStore('puzzles');r.result.createObjectStore('meta')};
    r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  return dbp.then(d=>new Promise((ok,no)=>{const t=d.transaction(store,mode),r=fn(t.objectStore(store));
    t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)}));
}
const getPuzzle=id=>id==='sample'?Promise.resolve(SAMPLE):db('puzzles','readonly',s=>s.get(id));
const delPuzzle=id=>db('puzzles','readwrite',s=>s.delete(id));
async function download(id){
  const r=await fetch(RAW+id.replaceAll('-','/')+'.json');
  if(!r.ok)throw new Error('HTTP '+r.status);
  const p=await r.json();
  if(!p.grid||!p.clues||!p.size)throw new Error('Bad puzzle file');
  await db('puzzles','readwrite',s=>s.put(p,id));
}
const load=id=>{try{return JSON.parse(localStorage.getItem('xw:'+id))}catch{return null}};

/* Library */
let catalog=[],saved=new Set(),tab='browse';
function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(t.h);t.h=setTimeout(()=>t.hidden=true,3000)}
function options(el,vals,label,keep){
  el.replaceChildren(...vals.map(v=>new Option(label(v),v)));
  if(vals.includes(keep))el.value=keep;
}
function fillFilters(y=$('#year').value,m=$('#month').value){
  const years=[...new Set(catalog.map(d=>d.slice(0,4)))].reverse();
  options($('#year'),years,v=>v,y);
  const months=[...new Set(catalog.filter(d=>d.startsWith($('#year').value)).map(d=>d.slice(5,7)))];
  options($('#month'),months,v=>MONTHS[v-1],m);
}
const shown=()=>tab==='saved'?[...saved].sort().reverse():catalog.filter(d=>d.startsWith($('#year').value+'-'+$('#month').value));
function row(id){
  const li=document.createElement('li'),name=document.createElement('span');
  name.textContent=id==='sample'?SAMPLE.title:new Date(id+'T12:00').toLocaleDateString(undefined,{weekday:'short',year:'numeric',month:'short',day:'numeric'});
  if(id!=='sample'){
    const box=document.createElement('input');box.type='checkbox';box.checked=saved.has(id);
    box.disabled=!box.checked&&!navigator.onLine;box.setAttribute('aria-label','Saved offline');
    box.onchange=async()=>{
      try{
        if(box.checked){const s=document.createElement('i');s.className='spin';box.replaceWith(s);await download(id);saved.add(id)}
        else{
          if(!confirm('Remove the offline copy?'))return render();
          await delPuzzle(id);saved.delete(id);
          if(load(id)&&confirm('Also erase your progress? Cancel keeps it.'))localStorage.removeItem('xw:'+id);
        }
      }catch(e){toast('Could not save or remove: '+e.message)}
      render();
    };
    li.append(box);
  }
  li.append(name);
  if(id==='sample'||saved.has(id)){
    const b=document.createElement('button'),s=load(id);
    b.textContent=s?.done?'Completed':s?'Resume':'Play';b.onclick=()=>play(id);li.append(b);
  }
  return li;
}
function render(){
  const ids=shown(),browse=tab==='browse';
  $('#filters').hidden=!browse;$('#net').hidden=navigator.onLine;
  $('#refresh').disabled=!navigator.onLine;
  $('#bulk').textContent=browse?'Download this month':'Remove all offline copies';
  $('#bulk').disabled=browse?!navigator.onLine||!ids.length:!saved.size;
  const rows=[row('sample'),...ids.map(row)];
  if(!ids.length){const li=document.createElement('li');li.textContent=browse?(navigator.onLine?'Tap Refresh catalog to load puzzle dates.':'Connect to the internet to load the catalog.'):'Check a puzzle under Browse all to save it here.';rows.push(li)}
  $('#list').replaceChildren(...rows);
}
async function refresh(){
  $('#refresh').textContent='Loading…';
  try{
    const r=await fetch(TREE);
    if(!r.ok)throw new Error(r.status===403||r.status===429?'GitHub rate limit reached. Try again in an hour.':'HTTP '+r.status);
    const j=await r.json();
    catalog=j.tree.map(f=>f.path.match(/^(\d{4})\/(\d\d)\/(\d\d)\.json$/)).filter(Boolean).map(m=>`${m[1]}-${m[2]}-${m[3]}`).sort();
    await db('meta','readwrite',s=>s.put(catalog,'catalog'));
    fillFilters();toast(catalog.length+' puzzles listed'+(j.truncated?' (GitHub cut the list short)':''));
  }catch(e){toast(e.message)}
  $('#refresh').textContent='Refresh catalog';render();
}
$('#refresh').onclick=refresh;
$('#bulk').onclick=async()=>{
  if(tab==='saved'){
    if(!confirm('Remove every offline copy? Your progress is kept.'))return;
    for(const id of saved)await delPuzzle(id);
    saved.clear();
  }else{
    const todo=shown().filter(d=>!saved.has(d));let n=0;$('#bulk').disabled=true;
    for(const id of todo){
      $('#bulk').textContent=`Downloading ${++n}/${todo.length}`;
      try{await download(id);saved.add(id)}catch(e){toast('Stopped: '+e.message);break}
    }
  }
  render();
};
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{
  tab=b.dataset.tab;document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x===b));render();
});
$('#year').onchange=()=>{fillFilters();render()};
$('#month').onchange=render;
$('#jump').onchange=e=>{
  const d=e.target.value;if(!d)return;
  if(!catalog.includes(d))return toast('No puzzle for that date in the catalog.');
  fillFilters(d.slice(0,4),d.slice(5,7));render();
  $('#list').children[shown().indexOf(d)+1].scrollIntoView({block:'center'});
};
addEventListener('online',render);addEventListener('offline',render);

/* Game */
let P,id,G,marks,words,lookup,cur,dir,time,done,paused,els;
const decode=s=>{const t=document.createElement('textarea');t.innerHTML=s;return t.value};
const block=i=>P.grid[i]==='.';
function build(){
  const {rows,cols}=P.size;words={across:[],down:[]};lookup={across:[],down:[]};
  for(const d of ['across','down']){
    const clues={};
    for(const c of P.clues[d]){const m=decode(c).match(/^(\d+)\.\s*(.*)$/s);if(m)clues[m[1]]=m[2]}
    const across=d==='across',step=across?1:cols;
    P.grid.forEach((v,i)=>{
      const pos=across?i%cols:Math.floor(i/cols),len=across?cols:rows;
      if(block(i)||(pos>0&&!block(i-step)))return;
      const cells=[];
      for(let k=0;pos+k<len&&!block(i+k*step);k++)cells.push(i+k*step);
      if(cells.length<2)return;
      cells.forEach(c=>lookup[d][c]=words[d].length);
      words[d].push({num:P.gridnums[i],cells,clue:clues[P.gridnums[i]]||''});
    });
  }
}
const word=()=>words[dir][lookup[dir][cur]];
const other=()=>dir==='across'?'down':'across';
function select(i,d=dir){cur=i;dir=d;if(lookup[dir][cur]===undefined)dir=other();paint()}
function paint(){
  const w=word();
  els.forEach((e,i)=>{if(block(i))return;
    e.lastChild.textContent=G[i];
    e.className='c'+(i===cur?' active':w?.cells.includes(i)?' word':'')+(marks[i]?' '+marks[i]:'');
  });
  $('#clue').textContent=w?`${w.num}${dir[0].toUpperCase()}: ${w.clue}`:'';
  if($('#board').classList.contains('zoom'))els[cur].scrollIntoView({block:'nearest',inline:'nearest'});
}
const fmt=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
function showTime(){$('#timer').textContent=(paused?'▶ ':'')+fmt(time)}
function save(){if(P)localStorage.setItem('xw:'+id,JSON.stringify({g:G,m:marks,t:time,done}))}
setInterval(()=>{if(P&&!paused&&!done&&!document.hidden&&!$('#dlg').open){time++;showTime();save()}},1000);
async function play(pid){
  const p=await getPuzzle(pid);if(!p)return toast('Offline copy is missing. Download it again.');
  P=p;id=pid;const s=load(id)||{};
  G=s.g||P.grid.map(()=>'');marks=s.m||[];time=s.t||0;done=!!s.done;paused=false;
  build();
  const grid=$('#grid');grid.style.setProperty('--n',P.size.cols);grid.style.gridTemplateColumns=`repeat(${P.size.cols},minmax(0,1fr))`;
  els=P.grid.map((v,i)=>{
    const e=document.createElement('div');e.className='c'+(block(i)?' block':'');
    if(!block(i)){
      if(P.gridnums[i]){const n=document.createElement('sup');n.textContent=P.gridnums[i];e.append(n)}
      e.append(document.createElement('b'));
      e.onclick=()=>select(i,i===cur?other():dir);
    }
    return e;
  });
  grid.replaceChildren(...els);
  $('#board').className='';$('#title').textContent=decode(P.title||id);
  $('#library').hidden=true;$('#game').hidden=false;
  save();showTime();select(words.across[0].cells[0],'across');
}
function jump(delta){
  const all=[...words.across.map(w=>['across',w]),...words.down.map(w=>['down',w])];
  const i=all.findIndex(([d,w])=>d===dir&&w===word());
  const [d,w]=all[(i+delta+all.length)%all.length];
  select(w.cells.find(c=>!G[c])??w.cells[0],d);
}
const right=i=>G[i]&&(G[i]===P.grid[i].toUpperCase()||G[i]===P.grid[i][0].toUpperCase());
function finish(){
  if(done)return;
  const open=P.grid.map((v,i)=>i).filter(i=>!block(i));
  if(open.every(right)){
    done=true;save();
    modal(`Solved in ${fmt(time)}`,[['Back to saved puzzles',()=>{home();$('[data-tab=saved]').click()}],['View grid',()=>{}]]);
  }else if(open.every(i=>G[i]))toast('The grid is full, but something is wrong.');
}
function type(k){
  if(paused)return;
  if(!done&&marks[cur]!=='rev'){G[cur]=k;delete marks[cur]}
  const c=word().cells,at=c.indexOf(cur),full=c.every(i=>G[i]);
  const next=c.slice(at+1).find(i=>!G[i])??c.find(i=>!G[i]);
  if(next!==undefined)select(next);else if(full&&at<c.length-1)select(c[at+1]);else jump(1);
  save();finish();
}
function erase(){
  if(paused||done)return;
  if(!G[cur]||marks[cur]==='rev'){const c=word().cells,at=c.indexOf(cur);if(at>0)cur=c[at-1]}
  if(marks[cur]!=='rev'){G[cur]='';delete marks[cur]}
  paint();save();
}
function modal(title,items){
  const d=$('#dlg'),h=document.createElement('h3');h.textContent=title;
  d.replaceChildren(h,...items.map(([label,fn])=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{d.close();fn()};return b}));
  d.showModal();
}
function apply(scope,reveal){
  const cells=scope==='square'?[cur]:scope==='word'?word().cells:P.grid.map((v,i)=>i).filter(i=>!block(i));
  for(const i of cells){
    if(reveal){if(!right(i)){G[i]=P.grid[i].toUpperCase();marks[i]='rev'}}
    else if(G[i]&&!right(i))marks[i]='bad';
  }
  paint();save();if(reveal)finish();
}
function togglePause(){paused=!paused;$('#board').classList.toggle('paused',paused);showTime()}
function tools(){
  const items=[];
  for(const [verb,r] of [['Check',false],['Reveal',true]])
    for(const s of ['square','word','puzzle'])items.push([`${verb} ${s}`,()=>apply(s,r)]);
  items.push(['Clear puzzle',()=>{if(confirm('Clear all letters and restart the timer?')){G=P.grid.map(()=>'');marks=[];time=0;done=false;showTime();paint();save()}}],
    [paused?'Resume timer':'Pause timer',togglePause],['Close',()=>{}]);
  modal('Tools',items);
}
function clueList(){
  const items=[];
  for(const d of ['across','down'])for(const w of words[d])items.push([`${w.num}${d[0].toUpperCase()}: ${w.clue}`,()=>select(w.cells[0],d)]);
  modal('Clues',[['Close',()=>{}],...items]);
}
function home(){save();P=null;$('#game').hidden=true;$('#library').hidden=false;render()}
$('#back').onclick=home;$('#tools').onclick=tools;$('#timer').onclick=togglePause;
$('#zoom').onclick=()=>{$('#board').classList.toggle('zoom');paint()};
$('#prev').onclick=()=>jump(-1);$('#next').onclick=()=>jump(1);$('#clue').onclick=()=>select(cur,other());
['QWERTYUIOP','ASDFGHJKL','ZXCVBNM'].forEach((letters,n)=>{
  const r=document.createElement('div');r.className='row';
  const key=(t,fn,wide)=>{const b=document.createElement('button');b.textContent=t;b.onclick=fn;if(wide)b.className='wide';r.append(b)};
  if(n===2)key('Clues',clueList,true);
  [...letters].forEach(l=>key(l,()=>type(l)));
  if(n===2)key('⌫',erase,true);
  $('#keys').append(r);
});
addEventListener('keydown',e=>{
  if(!P||$('#dlg').open||e.ctrlKey||e.metaKey||e.altKey)return;
  if(/^[a-z]$/i.test(e.key))type(e.key.toUpperCase());
  else if(e.key==='Backspace')erase();
  else if(e.key==='Tab'){e.preventDefault();jump(e.shiftKey?-1:1)}
});

/* Theme and start */
function theme(t){document.documentElement.dataset.theme=t}
theme(localStorage.getItem('xw-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'));
$('#theme').onclick=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';theme(t);localStorage.setItem('xw-theme',t)};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js');
(async()=>{
  render();
  try{
    catalog=await db('meta','readonly',s=>s.get('catalog'))||[];
    saved=new Set(await db('puzzles','readonly',s=>s.getAllKeys()));
    navigator.storage?.persist?.();
  }catch{toast('This browser is blocking offline storage.')}
  fillFilters();render();
  if(!catalog.length&&navigator.onLine)refresh();
})();
