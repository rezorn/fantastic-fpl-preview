import {bestXI,projections} from './projection.mjs';

const positions=['','Goalkeepers','Defenders','Midfielders','Forwards'];
const limits=[0,2,5,5,3];
const minimumBudget=1000;
const maximumBudget=1200;
const money=value=>'£'+(value/10).toFixed(1)+'m';
const pts=value=>value.toFixed(1);
let feedRequest;

export async function mountPlanner(root,tool,esc){
  try{
    feedRequest??=fetch('./planner.json').then(async response=>{
      if(!response.headers.get('content-type')?.includes('application/json'))throw Error('The planner needs a server with FPL data.');
      const feed=await response.json();
      if(!response.ok)throw Error(feed.error);
      return feed;
    }).catch(error=>{feedRequest=null;throw error;});
    const feed=await feedRequest;
    if(!root.isConnected)return;
    if(tool==='fixtures')fixtureTicker(root,feed,esc);
    else draftSquad(root,feed,esc);
  }catch(error){
    if(!root.isConnected)return;
    const notice=document.createElement('p');
    notice.setAttribute('role','status');
    notice.textContent=error.message;
    const retry=document.createElement('button');
    retry.type='button';
    retry.textContent='Retry loading FPL data';
    retry.addEventListener('click',()=>{
      retry.disabled=true;
      notice.textContent='Loading FPL data…';
      void mountPlanner(root,tool,esc);
    },{once:true});
    root.replaceChildren(notice,retry);
  }
}

function fixtureTicker(root,feed,esc){
  if(!feed.upcoming.length){root.textContent='No upcoming gameweeks are scheduled.';return;}
  let start=feed.upcoming[0], length=5, order='easy';
  const clubs=Object.entries(feed.clubs).map(([id,short])=>({
    id:Number(id),short,name:feed.clubNames[id]??short
  }));
  const schedules=new Map(clubs.map(club=>[club.id,new Map()]));
  for(const f of feed.fixtures){
    for(const [club,opponent,venue,difficulty] of [
      [f.home,f.away,'H',f.homeDifficulty],[f.away,f.home,'A',f.awayDifficulty]
    ]){
      const schedule=schedules.get(club);
      if(!schedule)continue;
      const games=schedule.get(f.gw)??[];
      games.push({opponent,venue,difficulty});
      schedule.set(f.gw,games);
    }
  }
  const games=(club,gw)=>schedules.get(club)?.get(gw)??[];
  function render(){
    const range=feed.upcoming.slice(feed.upcoming.indexOf(start)).slice(0,length);
    const rows=clubs.map(club=>{
      const fixtures=range.flatMap(gw=>games(club.id,gw)).filter(game=>game.difficulty>0);
      return {...club,average:fixtures.length?fixtures.reduce((sum,game)=>sum+game.difficulty,0)/fixtures.length:null};
    }).sort((a,b)=>{
      if(order==='club')return a.name.localeCompare(b.name);
      if(a.average==null||b.average==null)return Number(a.average==null)-Number(b.average==null);
      return (order==='easy'?a.average-b.average:b.average-a.average)||a.name.localeCompare(b.name);
    });
    root.innerHTML=`<div class="toolbar ticker-toolbar">
      <label>Start gameweek<select name="start">${feed.upcoming.map(gw=>`<option value="${gw}"${gw===start?' selected':''}>GW${gw}</option>`).join('')}</select></label>
      <label>Gameweeks<select name="length">${[3,5,8].map(n=>`<option value="${n}"${n===length?' selected':''}>${n}</option>`).join('')}</select></label>
      <label>Sort clubs<select name="order">${[['easy','Easiest first'],['hard','Hardest first'],['club','Club name']].map(([value,label])=>`<option value="${value}"${order===value?' selected':''}>${label}</option>`).join('')}</select></label>
      </div><p class="detail">FPL difficulty runs from 1 (easiest) to 5 (hardest). H = home, A = away. Blank weeks are excluded from the average.</p>
      <div class="panel ticker-scroll" tabindex="0" role="region" aria-label="Fixture difficulty table">
      <table class="table ticker"><thead><tr><th scope="col">Club</th>${range.map(gw=>`<th scope="col">GW${gw}</th>`).join('')}<th scope="col">Avg</th></tr></thead>
      <tbody>${rows.map(club=>`<tr><th scope="row">${esc(club.short)}</th>${range.map(gw=>`<td>${games(club.id,gw).map(f=>`<span class="fixture-chip fdr${f.difficulty}" title="FPL difficulty ${f.difficulty}">${esc(feed.clubs[f.opponent])} <small>(${f.venue}) · ${f.difficulty??'—'}</small></span>`).join('')||'<span class="muted">Blank</span>'}</td>`).join('')}<td>${club.average==null?'—':pts(club.average)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  root.addEventListener('change',event=>{
    const {name,value}=event.target;
    if(name==='start')start=Number(value);
    if(name==='length')length=Number(value);
    if(name==='order')order=value;
    render();
    root.querySelector(`select[name="${name}"]`)?.focus();
  });
  render();
}

function draftSquad(root,feed,esc){
  const horizon=feed.upcoming.slice(0,3);
  const pool=projections({...feed,upcoming:horizon}).filter(p=>p.status!=='u');
  const byId=new Map(pool.map(player=>[player.id,player]));
  const storageKey='fantastic-fpl-draft:'+feed.season;
  const budgetKey=storageKey+':budget';
  let squad=[], budget=minimumBudget;
  try{
    const savedBudget=Number(localStorage.getItem(budgetKey));
    if(Number.isInteger(savedBudget)&&savedBudget>=minimumBudget&&savedBudget<=maximumBudget)budget=savedBudget;
    const saved=JSON.parse(localStorage.getItem(storageKey)??'[]');
    if(Array.isArray(saved))squad=[...new Set(saved)].map(id=>byId.get(id)).filter(Boolean);
  }catch{}
  let position=0, club=0, search='', sort='points', message='', draftView='pitch';
  const spent=()=>squad.reduce((sum,player)=>sum+player.price,0);
  const reason=player=>{
    if(squad.includes(player))return 'Already picked';
    if(squad.filter(p=>p.pos===player.pos).length>=limits[player.pos])return 'Position full';
    if(squad.filter(p=>p.team===player.team).length>=3)return 'Club limit';
    if(player.price>budget-spent())return 'Over budget';
    return '';
  };
  function save(){
    try{localStorage.setItem(storageKey,JSON.stringify(squad.map(p=>p.id)));}
    catch{message='This browser could not save the draft.';}
  }
  const team=p=>feed.clubs[p.team]??'';
  const playerCard=p=>`<li class="pitch-player"><strong>${esc(p.name)}</strong><small>${esc(team(p))} · ${money(p.price)}</small>${p.rounds.length?`<span class="draft-card-points">${pts(p.rounds[0].points)} <span>pts</span></span>`:''}<button type="button" data-remove="${p.id}" aria-label="Remove ${esc(p.name)}">Remove</button></li>`;
  function projectedPoints(){
    if(!horizon.length)return '<p class="empty">No upcoming gameweeks are available for projections.</p>';
    if(!squad.length)return '<p class="empty">Add players to see their projected points.</p>';
    const lineups=horizon.map((_,index)=>squad.length===15?bestXI(squad,index):null);
    const complete=lineups.every(Boolean);
    const total=complete?pts(lineups.reduce((sum,xi)=>sum+xi.points,0)):'—';
    const rows=[...squad].sort((a,b)=>a.pos-b.pos||b.total-a.total);
    return `<table class="table draft-projection"><caption class="detail">Player forecasts by gameweek</caption>
      <thead><tr><th scope="col">Player</th>${horizon.map(gw=>`<th scope="col">GW${gw}</th>`).join('')}<th scope="col">Total</th></tr></thead>
      <tbody>${rows.map(player=>`<tr><th scope="row">${esc(player.name)}<small>${esc(team(player))} · ${['','GK','DEF','MID','FWD'][player.pos]}</small></th>
        ${player.rounds.map((round,i)=>`<td>${pts(round.points)}${lineups[i]?.players.includes(player)?'<small class="draft-xi">XI</small>':''}</td>`).join('')}
        <td>${pts(player.total)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">Starting XI</th>${lineups.map(xi=>`<td>${xi?pts(xi.points):'—'}</td>`).join('')}<td>${total}</td></tr></tfoot>
      </table><p class="empty">${complete?'XI marks a projected starter for that week. Starting XI totals exclude captaincy.':'Pick all 15 players to see your projected starting XI totals.'}</p>`;
  }
  function renderSquad(){
    const panel=root.querySelector('.draft-pitch');
    const xi=squad.length===15&&horizon.length?bestXI(squad,0):null;
    const heading=draftView==='projection'?'Projected Points':xi?'Projected starting XI':'Squad pitch';
    const nextPoints=xi?.points??squad.reduce((total,player)=>total+(player.rounds[0]?.points??0),0);
    const remaining=budget-spent();
    const budgetStatus=remaining<0?money(-remaining)+' over budget':money(remaining)+' remaining';
    const summary=`<div class="panel-title draft-forecast"><div><h2>${heading}</h2>
      <p class="detail">${squad.length}/15 picked · ${budgetStatus}</p></div>
      ${horizon.length?`<div class="draft-forecast-score" aria-live="polite">
        <span>GW${horizon[0]} · ${xi?'Starting XI':'Picked players'}</span>
        <strong>${pts(nextPoints)} <small>pts</small></strong></div>`:''}</div>`;
    if(draftView==='projection'){
      panel.innerHTML=summary+projectedPoints();
      return;
    }
    const onPitch=xi?.players??squad;
    const bench=squad.filter(p=>!onPitch.includes(p));
    panel.innerHTML=`${summary}
      <div class="squad-pitch">${positions.slice(1).map((label,i)=>{
        const row=onPitch.filter(p=>p.pos===i+1);
        const count=squad.filter(p=>p.pos===i+1).length;
        return `<div class="draft-position"><span>${label} ${count}/${limits[i+1]}</span><ul class="pitch-row">${row.map(playerCard).join('')||'<li class="pitch-player">Empty</li>'}</ul></div>`;
      }).join('')}</div>
      ${bench.length?`<div class="squad-bench"><h3>Bench</h3><ul class="pitch-row">${bench.map(playerCard).join('')}</ul></div>`:''}
      <p class="empty" role="status">${esc(message||'Draft saves in this browser. Player prices come from FPL.')}</p>`;
  }
  function renderPlayers(){
    const term=search.trim().toLowerCase();
    const results=pool.filter(p=>(!position||p.pos===position)&&(!club||p.team===club)&&p.name.toLowerCase().includes(term))
      .sort((a,b)=>sort==='price'?a.price-b.price||b.total-a.total:b.total-a.total||a.price-b.price);
    root.querySelector('.draft-results').innerHTML=`<p class="detail">${results.length>24?'Top 24 of ':''}${results.length} players${horizon.length?' · GW'+horizon[0]+'–'+horizon.at(-1)+' projected points':''}</p>
      ${results.slice(0,24).map(player=>{
        const unavailable=reason(player);
        return `<div class="draft-player"><div><strong>${esc(player.name)}</strong><p class="detail">${esc(team(player))} · ${money(player.price)}${horizon.length?' · '+pts(player.total)+' pts':''}</p></div>
        <button type="button" data-add="${player.id}"${unavailable?' disabled':''}>${unavailable||'Add'}</button></div>`;
      }).join('')||'<p class="empty">No players match those filters.</p>'}`;
  }
  root.innerHTML=`<div class="transfer-grid"><div class="draft-squad"><div class="draft-view-switch" role="group" aria-label="Squad view">
    <button type="button" data-draft-view="pitch" aria-pressed="true">Pitch</button>
    <button type="button" data-draft-view="projection" aria-pressed="false">Projected Points</button></div>
    <form class="draft-budget"><label>Squad budget (£m)
      <input type="number" name="budget" min="${minimumBudget/10}" max="${maximumBudget/10}" step="0.1" value="${(budget/10).toFixed(1)}">
      </label><button type="submit">Apply budget</button><small>£100m–£120m</small></form>
    <section class="panel draft-pitch"></section></div>
    <section class="panel lab-settings"><h2>Find players</h2>
    <div class="toolbar draft-filters"><label>Player name<input type="search" name="search" placeholder="Search players"></label>
    <label>Position<select name="position"><option value="0">All positions</option>${positions.slice(1).map((name,i)=>`<option value="${i+1}">${name}</option>`).join('')}</select></label>
    <label>Club<select name="club"><option value="0">All clubs</option>${Object.entries(feed.clubs).map(([id,name])=>`<option value="${id}">${esc(name)}</option>`).join('')}</select></label>
    <label>Sort by<select name="sort"><option value="points">Projected points</option><option value="price">Lowest price</option></select></label></div>
    <div class="draft-results"></div></section></div>`;
  root.addEventListener('input',event=>{
    if(event.target.name==='search'){search=event.target.value;renderPlayers();}
  });
  root.addEventListener('change',event=>{
    const {name,value}=event.target;
    if(name==='position')position=Number(value);
    if(name==='club')club=Number(value);
    if(name==='sort')sort=value;
    renderPlayers();
  });
  root.addEventListener('submit',event=>{
    if(!event.target.matches('.draft-budget'))return;
    event.preventDefault();
    const field=event.target.elements.budget;
    const requested=field.valueAsNumber;
    if(Number.isFinite(requested)){
      budget=Math.max(minimumBudget,Math.min(maximumBudget,Math.round(requested*10)));
      try{localStorage.setItem(budgetKey,String(budget));}
      catch{message='This browser could not save the budget.';}
    }
    field.value=(budget/10).toFixed(1);
    renderSquad();
    renderPlayers();
  });
  root.addEventListener('click',event=>{
    const viewButton=event.target.closest('[data-draft-view]');
    if(viewButton){
      draftView=viewButton.dataset.draftView;
      for(const control of root.querySelectorAll('[data-draft-view]')){
        control.setAttribute('aria-pressed',String(control===viewButton));
      }
      renderSquad();
      return;
    }
    const button=event.target.closest('[data-add],[data-remove]');
    if(!button)return;
    const adding=button.hasAttribute('data-add');
    const player=byId.get(Number(button.dataset.add??button.dataset.remove));
    if(!player||(adding&&reason(player)))return;
    squad=adding?[...squad,player]:squad.filter(p=>p!==player);
    message=player.name+(adding?' added to the draft.':' removed from the draft.');
    save();
    renderSquad();
    renderPlayers();
  });
  renderSquad();
  renderPlayers();
}
