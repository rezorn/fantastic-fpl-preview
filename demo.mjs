const teams = [
  ['Saka Potatoes','Adam Nash','SP','#cefa63'],
  ['Ctrl Alt De Ligt','Sam Patel','CA','#a9a0ff'],
  ['The Press Merchants','Mo Ali','PM','#ffb676'],
  ['Expected Banter','Josh Reed','XB','#81dec5'],
  ['Haaland Oates','Ben Carter','HO','#f49db7'],
  ['No Kane No Gain','Alex Wong','NK','#87b6ff'],
  ['Sunday League XI','Dan Brooks','SL','#ffd972'],
  ['The Salah Files','Jamie Cole','SF','#b0aeff'],
  ['Net Six and Chill','Chris Bell','NS','#79d7bb'],
  ['Gegenpress FC','Ravi Shah','GF','#ff9c83'],
  ['The Low Block','Tariq Khan','LB','#bbc9e4'],
  ['Route One Rovers','Lee Grant','RO','#9bdf69']
];
const names = ['Bukayo Saka','Erling Haaland','Mohamed Salah','Cole Palmer','Bryan Mbeumo'];
export default {
  name:'Fantastic FPL', demo:true, updated:'2026-12-09T14:30:00Z', start:1,
  events:Array.from({length:14},(_,i)=>({id:i+1,final:true})),
  teams:teams.map(([name,manager,initials,color],i) => {
    let total=0;
    const weeks={};
    for(let gw=1;gw<=14;gw++){
      const hit=(gw+i*2)%7===0 ? (i%4===0?8:4) : 0;
      const baseline = i===0 ? (gw*7%17)+69 : 40+(gw*37+i*39+gw*i*13)%44;
      let net=baseline;
      if(gw===14) net=i===1?96:i===2?91:i===0?79:48+(i*7)%30;
      if(gw===8 && i<2) net=92;
      total+=net;
      const chip=gw===9 && i===2?'bboost':gw===12 && i===1?'3xc':null;
      weeks[gw]={points:net+hit,hit,total,chip,bench:(gw*7+i*3)%18,
        captain:{name:names[(gw+i)%names.length],points:(2+(gw*3+i*5)%15)*(chip==='3xc'?3:2)}};
    }
    return {id:i+1,name,manager,initials,color,total,weeks};
  })
};
