// Full-screen panels: the title card with both teams and the controls, and the full-time
// report with the result, the scorers and the match statistics.

const $ = (id) => document.getElementById(id);

export function showTitle(world, onStart) {
  const el = $('title');
  const t = world.teams;
  const roster = (team) =>
    team.players.map((p) => `<li><b style="background:${team.kit.shirt}">${p.number}</b>${p.name}</li>`).join('');
  $('title-home').innerHTML = `<h3 style="--c:${t.home.kit.shirt}">${t.home.name}</h3><ul>${roster(t.home)}</ul>`;
  $('title-away').innerHTML = `<h3 style="--c:${t.away.kit.shirt}">${t.away.name}</h3><ul>${roster(t.away)}</ul>`;
  el.classList.add('show');
  const go = (e) => {
    if (e.type === 'keydown' && !['Enter', 'Space'].includes(e.code)) return;
    el.classList.remove('show');
    window.removeEventListener('keydown', go);
    $('start-btn').removeEventListener('click', go);
    onStart();
  };
  window.addEventListener('keydown', go);
  $('start-btn').addEventListener('click', go);
}

export function hideTitle() {
  $('title').classList.remove('show');
}

export function showFulltime(world, onAgain) {
  const m = world.match;
  const t = world.teams;
  const s = m.stats;
  const win = m.score.home === m.score.away ? 'A draw!' : `${m.score.home > m.score.away ? t.home.name : t.away.name} win!`;
  const goals = m.goals
    .map((g) => `<li style="--c:${t[g.team].kit.shirt}">${g.minute} ${g.scorer ? g.scorer.name : '?'}${g.ownGoal ? ' (og)' : ''}</li>`)
    .join('');
  const row = (label, a, b) => `<tr><td>${a}</td><th>${label}</th><td>${b}</td></tr>`;
  $('ft-body').innerHTML = `
    <div class="ft-score"><span style="--c:${t.home.kit.shirt}">${t.home.short}</span><b>${m.score.home} - ${m.score.away}</b><span style="--c:${t.away.kit.shirt}">${t.away.short}</span></div>
    <div class="ft-win">${win}</div>
    <ul class="ft-goals">${goals || '<li>No goals</li>'}</ul>
    <table class="ft-stats">
      ${row('Possession', `${m.possessionShare('home')}%`, `${m.possessionShare('away')}%`)}
      ${row('Shots (on target)', `${s.home.shots} (${s.home.onTarget})`, `${s.away.shots} (${s.away.onTarget})`)}
      ${row('Passes completed', `${s.home.passesDone}/${s.home.passes}`, `${s.away.passesDone}/${s.away.passes}`)}
      ${row('Tackles won', s.home.tackles, s.away.tackles)}
    </table>`;
  const el = $('fulltime');
  el.classList.add('show');
  const again = (e) => {
    if (e.type === 'keydown' && e.code !== 'Enter') return;
    el.classList.remove('show');
    window.removeEventListener('keydown', again);
    $('again-btn').removeEventListener('click', again);
    onAgain();
  };
  window.addEventListener('keydown', again);
  $('again-btn').addEventListener('click', again);
}
