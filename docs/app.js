import { $, $$, repo, setupUI } from './lib/ui.mjs';
import { packageArt } from './lib/package-art.mjs';
import { initPorts } from './lib/ports.mjs';
import { initBus } from './lib/bus-view.mjs';
import { initBench } from './lib/bench-view.mjs';

async function json(file) {
  const r = await fetch('./data/' + file);
  if (!r.ok) throw new Error(file + ' unavailable');
  return r.json();
}

async function boot() {
  setupUI();
  const [catalog,gcc,clang] = await Promise.all([
    json('catalog.json'), json('ci_linux_x86_64_results.json'), json('ci_linux_x86_64_clang.json')
  ]);
  const run = repo + '/actions/runs/' + gcc.run_id;
  $('#ci-link').href=run;
  $('.art').innerHTML=packageArt();
  const audit=initPorts(catalog);
  const bus=initBus(gcc);
  initBench(catalog,{gcc,clang},run);
  const views = {ports:'Port pack',bus:'Bus simulator',benchmarks:'Benchmarks & security',audit:'QNX integration audit'};
  function navigate() {
    const key=location.hash.slice(1);
    if (key === 'main' && document.body.dataset.view) { $('#main').focus(); return; }
    const page=Object.hasOwn(views,key) ? key : 'ports';
    for (const name of Object.keys(views)) $('#'+name).hidden = name!==page;
    for (const link of $$('[data-page]')) {
      if (link.dataset.page === (page==='audit' ? 'ports' : page)) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    if (page==='audit') audit();
    bus(page==='bus');
    document.title='CyphalQNX 8.0 · ' + views[page];
    document.body.dataset.view=page;
    window.scrollTo(0,0);
  }
  window.addEventListener('hashchange',navigate);
  navigate();
  document.body.dataset.ready='true';
}
boot().catch(error=>{
  console.error(error);
  $('#main').textContent='Workbench data could not be loaded. Reload this page from GitHub Pages or a local HTTP server.';
});
