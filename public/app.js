/* ======================= SIGN-UP PHASE ======================= */
const API = {
  async get(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
    return res.json();
  },
  async post(path, body = {}) {
    const res = await fetch(path, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
    return res.json();
  }
};

const live = {
  circle: null,
  me: null,
  matchTrace: [],
  apiReady: false,
  currentLiveAsk: null,
  lastMatches: null
};

const state = {causes:new Set(), amount:300, risk:'med', help:new Set(), loc:'berlin'};
let step = 0, currentFounder = 0, PHASE = 'signup';

const CAUSES = ['Climate resilience','Mental health','Immigrant founders','European AI in Europe','Clean energy','Elder care','Education','Food & farming'];
const HELP = ['Product feedback','Marketing','Intros & network','Mentoring','Be a pilot user','Time at events'];
const ASK_PRESETS = [
  'Need a Kreuzberg building manager for 6 rooftop pilots this summer.',
  'Find a Steuerberater who understands SaaS GmbHs and therapist payouts.',
  'Who has won an IBB or Berlin Partner grant and can do a 15-minute call?',
  'Need two Neukölln flat rooftops willing to host a monitored summer pilot.',
  'Arabic-speaking newcomer community groups for a therapy access pilot in Wedding.',
  'Need a Charité or hospital procurement contact for a clinical validation pilot.',
  'Looking for a school procurement intro for a climate workshop in Berlin.',
  'Need an intro to BVG or DB for a mobility data pilot.'
];

const STARTUPS = [
  {id:'startup_kuhl', name:'Kühl', color:'#3F7355', one:'Turns Berlin rooftops into cooling green roofs', causes:['Climate resilience','Clean energy'], needs:['Marketing','Be a pilot user'], risk:'med', loc:'berlin', immigrant:true, urgent:true,
   traction:[['38','pilot roofs'],['€11k','monthly revenue'],['4.8★','tenant rating']],
   fund:[['Pilot rollouts',45,'#3F7355'],['Hiring',30,'#B5832A'],['Materials R&D',25,'#E2502E']],
   raise:1500000, raised:1100000, ticket:100, mission:'Berlin loses weeks to heatwaves every summer. Kühl retrofits flat rooftops into living green roofs that cool the building below — cutting indoor temperatures by up to 6°C without air-con.'},
  {id:'startup_nessa', name:'Nessa', color:'#E2502E', one:'Multilingual therapy matching for newcomers', causes:['Mental health','Immigrant founders'], needs:['Product feedback','Intros & network'], risk:'med', loc:'berlin', immigrant:true, urgent:false,
   traction:[['1,900','people matched'],['7','languages'],['12 wk','wait cut to 5d']],
   fund:[['Therapist network',40,'#E2502E'],['Product',35,'#3F7355'],['Compliance',25,'#B5832A']],
   raise:900000, raised:410000, ticket:100, mission:'Newcomers wait months for therapy in a language they trust. Nessa matches people to vetted multilingual therapists in days, starting with Berlin\'s Arabic, Turkish and Ukrainian communities.'},
  {id:'startup_veo', name:'Veo', color:'#B5832A', one:'On-device AI for energy grids, built in Berlin', causes:['European AI in Europe','Clean energy'], needs:['Marketing','Mentoring'], risk:'high', loc:'berlin', immigrant:false, urgent:true,
   traction:[['3','utility pilots'],['18%','grid loss cut'],['EU','data stays home']],
   fund:[['Engineering',50,'#B5832A'],['Pilots',30,'#3F7355'],['Go-to-market',20,'#E2502E']],
   raise:2500000, raised:1400000, ticket:250, mission:'Europe\'s grid AI shouldn\'t run on someone else\'s cloud. Veo builds on-device models that balance local energy grids in real time — keeping the data, and the company, in Europe.'}
];
let matched = [];

const PERSON_META = {
  person_lena: {ini:'L', col:'var(--heart)', name:'You (Lena)', role:'you', label:'You'},
  person_markus: {ini:'M', col:'var(--gold)', name:'Markus', role:'angel', label:'Angel'},
  person_sofia: {ini:'S', col:'var(--heart)', name:'Sofia', role:'citizen', label:'Citizen'},
  person_petra: {ini:'P', col:'var(--gold)', name:'Petra', role:'family', label:'Family biz'},
  person_amira: {ini:'A', col:'var(--sage)', name:'Amira', role:'founder', label:'Founder'},
  person_jonas: {ini:'J', col:'var(--heart)', name:'Jonas', role:'citizen', label:'Citizen'},
  person_samira: {ini:'S', col:'var(--heart)', name:'Samira', role:'citizen', label:'Citizen'}
};

function chip(text, cls=''){const d=document.createElement('div'); d.className='chip '+cls; d.textContent=text; return d;}
function escapeHtml(value){
  return String(value).replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

function renderTrace(lines){
  const trace = document.getElementById('routing-trace');
  if (!trace) return;
  const safeLines = lines.length ? lines : ['Waiting for an ask.'];
  trace.innerHTML = '<div class="lbl">Live trace</div>' + safeLines.map(line => `<div class="line">${escapeHtml(line)}</div>`).join('');
}

function buildIntent(){
  const c=document.getElementById('causes'); CAUSES.forEach(x=>{const el=chip(x); el.onclick=()=>{el.classList.toggle('sel'); state.causes.has(x)?state.causes.delete(x):state.causes.add(x); validate();}; if(['Climate resilience','Immigrant founders','European AI in Europe'].includes(x)){el.classList.add('sel'); state.causes.add(x);} c.appendChild(el);});
  const a=document.getElementById('amounts'); [[100,'one-off'],[300,'one-off'],[500,'one-off'],[1000,'one-off'],['•••','custom']].forEach(([v,s])=>{const el=document.createElement('div'); el.className='amt'; el.innerHTML=(typeof v==='number'?'€'+v.toLocaleString('en-US'):v)+'<small>'+s+'</small>'; if(v===300)el.classList.add('sel'); el.onclick=()=>{document.querySelectorAll('#amounts .amt').forEach(z=>z.classList.remove('sel')); el.classList.add('sel'); if(typeof v==='number')state.amount=v;}; a.appendChild(el);});
  document.querySelectorAll('#risk button').forEach(b=>{if(b.dataset.v==='med')b.classList.add('sel'); b.onclick=()=>{document.querySelectorAll('#risk button').forEach(z=>z.classList.remove('sel')); b.classList.add('sel'); state.risk=b.dataset.v;};});
  const h=document.getElementById('help'); HELP.forEach(x=>{const el=chip(x,'sage'); el.onclick=()=>{el.classList.toggle('sel'); state.help.has(x)?state.help.delete(x):state.help.add(x); validate();}; if(x==='Marketing'){el.classList.add('sel'); state.help.add(x);} h.appendChild(el);});
  document.querySelectorAll('#loc button').forEach(b=>{if(b.dataset.v==='berlin')b.classList.add('sel'); b.onclick=()=>{document.querySelectorAll('#loc button').forEach(z=>z.classList.remove('sel')); b.classList.add('sel'); state.loc=b.dataset.v;};});
}

function scoreFor(s){
  let sc=0, reasons=[];
  const causeHits=s.causes.filter(c=>state.causes.has(c));
  if(causeHits.length){sc+=35*Math.min(1,causeHits.length/1.2); reasons.push('you care about '+causeHits[0].toLowerCase());}
  const helpHits=s.needs.filter(n=>state.help.has(n));
  if(helpHits.length){sc+=22; reasons.push('they need your '+helpHits[0].toLowerCase().replace('be a ',''));}
  const riskFit = s.risk===state.risk ? 20 : (Math.abs(['low','med','high'].indexOf(s.risk)-['low','med','high'].indexOf(state.risk))===1?11:3);
  sc+=riskFit; if(riskFit>=11) reasons.push('it fits your '+({low:'steady',med:'balanced',high:'bold'}[state.risk])+' risk style');
  if(s.loc===state.loc || state.loc!=='berlin'){sc+=10; if(s.loc==='berlin'&&state.loc==='berlin')reasons.push('the founder is right here in Berlin');}
  if(s.immigrant && state.causes.has('Immigrant founders')){sc+=8; reasons.push('it\'s led by an immigrant founder');}
  if(s.urgent){sc+=5;}
  sc=Math.min(98, Math.round(sc+44));
  return {sc, reasons};
}

function buildMatches(){
  matched = STARTUPS.map((s,i)=>({...s,i,...scoreFor(s)})).sort((a,b)=>b.sc-a.sc);
  renderMatchedList();
}

function renderMatchedList(){
  const list=document.getElementById('matchlist'); list.innerHTML='';
  matched.forEach((s)=>{
    const card=document.createElement('div'); card.className='card tap';
    const why = s.reasons.slice(0,3); const last=why.pop();
    const reasonText = why.length? why.join(', ')+' and '+last : last;
    card.innerHTML=`
      <div class="head">
        <div class="logo" style="background:${s.color}">${s.name[0]}</div>
        <div style="flex:1"><div class="name">${s.name}</div><div class="one">${s.one}</div></div>
        <div class="match"><b>${s.sc}%</b><small>match</small></div>
      </div>
      <div class="bar"><i data-w="${s.sc}"></i></div>
      <div class="why"><b>Why you:</b> matched because ${reasonText}.</div>
      <div class="tags">${s.causes.map(c=>`<span class="tag green">${c}</span>`).join('')}${s.immigrant?'<span class="tag">Immigrant founder</span>':''}<span class="tag">${({low:'Steady',med:'Balanced',high:'Bold'}[s.risk])} risk</span></div>`;
    card.onclick=()=>openFounder(s.i);
    list.appendChild(card);
  });
  setTimeout(()=>document.querySelectorAll('#matchlist .bar i').forEach(b=>b.style.width=b.dataset.w+'%'),120);
  document.getElementById('match-head').textContent = matched[0].name+' is your closest match — and 2 more.';
}

function buildMatchesFromApi(apiMatches){
  matched = apiMatches.map(({startup, score, reasons})=>{
    const localIndex = STARTUPS.findIndex(s=>s.id===startup.id || s.name===startup.name);
    const local = localIndex >= 0 ? STARTUPS[localIndex] : STARTUPS[0];
    return {
      ...local,
      i: localIndex >= 0 ? localIndex : 0,
      sc: score,
      reasons: reasons && reasons.length ? reasons : scoreFor(local).reasons
    };
  }).sort((a,b)=>b.sc-a.sc);
  renderMatchedList();
}

function openFounder(i){
  currentFounder=i; const s=STARTUPS[i];
  const pct=Math.round(s.raised/s.raise*100);
  document.getElementById('founder').innerHTML=`
    <div class="head" style="display:flex;align-items:center;gap:12px">
      <div class="logo" style="width:50px;height:50px;border-radius:15px;font-size:22px;background:${s.color}">${s.name[0]}</div>
      <div><div class="name" style="font-size:21px">${s.name}</div><div class="one">${s.one}</div></div>
    </div>
    <p class="lede" style="font-size:14.5px">${s.mission}</p>
    <div class="stat-row">${s.traction.map(t=>`<div class="stat"><b>${t[0]}</b><small>${t[1]}</small></div>`).join('')}</div>
    <div class="block"><h3>Use of funds</h3>
      <div class="fund">${s.fund.map(f=>`<span style="width:${f[1]}%;background:${f[2]}"></span>`).join('')}</div>
      <div class="legend">${s.fund.map(f=>`<span><i style="background:${f[2]}"></i>${f[0]} ${f[1]}%</span>`).join('')}</div></div>
    <div class="block"><h3>What they need from you</h3>
      <div class="tags">${s.needs.map(n=>`<span class="tag green">${n}</span>`).join('')}<span class="tag">Min ticket €${s.ticket}</span></div></div>
    <div class="block"><h3>This round</h3>
      <div class="progress-meta"><span>${eur(s.raised)} of ${eur(s.raise)}</span><span>${pct}% there</span></div>
      <div class="bar" style="height:8px"><i style="width:${pct}%"></i></div></div>`;
  setTimeout(()=>{const b=document.querySelector('#founder .bar i'); if(b){const w=b.style.width;b.style.width='0';requestAnimationFrame(()=>b.style.width=w);}},60);
  setStep(3);
}

function eur(n){ if(n>=1000000){const m=n/1000000; return '€'+(Number.isInteger(m)?m:m.toFixed(1))+'M';} if(n>=1000){return '€'+Math.round(n/1000)+'k';} return '€'+n; }
function roundTiers(target){
  return [
    {amt:Math.round(target*0.10), color:'var(--heart)'},
    {amt:Math.round(target*0.23), color:'var(--gold)'},
    {amt:Math.round(target*0.27), color:'var(--sage)'},
    {amt:Math.round(target*0.40), color:'var(--ink)'},
  ];
}

function buildCircle(){
  const s=STARTUPS[currentFounder];
  const tiers=roundTiers(s.raise);
  const citizensN=Math.round(tiers[0].amt/300);
  const angelsN=Math.max(1,Math.round(tiers[1].amt/25000));
  const counts=[citizensN+' citizens', angelsN+' angels', '2 family businesses', '1 lead investor'];
  document.getElementById('pledge-amt').textContent='€'+state.amount.toLocaleString('en-US');
  document.getElementById('circle-head').textContent='Back '+s.name+' alongside '+citizensN+' citizens, '+angelsN+' angels and 2 family businesses.';
  document.getElementById('round-bar').innerHTML=tiers.map(t=>`<span style="width:${t.amt/s.raise*100}%;background:${t.color}"></span>`).join('');
  document.getElementById('round-legend').innerHTML=tiers.map((t,i)=>`<span><i style="background:${t.color}"></i>${counts[i]} · ${eur(t.amt)}${i===0?' (incl. you)':''}</span>`).join('');
  document.getElementById('round-you').innerHTML=`<b>You:</b> €${state.amount.toLocaleString('en-US')} one-off · 1 of ${citizensN} citizens · part of the ${eur(tiers[0].amt)} civic base that anchors this round.`;
  updateSignal();
}
function updateSignal(){
  const s=STARTUPS[currentFounder];
  const pct=Math.round(s.raised/s.raise*100);
  document.getElementById('sig-amt').textContent=eur(s.raised);
  document.getElementById('sig-goal').textContent=eur(s.raise);
  setTimeout(()=>document.getElementById('sig-bar').style.width=pct+'%',150);
  const citizensN=Math.round(roundTiers(s.raise)[0].amt/300);
  const help=document.getElementById('sw-help').classList.contains('on');
  document.getElementById('sig-yours').textContent='Your €'+state.amount.toLocaleString('en-US')+' ticket joins '+citizensN+' citizens'+(help?' + your marketing skill':'')+' in the civic layer.';
}
function buildDone(){
  const s=STARTUPS[currentFounder];
  const citizensN=Math.round(roundTiers(s.raise)[0].amt/300);
  document.getElementById('r-name').textContent=s.name;
  document.getElementById('r-amt').textContent='€'+state.amount.toLocaleString('en-US')+' · one-off';
  document.getElementById('r-help').textContent=document.getElementById('sw-help').classList.contains('on')?'Marketing':'—';
  document.getElementById('r-count').textContent=citizensN+' citizens this round';
}

const CTAS=['Start signup flow','See my matches','Open closest match','Join this funding circle','Confirm my interest','Enter your circle'];
const NOTES=['','','','','No money moves today — this confirms your interest.',''];
const STEPNAMES=['Welcome','Your intent','Your matches','Funding card','Funding circle','You\'re in'];

function setStep(n){
  step=n;
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById('screen-'+n).classList.add('active');
  document.getElementById('scroll').scrollTop=0;
  document.getElementById('stepname').textContent=STEPNAMES[n];
  document.querySelectorAll('.steps i').forEach((b,idx)=>{b.classList.remove('on','done'); const s=idx+1; if(s<n)b.classList.add('done'); else if(s===n)b.classList.add('on');});
  const cta=document.getElementById('cta'), cta2=document.getElementById('cta2');
  cta.style.display='block'; cta.className='btn'; cta.textContent=CTAS[n]; cta.disabled=(n===1&&!validOK());
  if(n===0){
    cta2.style.display='block';
    cta2.textContent='Open Kühl Kiez view';
  }else if(n===5){
    cta2.style.display='block';
    cta2.textContent='Start over';
  }else{
    cta2.style.display='none';
  }
  document.getElementById('note').textContent=NOTES[n]||'';
  const sc=document.getElementById('screen-'+n).querySelector('.stagger'); if(sc){sc.style.animation='none';void sc.offsetWidth;sc.style.animation='';}
}
function go(n){setStep(n);}
function validOK(){return state.causes.size>0;}
function validate(){if(step===1)document.getElementById('cta').disabled=!validOK();}
function restart(){location.reload();}
function secondary(){
  if(PHASE==='signup' && step===0){
    currentFounder=0;
    enterApp();
    show('circle');
    return;
  }
  restart();
}

/* ======================= HAND-OFF ======================= */
function enterApp(){
  PHASE='app';
  document.getElementById('bar-signup').style.display='none';
  document.getElementById('bar-app').style.display='flex';
  document.getElementById('app-ctx-name').textContent = STARTUPS[currentFounder].name;
  document.getElementById('cta2').style.display='none';
  document.getElementById('tagline').textContent='KiezKapital · inside the Kiez';
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  show('circle');
}

/* ======================= APP PHASE ======================= */
const TABS=['circle','board','you'];
let lastTab='circle';

const ASKS = [
  {logo:'K', color:'var(--sage)', name:'Kühl', by:'Amira · founder · posted 2h ago', kind:'Intro',
   body:'"A warm intro to a building-management firm in Kreuzberg, so we can pitch them 6 pilot rooftops this summer. Cold emails are going nowhere."',
   tags:['Climate resilience','Kreuzberg','By Fri'], found:'3 members of this circle can help — and here\'s exactly why.',
   you:true,
   people:[
     {ini:'L', col:'var(--heart)', name:'You (Lena)', role:'you', label:'You', why:'Know a building manager in Kreuzberg — your cousin Tobias, near Görlitzer Park.', src:'chat', srctx:'circle chat · Tue', fit:'97'},
     {ini:'M', col:'var(--gold)', name:'Markus', role:'angel', label:'Angel', why:'Spent 8 years in Berlin proptech; offered facilities-firm intros earlier in the chat.', src:'profile', srctx:'profile + chat', fit:'88'},
     {ini:'S', col:'var(--heart)', name:'Sofia', role:'citizen', label:'Citizen', why:'Lives in Neukölln, chose "Intros & network" as how she wants to help.', src:'profile', srctx:'intent profile', fit:'71'},
   ]},
  {logo:'N', color:'var(--heart)', name:'Nessa', by:'Yusuf · founder · posted 1d ago', kind:'Know-how',
   body:'"A Steuerberater who actually understands SaaS GmbHs and cross-border therapist payouts. We keep getting generic advice."',
   tags:['Mental health','Finance ops','This month'], found:'2 members know someone for this.', you:false,
   people:[
     {ini:'P', col:'var(--gold)', name:'Petra', role:'family', label:'Family biz', why:'Runs a Mittelstand firm; mentioned "our Steuerberater is great with SaaS" in the April circle.', src:'chat', srctx:'circle chat · Apr', fit:'90'},
     {ini:'J', col:'var(--heart)', name:'Jonas', role:'citizen', label:'Citizen', why:'Works in fintech ops, offered "Product feedback" and finance help on joining.', src:'profile', srctx:'intent profile', fit:'74'},
   ]},
  {logo:'V', color:'var(--gold)', name:'Veo', by:'Dani · founder · posted 2d ago', kind:'15-min call',
   body:'"Anyone who has actually won an IBB or Berlin Partner grant — what got you through the application? 15 minutes would save us weeks."',
   tags:['European AI','Grants','Anytime'], found:'4 members have been here before.', you:false,
   people:[
     {ini:'M', col:'var(--gold)', name:'Markus', role:'angel', label:'Angel', why:'Has sat on an IBB review panel; flagged grant know-how in his profile.', src:'profile', srctx:'intent profile', fit:'93'},
     {ini:'A', col:'var(--sage)', name:'Amira', role:'founder', label:'Founder', why:'Won a Berlin Partner grant for Kühl last year — solved a near-identical ask before.', src:'past', srctx:'past ask · solved', fit:'85'},
     {ini:'S', col:'var(--heart)', name:'Sofia', role:'citizen', label:'Citizen', why:'Used to work in a Berlin startup-grants office.', src:'chat', srctx:'circle chat · Mar', fit:'80'},
   ]},
  {logo:'K', color:'var(--sage)', name:'Kühl', by:'Amira · founder · posted 3d ago', kind:'Pilot user',
   body:'"2 flat rooftops in Neukölln willing to be summer pilots — we cover the full install and monitoring."',
   tags:['Climate resilience','Neukölln','Summer'], found:'1 member can open a door here.', you:false,
   people:[
     {ini:'P', col:'var(--gold)', name:'Petra', role:'family', label:'Family biz', why:'Family firm owns two commercial roofs in Neukölln — mentioned wanting to "do something green".', src:'chat', srctx:'circle chat · May', fit:'95'},
   ]},
];
let currentAsk=0;

const SRC_ICON={
  chat:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  profile:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="3.2"/><path d="M5 20c0-3 3-4.5 7-4.5s7 1.5 7 4.5"/></svg>',
  past:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>'
};
function roleHtml(p){ return `<span class="role ${p.role}">${p.label}</span>`; }

function metaFromPerson(person){
  const role = person.role === 'angel' ? 'angel' : person.role === 'family' ? 'family' : person.role === 'founder' ? 'founder' : 'citizen';
  return {
    ini: (person.name || '?')[0],
    col: role === 'angel' ? 'var(--gold)' : role === 'family' ? 'var(--sage)' : role === 'founder' ? 'var(--ink)' : 'var(--heart)',
    name: person.id === 'person_lena' ? 'You (Lena)' : person.name,
    role: person.id === 'person_lena' ? 'you' : role,
    label: person.id === 'person_lena' ? 'You' : role === 'family' ? 'Family biz' : role[0].toUpperCase() + role.slice(1)
  };
}

function mergePeopleMeta(people){
  (people || []).forEach(person => {
    PERSON_META[person.id] = metaFromPerson(person);
  });
}

function show(view){
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById('v-'+view).classList.add('active');
  document.getElementById('scroll').scrollTop=0;
  const isTab=TABS.includes(view);
  document.getElementById('tabbar').style.display = isTab?'flex':'none';
  document.getElementById('actionbar').style.display = isTab?'none':'block';
  document.getElementById('cta2').style.display='none';
  if(isTab){
    lastTab=view;
    document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('on', t.dataset.v===view));
    if(view==='you') setTimeout(()=>{const b=document.getElementById('ladder-bar'); if(b)b.style.width='60%';},200);
  } else {
    const cta=document.getElementById('cta'), note=document.getElementById('note');
    if(view==='ask'){ const a=ASKS[currentAsk];
      cta.textContent=a.you?'Help with this ask':'See how matching works'; cta.className='btn'+(a.you?'':' sage');
      note.textContent=a.you?'You\'re match #1 on this ask.':'You\'re not matched here — only the right people get tapped.';
    } else if(view==='respond'){ cta.textContent='Confirm: I\'ll make the intro'; cta.className='btn'; note.textContent='No money moves. This logs a Kiez assist and notifies Amira.';
    } else if(view==='done'){ cta.textContent='Back to my circle'; cta.className='btn sage'; note.textContent=''; }
  }
  const sc=document.getElementById('v-'+view).querySelector('.stagger'); if(sc){sc.style.animation='none';void sc.offsetWidth;sc.style.animation='';}
}

function openAsk(i){
  currentAsk=i; const a=ASKS[i];
  live.currentLiveAsk = null;
  document.getElementById('ask-logo').textContent=a.logo;
  document.getElementById('ask-logo').style.background=a.color;
  document.getElementById('ask-name').textContent=a.name;
  document.getElementById('ask-by').textContent=a.by;
  document.getElementById('ask-kind').textContent=a.kind;
  document.getElementById('ask-body').textContent=a.body;
  document.getElementById('ask-found').textContent=a.found;
  document.getElementById('ask-evidence-copy').textContent='Matched from intent profiles and knowledge shared in circle chats. Sources shown for trust.';
  document.getElementById('ask-tags').innerHTML=a.tags.map(t=>`<span class="tag">${t}</span>`).join('');
  document.getElementById('ask-people').innerHTML=a.people.map((p, index)=>`
    <div class="person match-card">
      <span class="rank">#${index + 1}</span>
      <span class="av" style="background:${p.col}">${p.ini}</span>
      <div class="meta">
        <div class="topline"><span class="name" style="font-size:14.5px">${p.name}</span>${roleHtml(p)}</div>
        <div class="why">${p.why}</div>
        <span class="src ${p.src}">${SRC_ICON[p.src]}${p.srctx}</span>
      </div>
      <div class="fit"><b>${p.fit}%</b><small>fit</small></div>
    </div>`).join('');
  renderWhyNotMe(a.people);
  show('ask');
}

function sourceView(source){
  if(source==='circle_chat') return {cls:'chat', label:'circle chat'};
  if(source==='past_ask') return {cls:'past', label:'past ask'};
  return {cls:'profile', label:'profile'};
}

function matchRows(matches, people=[]){
  mergePeopleMeta(people);
  return matches.map((match, index)=>{
    const meta = PERSON_META[match.personId] || {ini:'?', col:'var(--ink)', name:match.personId, role:'citizen', label:'Member'};
    const reason = (Array.isArray(match.reasons) && match.reasons[0]) || {text:'Relevant knowledge found for this ask.', source:'profile', sourceRef:match.personId};
    const src = sourceView(reason.source);
    return `
      <div class="person match-card">
        <span class="rank">#${index + 1}</span>
        <span class="av" style="background:${meta.col}">${meta.ini}</span>
        <div class="meta">
          <div class="topline"><span class="name" style="font-size:14.5px">${escapeHtml(meta.name)}</span>${roleHtml(meta)}</div>
          <div class="why">${escapeHtml(reason.text)}</div>
          <span class="src ${src.cls}">${SRC_ICON[src.cls]}${escapeHtml(src.label)} · ${escapeHtml(reason.sourceRef)}</span>
        </div>
        <div class="fit"><b>${match.score}%</b><small>fit</small></div>
      </div>`;
  }).join('');
}

function renderApiMatches(matches, people=[]){
  const rows = matchRows(matches, people);
  document.getElementById('ask-people').innerHTML = rows || '<div class="tiny" style="padding:14px 0">No grounded matches yet.</div>';
  renderWhyNotMe(matches);
  live.lastMatches = matches;
}

function renderLiveMatchSummary(matches, usedFallback, headingId='ask-found', copyId='ask-evidence-copy'){
  const heading = document.getElementById(headingId);
  const copy = document.getElementById(copyId);
  if (!heading || !copy) return;
  if (!matches.length) {
    heading.textContent = 'No strong Kiez route found yet.';
    copy.textContent = 'The engine returned no grounded people for this ask. Try a broader founder request from the side panel.';
    return;
  }
  const top = matches[0];
  const topName = personName(top);
  const topIsLena = (top.personId === 'person_lena') || topName.includes('Lena') || topName.includes('You');
  const sourceLabels = Array.from(new Set(matches.flatMap(match => (match.reasons || []).map(reason => sourceView(reason.source).label))));
  const sourceText = sourceLabels.length ? sourceLabels.join(', ') : 'profile evidence';
  const engineText = usedFallback ? 'deterministic fallback' : 'Claude grounded reasoning';
  heading.textContent = topIsLena
    ? `Top route: Lena from the Kühl circle.`
    : `Top route: ${topName} from the Kühl circle.`;
  copy.textContent = `${matches.length} cited matches returned by ${engineText}, using ${sourceText}. Sources stay attached to every reason.`;
}

function personName(match){
  if (match.personId) return PERSON_META[match.personId]?.name || match.personId;
  return match.name || '';
}

function personScore(match){
  return Number(match.score || match.fit || 0);
}

function personReason(match){
  if (Array.isArray(match.reasons) && match.reasons[0]) return match.reasons[0].text;
  return match.why || 'Another member has stronger source evidence for this ask.';
}

function renderWhyNotMe(matches, targetId='why-not-me'){
  const box = document.getElementById(targetId);
  if (!box) return;
  const lenaIndex = matches.findIndex(match => {
    const id = match.personId || '';
    const name = personName(match);
    return id === 'person_lena' || name.includes('Lena') || name.includes('You');
  });
  if (lenaIndex === 0 || !matches.length) {
    box.innerHTML = '';
    return;
  }
  const top = matches[0];
  const lena = matches[lenaIndex];
  const lenaStanding = lenaIndex > 0
    ? `Lena is still #${lenaIndex + 1} at ${personScore(lena)}%, but`
    : 'Lena is not in the top routed matches because';
  box.innerHTML = `<div class="why-not"><b>Why not me?</b> ${escapeHtml(personName(top))} ranks higher because ${escapeHtml(personReason(top))} ${lenaStanding} the strongest cited source points to ${escapeHtml(personName(top))} first.</div>`;
}

async function createLiveAsk(rawText) {
  const text = String(rawText || '').trim();
  const status = document.getElementById('demo-ask-status');
  const results = document.getElementById('founder-match-results');
  if (!text) return;
  if (status) status.textContent = 'Creating ask...';
  document.getElementById('founder-route-title').textContent = 'Routing founder ask...';
  document.getElementById('founder-route-copy').textContent = 'The ask is being structured before matching against the circle knowledge graph.';
  if (results) results.innerHTML = '';
  renderTrace(['Ask captured from free text.', 'Creating a founder ask in the demo store.']);
  try {
    const { ask, structuredAsk } = await API.post('/api/asks', { text });
    if (status) status.textContent = structuredAsk?.tags
      ? `Structured as: ${structuredAsk.tags.slice(0, 5).join(', ')}`
      : 'Streaming grounded matches...';
    live.currentLiveAsk = ask;
    live.matchTrace = [];
    renderTrace(['Founder ask created.', 'Opening SSE route to KiezKapital reasoning.']);
    if (results) results.innerHTML = '<div class="tiny" style="padding:12px 0">Loading fallback ranking and LLM reasoning...</div>';
    const events = new EventSource(`/api/asks/${ask.id}/matches?stream=1`);
    events.addEventListener('trace', (event) => {
      live.matchTrace.push(JSON.parse(event.data).text);
      renderTrace(live.matchTrace);
      if(status) status.textContent = 'Routing live...';
    });
    events.addEventListener('matches', (event) => {
      events.close();
      const result = JSON.parse(event.data);
      if (results) results.innerHTML = matchRows(result.matches, result.people) || '<div class="tiny" style="padding:12px 0">No grounded matches yet.</div>';
      renderLiveMatchSummary(result.matches, result.usedFallback, 'founder-route-title', 'founder-route-copy');
      if(status) status.textContent = result.usedFallback ? 'Route complete with deterministic fallback.' : 'Route complete with Claude reasoning.';
      live.lastMatches = result.matches;
    });
    events.onerror = () => {
      events.close();
      renderTrace(['Streaming unavailable. Deterministic/static matches remain usable.']);
      if(status) status.textContent = 'Streaming unavailable. Try again or use the fallback board.';
    };
  } catch (err) {
    if (status) status.textContent = 'Live API unavailable. Static ask remains ready.';
    renderTrace(['Live API unavailable.', 'Demo falls back without blocking the UI.']);
    console.warn(err);
  }
}

function setDemoAsk(button){
  const text = button.textContent.trim();
  document.getElementById('demo-ask-text').value = text;
  document.getElementById('demo-ask-status').textContent = 'Preset loaded.';
}

function toggleDemoPanel(show){
  const panel = document.getElementById('demo-console');
  const reveal = document.getElementById('demo-reveal');
  if (!panel || !reveal) return;
  const shouldShow = typeof show === 'boolean' ? show : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !shouldShow);
  reveal.textContent = shouldShow ? 'Hide routing demo' : 'Reveal routing demo';
}

document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 'r' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    toggleDemoPanel();
  }
});

async function routeDemoAsk(){
  const demoText = document.getElementById('demo-ask-text').value.trim();
  if (!demoText) return;
  document.getElementById('demo-ask-status').textContent = 'Routing through KiezKapital...';
  await createLiveAsk(demoText);
}

async function postLiveChat() {
  const text = document.getElementById('chat-text').value.trim();
  const status = document.getElementById('chat-status');
  if (!text) return;
  status.textContent = 'Extracting knowledge...';
  try {
    const result = await API.post('/api/chat', { roundId: 'round_kuhl_seed', text });
    status.textContent = result.nodes.length
      ? `KiezKapital learned: ${result.nodes[0].object}`
      : 'No durable knowledge found in this message.';
    live.me = await API.get('/api/me');
  } catch (err) {
    status.textContent = 'Extraction unavailable. Seed insight remains visible.';
    console.warn(err);
  }
}

function pick(el){ document.querySelectorAll('#v-respond .opt').forEach(o=>o.classList.remove('sel')); el.classList.add('sel'); }

async function ctaTap(){
  const active=document.querySelector('.screen.active').id;
  if(active==='v-ask'){ if(live.currentLiveAsk || ASKS[currentAsk].you) show('respond'); else openAsk(0); }
  else if(active==='v-respond'){
    try {
      const askId = live.currentLiveAsk?.id || ASKS[currentAsk].id || 'ask_kuhl_kreuzberg_intro';
      const result = await API.post(`/api/asks/${askId}/respond`, {
        note: document.querySelector('#v-respond textarea')?.value || 'I will make the intro.',
        type: 'warm intro',
        rewardCreditCents: 15000
      });
      await API.post(`/api/contributions/${result.contribution.id}/verify`);
      live.me = await API.get('/api/me');
    } catch (err) {
      console.warn('Contribution API unavailable; static confirmation remains active', err);
    }
    show('done');
  }
  else if(active==='v-done') show('circle');
}

/* ======================= UNIFIED PRIMARY BUTTON ======================= */
async function primary(){
  if(PHASE==='app'){ ctaTap(); return; }
  if(step===0){setStep(1);}
  else if(step===1){
    const intentPayload = {
      causes: Array.from(state.causes),
      ticketCents: state.amount * 100,
      risk: {low: 'steady', med: 'balanced', high: 'bold'}[state.risk],
      helpOffered: Array.from(state.help),
      locationPref: state.loc
    };
    try {
      const result = await API.post('/api/intent', intentPayload);
      buildMatchesFromApi(result.matches);
    } catch (err) {
      console.warn('Intent API unavailable; static matching remains active', err);
      buildMatches();
    }
    setStep(2);
  }
  else if(step===2){openFounder(matched[0].i);}
  else if(step===3){buildCircle(); setStep(4);}
  else if(step===4){
    try {
      await API.post('/api/backings', {
        roundId: 'round_kuhl_seed',
        amountCents: state.amount * 100
      });
      live.me = await API.get('/api/me');
    } catch (err) {
      console.warn('Backing API unavailable; static receipt remains active', err);
    }
    buildDone();
    setStep(5);
  }
  else if(step===5){enterApp();}
}

async function boot() {
  buildIntent();
  renderTrace([]);
  setStep(0);
  try {
    await API.post('/api/reset');
    live.circle = await API.get('/api/circle/round_kuhl_seed');
    live.me = await API.get('/api/me');
    live.apiReady = true;
  } catch (err) {
    console.warn('KiezKapital API unavailable; static fallback remains active', err);
  }
}

boot();
