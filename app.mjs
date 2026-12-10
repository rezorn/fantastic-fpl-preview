import demo from './demo.mjs';
import {mountPlanner} from './planner.mjs';
import {bench,net,rank,totals,finalWeeks,scores,wins,winners,historic} from './stats.mjs';

const root=document.querySelector('main');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=value=>value==null?'—':Number(value).toLocaleString('en-GB');
const routes={home:'Overview',league:'League Table',scores:'GW Scores',winners:'GW Winners',stats:'Stat Room',profiles:'Managers',compare:'Head-to-Head',fixtures:'Fixture Ticker',draft:'Squad Draft'};
const stats={
  bench:['Bench Regret','Final FPL bench points after auto-subs. Bench Boost counts as zero points left behind.','pts left'],
  captain:['Captain Returns','Points contributed by the effective captain, including vice-captain takeovers and Triple Captain.','pts'],
  form:['Form Table','Net points from the last five completed gameweeks within the selected range.','net pts'],
  hits:['Transfer Hits','Points deducted for extra transfers, with the gameweeks where each deduction occurred.','pts spent'],
  hauls:['Biggest Hauls','Highest net scores in individual gameweeks. Each manager can appear more than once.','net pts']
};
let data;
let error;
try {
  const res=await fetch('./league.json',{cache:'no-store'});
  if(res.status===404 || res.headers.get('content-type')?.includes('text/html')) data=demo;
  else {
    const payload=await res.json();
    if(!res.ok) throw Error(payload.error||'League data is unavailable.');
    data=payload.demo?demo:payload;
  }
} catch(e){error=e instanceof TypeError?'League data could not be reached. Try refreshing.':e.message;}
const weeks=()=>finalWeeks(data);
const last=()=>weeks().at(-1);
const pLink=team=>`#profiles?team=${team.id}`;
const url=(view,params={})=>`#${view}${Object.keys(params).length?'?'+new URLSearchParams(params):''}`;
const teamCell=t=>`<a class="team team-link" href="${pLink(t)}"><span class="crest" style="--crest:${/^#[0-9a-f]{6}$/i.test(t.color)?t.color:'#77efdc'}">${esc(t.initials??t.name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase())}</span><span><b>${esc(t.name)}</b><small>${esc(t.manager)}</small></span></a>`;
const noRows=(label='No completed gameweek data is available yet.')=>`<p class="empty">${label}</p>`;
const heading=(title,copy)=>`<h1>${title}</h1><p class="intro">${copy}</p>`;
const select=(name,label,options,current)=>`<label>${label}<select name="${name}">${options.map(([v,t])=>`<option value="${esc(v)}"${String(v)===String(current)?' selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
const gwOptions=list=>list.map(w=>[w,'GW'+w]);
function share(label,leaders,link,unit){
  if(!leaders.length)return '';
  const people=leaders.map(r=>`${r.team.manager} (${r.team.name})`).join(', ');
  const address=new URL(link,location.href);
  const message=`Fantastic FPL${data.demo?' (demo)':''} · ${label}\n${people} · ${num(leaders[0].value)} ${unit}\n${address}`;
  return `<a class="button" href="https://wa.me/?text=${encodeURIComponent(message)}" target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>`;
}
function table(rows,columns){
  if(!rows.length)return `<div class="panel">${noRows()}</div>`;
  return `<div class="panel"><table class="table"><thead><tr><th scope="col">#</th><th scope="col">Team / Manager</th>${columns.map(([label,,cls=''])=>`<th scope="col" class="${cls}">${label}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr><td>${num(row.rank)}</td><td>${teamCell(row.team)}${row.detail??''}</td>${columns.map(([,cell,cls=''])=>`<td class="${cls}">${cell(row)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const leaders=rows=>rows.filter(r=>r.rank===1);
const leagueRows=()=>data.teams.map(t=>({team:t,value:t.total,rank:t.rank})).some(r=>r.rank==null)
  ? rank(data.teams.map(team=>({team,value:team.total})))
  : data.teams.map(team=>({team,value:team.total,rank:team.rank}));
function leagueTable(limit){
  const rows=leagueRows();
  const prior=weeks().filter(gw=>gw<(data.provisional||last())).at(-1);
  const previous=new Map(historic(data,prior).map(r=>[r.team.id,r.rank]));
  const move=r=>r.rank==null||previous.get(r.team.id)==null?null:previous.get(r.team.id)-r.rank;
  const shift=r=>move(r)==null?'—':move(r)>0?`<span class="up" aria-label="Up ${move(r)}">▲${move(r)}</span>`:move(r)<0?`<span class="down" aria-label="Down ${-move(r)}">▼${-move(r)}</span>`:'—';
  const gap=r=>r.value==null||rows[0]?.value==null?'—':num(rows[0].value-r.value);
  const gw=data.provisional||last();
  const listed=rows.slice(0,limit??rows.length).map(r=>({...r,detail:`<span class="mobile-detail detail">Gap ${gap(r)} · Move ${shift(r)}</span>`}));
  return table(listed,[[gw?'GW'+gw:'GW',r=>num(net(r.team.weeks[gw]))],['Total',r=>num(r.value),'value'],['Gap',gap,'mobile-hide'],['Move',shift,'mobile-hide']]);
}
function feature(title,icon,color,rows,unit,link,cta,fallback='Awaiting confirmed data'){
  return `<a class="feature" style="--accent:${color}" href="${link}"><div class="feature-top">${title}<span class="symbol" aria-hidden="true">${icon}</span></div><div class="number"><strong class="score">${num(rows[0]?.value)}</strong><span class="unit">${unit}</span></div><div class="names">${rows.length?rows.map(({team})=>`<strong class="name">${esc(team.name)}</strong><p>${esc(team.manager)}</p>`).join(''):`<p>${fallback}</p>`}</div><span class="more">${cta}</span></a>`;
}
function home(){
  const topWins=leaders(wins(data)).filter(r=>r.value>0);
  const standings=leagueRows();
  const podium=[1,2,3].map(place=>standings.filter(row=>row.rank===place));
  return `<section class="hero"><svg class="pitch" viewBox="0 0 440 290" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="16" y="19" width="408" height="252" rx="8"/><path d="M220 19v252M16 83h70v124H16m408-124h-70v124h70M16 111h28v68H16m408-68h-28v68h28"/><circle cx="220" cy="145" r="45"/><circle cx="220" cy="145" r="3"/><path d="M86 114a43 43 0 0 1 0 62m268-62a43 43 0 0 0 0 62"/></svg>
  <span class="kicker">Mini-league dashboard</span><h1>Fantastic <em>FPL</em></h1><p>The league table, weekly winners and numbers worth sharing.</p><div class="context"><span class="pill">${last()?'GW'+last()+' complete':'Season underway'}</span><span class="pill">${data.teams.length} managers</span></div></section>
  <div class="section-head"><h2>League at a glance</h2></div>
  <div class="cards podium-cards">${feature('Top of the Table','★','#ffdc87',podium[0],'pts','#league',podium[0].length>1?'Shared 1st · Full table':'1st place · Full table','Rank unavailable')}
  ${feature('The Challenger','◆','#dce7fa',podium[1],'pts','#league',podium[1].length>1?'Shared 2nd · Full table':'2nd place · Full table','No standalone rank')}
  ${feature('Podium Hunter','✦','#ffb987',podium[2],'pts','#league',podium[2].length>1?'Shared 3rd · Full table':'3rd place · Full table','No standalone rank')}</div>
  <div class="cards weekly-cards">${feature(last()?'GW'+last()+' winner':'Latest GW winner','✦','#d5b6ff',winners(data,last()),'net pts',url('scores',last()?{gw:last()}:{}),'Gameweek scores')}
  ${feature('Most GW wins','★','#ffa6db',topWins,'wins','#winners','Season wins leaderboard')}</div>
  <div class="sections home-lower"><section><div class="section-head"><h2>League Table</h2><a class="small-link" href="#league">View all teams</a></div>${leagueTable(5)}</section>
  <section class="side-stats"><div class="section-head"><h2>Stat Room</h2></div>${statLinks()}</section></div>`;
}
function scorePage(p){
  const list=weeks(), gw=list.includes(Number(p.get('gw')))?Number(p.get('gw')):last();
  return heading('GW Scores','See how every team scored in a completed gameweek. Net points include transfer deductions.')+`<div class="sections">
  <section id="gameweek-scores"><div class="section-head"><h2>${gw?'GW'+gw+' scores':'Gameweek scores'}</h2></div>
  ${gw?`<form class="toolbar" data-filter="scores">${select('gw','Completed gameweek',gwOptions([...list].reverse()),gw)}${share('GW'+gw+' winner',winners(data,gw),url('scores',{gw}),'net pts')}</form>
  ${table(scores(data,gw),[['Hits',r=>num(r.team.weeks[gw]?.hit)],['Net pts',r=>num(r.value),'value']])}`:noRows()}</section>
  </div>`;
}
function winnerPage(){
  const list=weeks();
  const winning=wins(data);
  const pending=list.filter(w=>!winners(data,w).length);
  return heading('Gameweek Winners','Wins use finalized gameweek points after transfer hits. Every tied leader earns one shared win.')+`<div class="sections">
  <section><div class="section-head"><h2>Season wins</h2></div><div class="toolbar">${share('Most gameweek wins',leaders(winning).filter(r=>r.value>0),'#winners','wins')}</div>
  ${pending.length?`<p class="intro">Awaiting complete scores for ${pending.map(w=>'GW'+w).join(', ')}.</p>`:''}
  ${list.length?table(winning,[['Wins',r=>num(r.value),'value'],['Shared',r=>num(r.shared)]]):noRows()}</section>
  <section><div class="section-head"><h2>Winners by gameweek</h2></div><div class="panel">${list.length?[...list].reverse().map(w=>{
    const group=winners(data,w);
    return `<div class="panel-title"><a class="small-link" href="${url('scores',{gw:w})}">GW${w}</a> · ${group.length?`${group.map(r=>`<a class="team-link" href="${pLink(r.team)}">${esc(r.team.name)}</a> <span class="muted">(${esc(r.team.manager)})</span>`).join(', ')} · ${num(group[0].value)} pts${group.length>1?' · Shared win':''}`:'Scores incomplete'}</div>`;
  }).join(''):noRows()}</div></section></div>`;
}
function statLinks(){
  return `<div class="stat-links">${Object.entries(stats).map(([key,[title,copy]])=>`<a href="${url('stats',{stat:key})}"><b>${title}</b><span>${copy}</span></a>`).join('')}</div>`;
}
function statPage(p){
  const stat=Object.hasOwn(stats,p.get('stat'))?p.get('stat'):'bench';
  const [title,copy,unit]=stats[stat], list=weeks();
  if(!list.length)return heading('Stat Room',copy)+`<div class="sections">${statLinks()}${noRows()}</div>`;
  const from=list.includes(+p.get('from'))?+p.get('from'):list[0];
  const to=list.includes(+p.get('to'))?Math.max(from,+p.get('to')):last();
  const selected=list.filter(w=>w>=from&&w<=to);
  const used=stat==='form'?selected.slice(-5):selected;
  const params={stat,from,to};
  const range=from===to?'GW'+from:`GW${from}–${to}`;
  const score=(t,w)=>stat==='bench'?bench(t.weeks[w]):stat==='captain'?t.weeks[w]?.captain?.points:stat==='hits'?t.weeks[w]?.hit:net(t.weeks[w]);
  const rows=rank(stat==='hauls'?data.teams.flatMap(team=>used.map(gw=>({team,value:score(team,gw),gw}))).filter(r=>r.value!=null):
    data.teams.map(team=>{
      const vals=used.map(w=>score(team,w));
      const value=totals(vals);
      const desc=stat==='hits'?used.filter((w,i)=>vals[i]>0).map((w)=>`GW${w} (${score(team,w)})`).join(' · '):
        stat==='captain'&&used.length===1?team.weeks[used[0]]?.captain?.name:'';
      return {team,value,vals,detail:desc?`<div class="detail">${esc(desc)}</div>`:''};
    }));
  const cols=stat==='form'?[[used.map(w=>'GW'+w).join(' / '),r=>r.vals.map(num).join(' / '),'week-scores']]:
    stat==='hauls'?[['GW',r=>'GW'+r.gw]]:[];
  return heading('Stat Room','Compare finalized gameweeks across the league.')+`<div class="sections">
  <nav class="tabs" aria-label="Stat leaderboards">${Object.entries(stats).map(([key,[label]])=>`<a class="tab" ${key===stat?'aria-current="page"':''} href="${url('stats',{stat:key,from,to})}">${label}</a>`).join('')}</nav>
  <section><div class="section-head"><h2>${title}</h2><a class="small-link" href="${url('stats',{stat})}">Season so far</a></div><p class="intro">${copy}</p>
  <form class="toolbar" data-filter="stats"><input type="hidden" name="stat" value="${stat}">${select('from','From',gwOptions(list),from)}${select('to','To',gwOptions(list.filter(w=>w>=from)),to)}${share(title+' · '+range,leaders(rows),url('stats',params),unit)}</form>
  ${table(rows,[...cols,[unit,r=>num(r.value),'value']])}</section></div>`;
}
const metric=(label,value)=>`<div class="metric">${label}<strong>${value}</strong></div>`;
function profileStats(team){
  const played=weeks().map(gw=>({gw,value:net(team.weeks[gw])})).filter(r=>r.value!=null).sort((a,b)=>b.value-a.value);
  const current=leagueRows().find(r=>r.team===team);
  const record=(r)=>r?`GW${r.gw} · ${num(r.value)}`:'—';
  return [['Rank',current?.rank==null?'—':'#'+current.rank],['Season points',num(current?.value)],['GW wins',num(wins(data).find(r=>r.team===team)?.value)],['Best GW',record(played[0])],['Worst GW',record(played.at(-1))],['Bench points',num(totals(weeks().map(w=>bench(team.weeks[w]))))]];
}
function chart(team){
  const list=weeks();
  const ranks=list.map(gw=>historic(data,gw).find(r=>r.team===team)?.rank);
  if(!ranks.some(r=>r!=null))return noRows('Rank history is unavailable.');
  const x=i=>42+i*510/Math.max(1,list.length-1);
  const y=r=>19+(r-1)*110/Math.max(1,data.teams.length-1);
  let path='',connected=false;
  const dots=ranks.map((r,i)=>{
    if(r==null){connected=false;return '';}
    path+=`${connected?' L':' M'}${x(i)} ${y(r)}`; connected=true;
    return `<circle cx="${x(i)}" cy="${y(r)}" r="4"><title>GW${list[i]} · Rank ${r}</title></circle>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 580 164" role="img" aria-label="League rank by gameweek"><desc>${ranks.map((r,i)=>`GW${list[i]}: ${r??'unavailable'}`).join(', ')}</desc><path d="M42 19H552M42 129H552" class="chart-guide"/><g class="chart-axis" font-size="12"><text x="8" y="23">#1</text><text x="8" y="133">#${data.teams.length}</text><text x="42" y="151">GW${list[0]}</text>${list.length>1?`<text x="552" y="151" text-anchor="end">GW${list.at(-1)}</text>`:''}</g><path d="${path}" fill="none" class="chart-line" stroke-width="2"/><g class="chart-points">${dots}</g></svg>`;
}
function profiles(p){
  const team=data.teams.find(t=>String(t.id)===p.get('team'));
  return (team?heading(esc(team.name),esc(team.manager)):heading('Manager Profiles','Pick a team to see its season record and league rank history.'))+`<div class="sections">
  ${team?`<section class="profile-grid">${profileStats(team).map(([label,value])=>metric(label,value)).join('')}</section>
  <section class="panel"><h2 class="panel-title">League rank history</h2>${chart(team)}</section>
  <div class="toolbar"><a class="button" href="${url('compare',{a:team.id})}">Compare this team</a><a class="small-link" href="#profiles">All managers</a></div>`:
  table(leagueRows(),[['Points',r=>num(r.value),'value']])}</div>`;
}
function comparePage(p){
  const title=heading('Head-to-Head','Compare two teams by net points in completed gameweeks.');
  if(data.teams.length<2)return title+`<p class="intro">Two teams are needed to compare.</p>`;
  const options=data.teams.map(t=>[t.id,t.name]);
  const first=data.teams.find(t=>String(t.id)===(p.get('a')??p.get('team')))??data.teams[0];
  const second=data.teams.find(t=>String(t.id)===p.get('b'))??data.teams.find(t=>t!==first);
  const form=`<form class="toolbar comparison-picker" data-filter="compare">${select('a','First team',options,first.id)}${select('b','Second team',options,second.id)}</form>`;
  if(first===second)return title+`<div class="sections">${form}<p class="intro">Select two different teams.</p></div>`;
  const rows=weeks().map(gw=>({gw,a:net(first.weeks[gw]),b:net(second.weeks[gw])}));
  const comparison=rows.reduce((result,{a,b})=>{
    if(a!=null&&b!=null)result[a===b?'draw':a>b?'first':'second']++;
    return result;
  },{first:0,second:0,draw:0});
  return title+`<div class="sections">${form}
  <section aria-label="Head-to-head record"><p class="intro">Completed gameweeks with scores for both teams</p><div class="profile-grid">
  ${metric(esc(first.name)+' wins',comparison.first)}${metric('Draws',comparison.draw)}${metric(esc(second.name)+' wins',comparison.second)}</div></section>
  <section class="panel"><h2 class="panel-title">Scores by gameweek</h2>
  ${rows.length?`<table class="table comparison-table"><thead><tr><th scope="col">GW</th><th scope="col">${esc(first.name)}</th><th scope="col">${esc(second.name)}</th></tr></thead>
  <tbody>${[...rows].reverse().map(({gw,a,b})=>`<tr><td>${gw}</td><td>${num(a)}</td><td>${num(b)}</td></tr>`).join('')}</tbody></table>`:noRows()}</section></div>`;
}
function plannerPlaceholder(tool){
  return `<div class="sections" id="planner" data-tool="${tool}"><p role="status">Loading FPL data…</p></div>`;
}
function currentRoute(){
  const [fragment,query]=location.hash.slice(1).split('?');
  const params=new URLSearchParams(query);
  let view=fragment;
  if(fragment==='winners'&&params.has('gw'))view='scores';
  if(fragment==='profiles'&&(params.has('a')||params.has('b')))view='compare';
  return {view:Object.hasOwn(routes,view)?view:'home',params};
}
function render(){
  const {view,params:p}=currentRoute();
  document.querySelector('#nav').innerHTML=Object.entries(routes).map(([key,label])=>`<a href="#${key}" ${view===key?'aria-current="page"':''}>${label}</a>`).join('');
  document.querySelector('#status').innerHTML=data?`<span class="flag">${data.demo?'Demo league':data.stale?'Cached data':'FPL data'}</span>`:'';
  if(!data){root.innerHTML=heading('League unavailable',esc(error));return;}
  const messages=[];
  if(data.stale)messages.push('Showing the last successful update. The latest refresh failed or is overdue.');
  if(data.partial)messages.push('Some manager history or captain results are still loading. Missing values are shown as —.');
  if(data.provisional)messages.push(`GW${data.provisional} scores and current standings are provisional. Wins are awarded after FPL finalizes the gameweek.`);
  const page={home,league:()=>heading('League Table',`${esc(data.name)} · Latest scores are net of transfer hits. Movement is measured against the previous completed gameweek.`)+`<div class="sections"><div class="toolbar">${share('League leader',leaders(leagueRows()),'#league','pts')}</div>${leagueTable()}</div>`,scores:()=>scorePage(p),winners:winnerPage,stats:()=>statPage(p),profiles:()=>profiles(p),compare:()=>comparePage(p),
    fixtures:()=>heading('Fixture Ticker','Compare upcoming opponents and FPL fixture difficulty across Premier League clubs.')+plannerPlaceholder('fixtures'),
    draft:()=>heading('Squad Draft','Build a 15-player FPL squad with a budget up to £120m and preview your projected lineup.')+plannerPlaceholder('draft')};;
  const date=data.updated?new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Indian/Maldives'}).format(new Date(data.updated))+' MVT':'—';
  root.innerHTML=messages.map(m=>`<p class="notice">${m}</p>`).join('')+page[view]()+`<p class="intro detail">${data.demo?'Sample data · Snapshot':'League snapshot'} ${esc(date)}</p>`;
  const planner=root.querySelector('#planner');
  if(planner)void mountPlanner(planner,planner.dataset.tool,esc);
}
root.addEventListener('change',event=>{
  const form=event.target.closest('[data-filter]');
  if(form)location.hash=url(form.dataset.filter,Object.fromEntries(new FormData(form))).slice(1);
});
root.addEventListener('submit',e=>e.preventDefault());
let previousView=currentRoute().view;
addEventListener('hashchange',()=>{
  const {view}=currentRoute();
  const selector=document.activeElement?.matches('select')?document.activeElement.name:null;
  render();
  if(view!==previousView)scrollTo(0,0);
  else if(selector)root.querySelector(`select[name="${selector}"]`)?.focus({preventScroll:true});
  previousView=view;
});
render();
