const goalPoints={1:10,2:6,3:5,4:4};
const cleanPoints={1:4,2:4,3:1,4:0};
const attackFactors=[0,1.48,1.18,1,.76,.59];
const concededRates=[0,.66,.93,1.32,1.78,2.24];
const positions=[1,2,3,4];

export function projections(feed){
  const fixtures=new Map();
  for(const f of feed.fixtures){
    for(const [club,opponent,difficulty,home] of [
      [f.home,f.away,f.homeDifficulty,true],[f.away,f.home,f.awayDifficulty,false]
    ]){
      const list=fixtures.get(club)??[];
      list.push({gw:f.gw,opponent,difficulty,home});
      fixtures.set(club,list);
    }
  }
  return feed.players.filter(p=>positions.includes(p.pos)&&p.price>0).map(p=>{
    const matches=Math.max(1,feed.played);
    const per90=p.minutes/90;
    const start=Math.min(1,(p.starts??0)/matches);
    const cameo=Math.max(0,Math.min(1-start,(per90-start*.88)/.25));
    const availability=p.chance!=null?p.chance/100:p.status==='a'?1:p.status==='d'?.5:0;
    const rate=(value,prior)=>((Number(value)||0)+prior*3)/(per90+3);
    const rounds=feed.upcoming.map((gw,i)=>{
      const games=(fixtures.get(p.team)??[]).filter(f=>f.gw===gw);
      const chance=i===0?availability:p.status==='u'||p.status==='n'?0:availability+(1-availability)*i*.18;
      const points=games.reduce((total,f)=>{
        const difficulty=f.difficulty||3;
        const attack=attackFactors[difficulty]*(f.home?1.08:.92);
        const against=concededRates[difficulty]*(f.home?.91:1.09);
        const attackPoints=(rate(p.goals,.08)*goalPoints[p.pos]+rate(p.assists,.08)*3)*attack;
        const defence=cleanPoints[p.pos]*Math.exp(-against);
        const conceded=p.pos<=2?against/2-(1-Math.exp(-2*against))/4:0;
        const saves=p.pos===1?rate(p.saves,2.5)/3:0;
        return total+Math.max(0,chance*(2*start+cameo+(start*.88+cameo*.23)*(attackPoints+saves+rate(p.bonus,.2)-.14)+start*(defence-conceded)));
      },0);
      return {gw,points,games};
    });
    return {...p,rounds,expectedMinutes:Math.round((start*79+cameo*21)*availability),
      total:rounds.reduce((sum,r)=>sum+r.points,0)};
  });
}

const formations=[[3,4,3],[3,5,2],[4,3,3],[4,4,2],[4,5,1],[5,2,3],[5,3,2],[5,4,1]];
export function bestXI(squad,round){
  const groups=positions.map(pos=>squad.filter(p=>p.pos===pos).sort((a,b)=>b.rounds[round].points-a.rounds[round].points));
  return formations.reduce((best,formation)=>{
    const counts=[1,...formation];
    if(counts.some((count,i)=>groups[i].length<count))return best;
    const players=groups.flatMap((group,i)=>group.slice(0,counts[i]));
    const points=players.reduce((sum,p)=>sum+p.rounds[round].points,0);
    return !best||points>best.points?{players,points}:best;
  },null);
}

export function transferIdeas(squad,pool,bank,free,sellingPrices,horizon){
  const budget=Number(bank);
  const freeMoves=Number(free);
  if(!horizon||squad.length!==15||new Set(squad.map(p=>p.id)).size!==15)return null;
  const xi=Array.from({length:horizon},(_,i)=>bestXI(squad,i));
  if(xi.some(x=>!x))return null;
  const baseline=xi.reduce((sum,x)=>sum+x.points,0);
  const hit=freeMoves>0?0:4;
  const have=new Set(squad.map(p=>p.id));
  const clubs=Object.fromEntries([...new Set(squad.map(p=>p.team))].map(team=>[team,squad.filter(p=>p.team===team).length]));
  const moves=[];
  squad.forEach((out,index)=>{
    const selling=sellingPrices.get(out.id)??out.price;
    for(const incoming of pool){
      if(incoming.pos!==out.pos||have.has(incoming.id)||incoming.price>budget+selling||incoming.total<=0)continue;
      if(Object.entries({...clubs,[incoming.team]:clubs[incoming.team]??0}).some(([club,count])=>
        count+(String(incoming.team)===club?1:0)-(String(out.team)===club?1:0)>3))continue;
      const modified=squad.with(index,incoming);
      const projection=Array.from({length:horizon},(_,i)=>bestXI(modified,i).points).reduce((sum,value)=>sum+value,0);
      moves.push({out,incoming,gain:projection-baseline-hit,remaining:budget+selling-incoming.price});
    }
  });
  return {baseline,hit,moves:moves.sort((a,b)=>b.gain-a.gain).slice(0,5)};
}
