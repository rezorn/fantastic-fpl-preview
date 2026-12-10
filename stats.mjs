export const net = week => week?.points == null || week.hit == null ? null : week.points - week.hit;
export const bench = week => week?.chip === 'bboost' ? 0 : week?.bench ?? null;
export const captain = (picks, live, names) => {
  const pick = picks.find(p => p.is_captain && p.multiplier > 1)
    ?? picks.find(p => p.is_vice_captain && p.multiplier > 1);
  if (pick && live[pick.element] != null) return {name: names[pick.element] ?? 'Unknown player', points: live[pick.element] * pick.multiplier};
  return picks.length && !pick ? {name: 'No effective captain', points: 0} : null;
};
export function rank(rows, ascending = false) {
  let place = 0;
  return [...rows].sort((a,b) => a.value == null ? (b.value == null ? 0 : 1)
    : b.value == null ? -1 : (ascending ? a.value-b.value : b.value-a.value))
    .map((row,i,sorted) => {
      if (i === 0 || sorted[i-1].value !== row.value) place = i+1;
      return {...row, rank: row.value == null ? null : place};
    });
}
export const totals = (values, expected = values.length) => expected && values.length === expected && values.every(v => v != null)
  ? values.reduce((a,b) => a+b,0) : null;
export const finalWeeks = data => data.events.filter(e => e.final && e.id >= data.start).map(e => e.id);
export const scores = (data, gw) => rank(data.teams.map(team => ({team,value:net(team.weeks[gw])})));
export const winners = (data, gw) => {
  if (!finalWeeks(data).includes(gw)) return [];
  const results = scores(data,gw);
  return results.some(r => r.value == null) ? [] : results.filter(r => r.rank === 1);
};
export function wins(data) {
  const weeks = finalWeeks(data);
  const complete = weeks.map(gw => winners(data,gw)).filter(group => group.length);
  return rank(data.teams.map(team => ({
    team, value: complete.filter(group => group.some(r => r.team === team)).length,
    shared: complete.filter(group => group.length > 1 && group.some(r => r.team === team)).length
  })));
}
export function historic(data, gw) {
  return rank(data.teams.map(team => {
    const row = team.weeks[gw];
    const baseline = data.start === 1 ? 0 : team.weeks[data.start-1]?.total;
    return {team,value: row?.total == null || baseline == null ? null : row.total-baseline};
  }));
}
