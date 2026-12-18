import { measurements } from '/measurements.js';
import { river } from '/river.js?v=49f02cb1';
import { viewer } from '/viewer.js?v=5cf9777a';
import { distortion } from '/brand/distortion.js?v=c4e3f921';

const $ = q=>document.querySelector(q);
const all = q=>[...document.querySelectorAll(q)];
const nav = $('#links'), menu=$('#menu'), tools=$('#platform'), choices=$('#platformLinks');
function platform(show) {
  tools.setAttribute('aria-expanded', show);
  choices.hidden=!show;
}
function mobile(show) {
  nav.classList.toggle('open', show);
  menu.setAttribute('aria-expanded',show);
  menu.querySelector('use').setAttribute('href',show?'#cross':'#bars');
  if(!show) platform(false);
}
tools.onclick = ()=>platform(choices.hidden);
menu.onclick = ()=>mobile(!nav.classList.contains('open'));
for(const event of ['focusin','click']) document.addEventListener(event,e=>{
  if (!e.target.closest('.group')) platform(false);
  if (!e.target.closest('header') || (event==='click' && e.target.closest('a'))) mobile(false);
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape') return;
  if(!choices.hidden){platform(false);tools.focus();}
  else if(nav.classList.contains('open')){mobile(false);menu.focus();}
});
matchMedia('(max-width: 915px)').addEventListener('change',()=>mobile(false));
const film=$('#film'), video=$('#video'), filmError=$('#film-error');
$('#watch').onclick=()=>{
  filmError.hidden=true;
  film.showModal();
  video.currentTime=0;
  video.play().catch(()=>{
    if(film.open && video.paused) filmError.hidden=false;
  });
};
video.onplaying=()=>{filmError.hidden=true;};
video.onerror=()=>{filmError.hidden=false;};
$('#closeFilm').onclick=()=>film.close();
film.onclose=()=>video.pause();
film.onclick=e=>{
  const r=film.getBoundingClientRect();
  if (e.target===film && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))film.close();
};

river($('.panorama'));
distortion($('.plate .digital-effect'), $('.panorama'), {zone:'sky'});
distortion($('.workflow-scene canvas'), $('.workflow-scene picture img'), {alignY:.18});
distortion($('.crossing canvas'), $('.crossing img'), {zone:'sky'});
distortion($('#research canvas'), $('#research img'), {alignX:0});

const art=$('#art img'), layer=$('#art .digital-effect');
const [compact,source]=all('#art source');
const replay=$('#replay'), trail=$('#trail');
const cases=[
  {
    name:'Straight lift', layout:'straight', query:'run=seed',
    caption:'Lifting the cube 5 cm higher reduced placement error from 22.7 cm to 0.9 cm.',
    wide:'/assets/stills/lift-wide.webp', square:'/assets/stills/lift.webp', alt:art.alt,
  },
  {
    name:'Diagonal transfer', layout:'diagonal', query:'layout=diagonal',
    caption:'Lowering the lift by 3 cm shortened the gripper’s path by 5.9 cm.',
    wide:'/assets/stills/transfer-wide.webp', square:'/assets/stills/transfer.webp',
    alt:'At the harbor, the muse reaches across the seawall to place the cube inside an engraved ring.',
  },
  {
    name:'Around the divider', layout:'bypass', query:'layout=bypass',
    caption:'Both detours cleared the divider. The left route was 1.3 cm shorter.',
    wide:'/assets/stills/detour-wide.webp', square:'/assets/stills/detour.webp',
    alt:'At a spring, the muse guides the cube around a carved partition along the edge of a lily pool.',
  },
];
let example=0, effect, projection, recordings, frames, request;
function stop(){
  cancelAnimationFrame(request);
  request=null;
  replay.querySelector('span').textContent='Play motion';
  replay.querySelector('use').setAttribute('href','#play');
}
function drawMotion(){
  stop();
  trail.style.visibility='hidden';
  const {name,layout,query,wide,square,alt}=cases[example];
  const record=recordings?.find(r=>r.layout===layout);
  const scene=path=>record?path.replace('/stills/','/motion/'):path;
  $('#practice').dataset.motion=layout;
  if(art.getAttribute('src')!==scene(wide)){
    effect?.dispose();
    effect=null;
    compact.srcset=record?square.replace('/stills/','/compact/'):square;
    source.srcset=scene(square);
    art.src=scene(wide);
    art.alt=alt;
  }
  effect??=distortion(layer,art);
  $('#motion-name').textContent=name;
  $('#motion-caption').textContent=cases[example].caption;
  const destination='/tour/?'+query;
  $('#scene-launch').href=destination;
  $('#launch').href=destination;
  replay.disabled=true;
  if(!record){
    $('#view').textContent=recordings?'Replay unavailable':(example+1)+' of '+cases.length;
    return;
  }
  $('#view').textContent=(example+1)+' / '+cases.length+' · '+record.wall+' cm divider';
  trail.setAttribute('aria-label',name+', recorded path at a '+record.wall+' cm divider');
  frames=record.frames;
  projection.load(record, record.wall, {layout,poster:true});
  art.decode().then(()=>{
    if(frames!==record.frames)return;
    trail.style.visibility='visible';
    replay.disabled=false;
  }).catch(()=>{
    if(frames===record.frames)$('#view').textContent='Replay unavailable';
  });
}
function step(n){example=(example+n+cases.length)%cases.length;drawMotion();}
$('#backMotion').onclick=()=>step(-1);
$('#nextMotion').onclick=()=>step(1);
$('.motion').addEventListener('keydown',e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1);}
});
replay.onclick=()=>{
  if(request!=null)return stop();
  replay.querySelector('span').textContent='Stop motion';
  replay.querySelector('use').setAttribute('href','#halt');
  projection.frame(frames[0]);
  const start=performance.now();
  function move(now){
    const t=Math.max(0,now-start)/40,i=Math.floor(t);
    if(i>=frames.length-1){projection.frame(frames.at(-1));stop();return;}
    const from=frames[i],to=frames[i+1];
    const interpolate=key=>from[key].map((v,n)=>v+(t-i)*(to[key][n]-v));
    projection.frame({block:interpolate('block'),grip:interpolate('grip')});
    request=requestAnimationFrame(move);
  }
  move(start);
};

// The compact website recordings use centimetres. The laboratory viewer uses metres.
const metres=point=>point.map(v=>v/100);
drawMotion();
const motionObserver=new IntersectionObserver(entries=>{
  if(!entries.some(entry=>entry.isIntersecting))return;
  motionObserver.disconnect();
  loadMotions();
},{rootMargin:'480px'});
motionObserver.observe($('#practice'));

async function loadMotions(){
  try{
    const response=await fetch('/results/motions.json');
    if(!response.ok)throw Error('Missing motion data');
    const data=await response.json();
    projection=viewer(trail);
    await projection.ready;
    recordings=data.map(({layout,wall,points,grips,target})=>{
      const goal=metres(target);
      const frames=points.map((p,i)=>({block:metres(p),grip:metres(grips[i]),target:goal}));
      return {layout,wall,frames};
    });
    drawMotion();
  }catch{
    recordings=[];
    trail.hidden=replay.hidden=true;
    $('#view').textContent='Replay unavailable';
  }
}

async function loadExperiments(){
  const buttons=all('[data-idea]');
  const panel=$('#comparison'), link=$('#report-link');
  try{
    const leads=await measurements('/api/research', '/scout/briefs.json');
    const experiments=buttons.map(button=>leads.find(lead=>lead.id===button.dataset.idea));
    if(experiments.some(lead=>lead?.report.trials.length!==4))throw Error();
    function select(index){
      const {id,title,report,source}=experiments[index];
      buttons.forEach((button,n)=>button.setAttribute('aria-pressed',n===index));
      panel.querySelector('h3').textContent=buttons[index].dataset.question;
      const heights=report.trials.map(({wall_cm})=>
        `<th scope="col"><i style="height:${wall_cm*2}px"></i>${wall_cm.toFixed(1)}</th>`).join('');
      panel.querySelector('thead').innerHTML=`<tr><th scope="col">Height (cm)</th>${heights}<th scope="col">Clean</th></tr>`;
      panel.querySelector('tbody').innerHTML=['baseline','candidate'].map(key=>{
        const cells=report.trials.map(pair=>pair[key].clean
          ? '<td class="clean" aria-label="Clean">✓</td>'
          : '<td class="miss" aria-label="Contact or miss">×</td>').join('');
        return `<tr><th scope="row"></th>${cells}<td>${report[key].clean} / 4</td></tr>`;
      }).join('');
      panel.querySelectorAll('tbody th').forEach((cell,n)=>{
        cell.textContent=(n===0?report.baseline:report.candidate).name;
      });
      link.href='/scout/?trials=1#'+id;
      for(const role of all('.team a'))role.href='/scout/?role='+role.dataset.role+'#'+id;
      link.querySelector('span').textContent='View all eight trials';
      const paper=$('#idea-source');
      paper.href=source;
      paper.querySelector('span').textContent='Source · '+title;
      paper.hidden=false;
    }
    buttons.forEach((button,n)=>button.onclick=()=>select(n));
    select(0);
    $('.findings .tabs').hidden=panel.hidden=false;
  }catch{
    link.querySelector('span').textContent='View experiment reports';
  }
}
loadExperiments();

const record=$('#record');
let job;
function showRecord(key){
  all('[data-record]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.record===key));
  if(!job)return;
  const {request,result,receipt}=job;
  if(key==='request'){
    record.innerHTML='<h3>Simulation request</h3><pre></pre><p>The request specifies the divider height in millimeters. The simulator uses seed 107 to set the starting position and target for the final test.</p>';
    record.querySelector('pre').textContent=JSON.stringify(request,null,2);
    return;
  }
  if(key==='receipt'){
    record.innerHTML=`<h3>Simulated transaction</h3>
      <dl><div><dt>Booking</dt><dd>1 RUN · ${receipt.trials} trials</dd></div>
      <div><dt>Credits burned</dt><dd>1 RUN</dd></div>
      <div><dt>Simulated supply</dt><dd>${Number(receipt.supplyBefore)} → ${Number(receipt.supplyAfter)} RUN</dd></div></dl>
      <p>The pilot used one RUN test credit in a local ERC-20 simulation (chain 31337). No real funds changed hands.</p>`;
    return;
  }
  const lifts=new Map();
  for(const trial of result.trials){
    if(!lifts.has(trial.option))lifts.set(trial.option,[]);
    lifts.get(trial.option).push(trial);
  }
  const rows=[...lifts.values()].map(pair=>{
    const [a,b]=pair.sort((x,y)=>x.seed-y.seed);
    const travel=(a.path_cm+b.path_cm)/2;
    const chosen=a.option===result.winner;
    return `<tr${chosen?' class="chosen"':''}><th scope="row">${a.carry_cm.toFixed(3)}${chosen?' ✓':''}</th>
      <td>${a.final_error_cm.toFixed(3)}</td><td>${b.final_error_cm.toFixed(3)}</td><td>${travel.toFixed(2)}</td></tr>`;
  }).join('');
  record.innerHTML=`<table aria-label="Four lifts, placement errors at two starts and mean gripper travel, in centimeters">
    <thead><tr><th>Lift</th><th>Error A</th><th>Error B</th><th>Travel</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p>All four lifts cleared the divider from both starting positions (A and B). The selected lift (✓) had the shortest average gripper path. All distances are in centimeters.</p>`;
}
async function loadRecord(){
  try{
    const response=await fetch('/results/rehearsal.json');
    if(!response.ok)throw Error();
    job=await response.json();
    showRecord($('[data-record][aria-pressed=true]').dataset.record);
  }catch{
    all('[data-record]').forEach(b=>b.disabled=true);
    record.textContent='Trial results are unavailable. Download the data below to review the recorded trials.';
  }
}
all('[data-record]').forEach(b=>b.onclick=()=>showRecord(b.dataset.record));
loadRecord();

const outcomes={
  search:{shares:{Operator:85,Burn:15},note:'The simulation allocates 85% of the test credit to the operator and burns the remaining 15%. Payment depends on a complete report, regardless of which method performs better.'},
  reuse:{shares:{Operator:75,Contributor:10,Burn:15},note:'Each eligible booking would cover eight trials. The operator would receive 75% of the credit and the contributor 10%. The network would burn the remaining 15%. Contributors would earn no fee for using their own skills.'},
  timeout:{shares:{Refund:100},note:'If the trials remain incomplete at the deadline, the simulation requests a full refund of the test credit.'},
};
function payment(key){
  all('[data-outcome]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.outcome===key));
  const {shares,note}=outcomes[key];
  $('#reuse-example').hidden=key!=='reuse';
  const count=key==='reuse'?Number($('#reuses').value):1;
  $('#reuse-count').textContent=count;
  const amounts=Object.entries(shares);
  $('.shares').innerHTML=amounts.map(([name,value])=>`<i class="${name}" style="width:${count?value:0}%"></i>`).join('');
  $('#payment dl').innerHTML=amounts.map(([name,value])=>
    `<div><dt><i class="${name}"></i>${name}</dt><dd>${(value*count/100).toFixed(2)} ${value*count===100?'credit':'credits'}</dd></div>`).join('');
  $('#payment p').textContent=count?note:'No credits would change hands or leave circulation.';
  $('#payment-note').textContent=key==='reuse'?'Proposed allocation · No real funds':'Test credits · No real funds';
}
all('[data-outcome]').forEach(b=>b.onclick=()=>payment(b.dataset.outcome));
$('#reuses').oninput=()=>payment('reuse');
payment('search');

// Counts and clean-path means are computed by the same code in both the
// static export and the simulator service.
const sets={
  stress:{title:'New heights',file:'stress.csv',
    labels:{empirical:'Fitted 3.25 cm',learned:'Learned lift',extra_quarter:'Fixed 3.5 cm',fixed_margin:'Fixed 4.5 cm'},
    note:'All four strategies completed every placement cleanly. The fitted rule shortened the gripper’s path by an average of 0.38 cm per placement compared with the learned lift.'},
  bypass:{title:'Detours',file:'bypass_trials.csv',
    labels:{near_end:'Nearest edge',search:'Agent detour',over:'Lift over the top',replay_x:'Replay route',high:'Fixed 28 cm'},
    note:'Going around the divider reduced travel by 26.9% compared with lifting over it. Choosing the nearest edge produced nearly the same average path length as the agent’s route search.'},
  holdout:{title:'Lift model',file:'holdout.csv',
    labels:{learned:'Learned lift',geometry:'Fixed 4.5 cm',fixed_high:'Fixed 28 cm',tight_geometry:'Fixed 3 cm',uncorrected:'First model',replay:'Direct replay'},
    note:'The calibrated model and two fixed rules completed all 48 placements cleanly. Replaying the original motion succeeded in 24.'}
};
const plot=$('#plot');
let current='stress', results;
function show(key){
  current=key;
  const test=sets[key];
  all('[data-set]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.set===key));
  $('#raw').href='/results/'+test.file;
  if(!results)return;
  const rows=Object.entries(test.labels).map(([m,name])=>({name,...results[key][m]}));
  const max=Math.max(...rows.map(r=>Number(r.avg_clean_path_cm)));
  const body=rows.map(({name,clean,count,avg_clean_path_cm:d})=>
    `<tr><th scope="row">${name}</th><td>${clean} / ${count}</td>
    <td><div class="length">${d==null?'—':`<i style="--pct:${100*d/max}%"></i><span>${d.toFixed(2)}</span>`}</div></td></tr>`).join('');
  plot.innerHTML=`<table aria-label="${test.title}"><thead><tr><th>Strategy</th><th>Clean runs</th><th>Mean path (cm)</th></tr></thead><tbody>${body}</tbody></table><p>${test.note} We calculate average path length using only clean runs.</p>`;
  $('#countLabel').textContent=rows[0].count+' placements';
}
async function loadResults(){
  try{
    results=await measurements('/api/benchmarks', '/api/benchmarks.json');
    show(current);
  }catch{
    plot.innerHTML='<p>Results are unavailable. Try again or download the trial data below.</p><button class="inline">Reload results</button>';
    plot.querySelector('button').onclick=loadResults;
  }
}
all('[data-set]').forEach(b=>b.onclick=()=>show(b.dataset.set));
loadResults();
