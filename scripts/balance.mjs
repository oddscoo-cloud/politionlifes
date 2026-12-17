import { createServer } from 'vite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const routes = JSON.parse(readFileSync('docs/government-routes.json', 'utf8'));
const vite = await createServer({
  configFile: false,
  logLevel: 'silent',
  server: { middlewareMode: true },
  appType: 'custom',
});
try {
  const load = (name) => vite.ssrLoadModule('/src/sim/' + name + '.ts');
  const { createStory, applyChoice, beginTerm, currentScenario, dispatchCommand } = await load('game');
  const { agendaOptions } = await load('government');
  const { careers } = await load('society');
  const { legacy } = await load('legacy');
  const { nextRandom } = await load('random');
  const countries = ['valley', 'port', 'capital'];
  const results = { campaign: {}, strategies: {}, endings: {}, saturation: {}, cards: {}, reachable: {} };
  function count(obj, key) {
    obj[key] = (obj[key] ?? 0) + 1;
  }
  for (const country of countries) {
    let paths = 0,
      wins = 0,
      probability = 0;
    function visit(s, p) {
      if (s.phase !== 'campaign') {
        paths++;
        if (s.phase === 'election') {
          wins++;
          probability += p;
        }
        return;
      }
      for (const id of s.answerOrder) visit(applyChoice(s, id), p / s.answerOrder.length);
    }
    visit(createStory({ name: 'Тест', background: 'Мэр города' }, routes.agendas[0].slice(0, 3), 1, country), 1);
    results.campaign[country] = { paths, wins, probability };
  }
  for (const country of countries)
    for (const route of routes.agendas)
      for (const background of Object.keys(careers))
        for (let seed = 1; seed <= 10; seed++)
          for (const policy of ['first', 'random', 'trust', 'reforms']) {
            const ids = route.slice(0, 3),
              trace = [];
            try {
              let s = createStory({ name: 'Тест', background }, ids, seed, country);
              for (const id of routes.campaign) s = applyChoice(s, id);
              s = beginTerm(s);
              const summary = (results.strategies[policy] ??= {
                runs: 0,
                budget: 0,
                empty: 0,
                rejections: 0,
                completed: [0, 0, 0, 0],
              });
              let rng = seed;
              const choose = (options, score) => {
                assert(options.length > 0);
                if (policy === 'random') {
                  const r = nextRandom(rng);
                  rng = r.state;
                  return options[Math.floor(r.value * options.length)];
                }
                if (policy === 'trust' || policy === 'reforms')
                  return options.reduce((a, b) => (score(b) > score(a) ? b : a));
                return options[0];
              };
              const saturated = new Set(Object.keys(s.stats));
              for (let month = 0; month < 48; month++) {
                if (s.step === 'agenda') {
                  const options = agendaOptions(s).filter((o) => o.cost <= s.stats.budget);
                  const id =
                    policy === 'reforms' ? route[month / 3] : choose(options, (o) => o.delta.trust ?? 0).id;
                  trace.push(id);
                  s = dispatchCommand(s, { kind: 'agenda', id, expectedRevision: s.revision });
                }
                assert.equal(s.step, 'choice');
                const card = currentScenario(s);
                const options = s.answerOrder
                  .map((id) => card.choices.find((c) => c.id === id))
                  .filter((c) => s.stats.budget + (c.changes.budget ?? 0) >= 0);
                assert(options.length >= 2);
                const answer = choose(options, (c) =>
                  policy === 'reforms'
                    ? (c.changes.budget ?? 0) * 10 + (c.changes.parliament ?? 0)
                    : (c.changes.trust ?? 0)
                );
                trace.push(answer.id);
                count(results.cards, s.activeCardId);
                s = applyChoice(s, answer.id);
                assert.equal(s.month, month + 1);
                if (month >= 36) for (const k of saturated) if (s.stats[k] !== 100) saturated.delete(k);
              }
              assert.equal(s.phase, 'finished');
              assert.equal(new Set(s.usedIds.slice(6)).size, 48);
              assert.equal(s.pending.length + s.obligations.length, 0);
              const outcome = legacy(s);
              if (policy === 'reforms' && outcome.done === 3)
                results.reachable[country + '-' + ids.join('-')] ??= { background, seed, trace };
              summary.runs++;
              summary.budget += s.stats.budget;
              summary.empty += Number(s.stats.budget === 0);
              summary.completed[outcome.done]++;
              summary.rejections += s.bills.filter((b) => b.status === 'rejected').length;
              count(results.endings, outcome.headline);
              for (const key of saturated) count(results.saturation, key);
            } catch (error) {
              console.error({ country, ids, background, seed, policy, trace });
              throw error;
            }
          }
  console.log(JSON.stringify(results));
  assert.equal(Object.keys(results.reachable).length, 60);
} finally {
  await vite.close();
}
