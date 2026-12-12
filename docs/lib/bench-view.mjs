import { $, $$, repo, icon, format, coloredLabel, button, dialog, saveJSON, editor } from './ui.mjs';

const metrics = [
  ['o1heap_allocate','o1heap','Allocate · 64 B','chip',0],
  ['o1heap_free','o1heap','Free · 64 B','chip',0],
  ['libcanard_loopback','libcanard','CAN FD Tx/Rx · 187 B','network',1],
  ['yyjson_export','yyjson','Serialize snapshot','json',2],
  ['xxh3_4096','xxHash','XXH3 · 4 KiB','hash',3]
];
const ranks = ['p50','p95','p99','max'];
const secPath = 'qnx8/secpol/cyphal_resmgr.secpol';
const ifsPath = 'qnx8/buildfiles/cyphal-qnx8.build';
const files = {gcc:'ci_linux_x86_64_results.json',clang:'ci_linux_x86_64_clang.json'};

function histogram(report, index) {
  const [key,name,info] = metrics[index];
  const m = report.metrics[key];
  const bounds = report.histogram_upper_ns;
  dialog(name+' · '+info,`<div class="provenance hist">
    <h3>Latency distribution</h3>
    <p>${format(report.iterations)} samples on Linux x86_64 · ${report.compiler === 'gcc' ? 'GCC' : 'Clang + ASan / UBSan'}</p>
    ${m.histogram.map((n,i)=>{
      const lower = i ? bounds[i-1]+1 : 0;
      const range = i===bounds.length-1 ? format(lower)+'+' : format(lower)+'–'+format(bounds[i]);
      const percent = 100*n/report.iterations;
      return `<div class="hist-row"><span>${range} ns</span><span class="hist-track"><i style="width:${percent}%"></i></span>
        <span>${format(n)}</span><span>${percent.toFixed(3)}%</span></div>`;
    }).join('')}
    <p>Inclusive bins · CLOCK_MONOTONIC · 1,000 warm-up iterations excluded. Timings include clock overhead and any runner scheduling delays.</p>
  </div>`);
}

function layout(run, gcc) {
  return `<div class="page-head bench-head">
    <div class="row"><h1 id="bench-heading">C11 benchmarks</h1>${coloredLabel('Verified C11 CI Benchmarks')}</div>
    <div class="segments compilers" aria-label="Compiler">
      <button data-cc="gcc">GCC</button><button data-cc="clang">Clang + ASan / UBSan</button>
    </div>
  </div>
  <article class="panel results">
    <div class="measurement-head">
      <div class="measured"><span>${icon('chip',17)}Linux x86_64</span><span>ubuntu-latest</span>
        <span>${format(gcc.iterations)} samples per operation</span></div>
      <div class="origins">
        <a href="${run}">${icon('bus',16)}Run #${gcc.run_id}${icon('external',14)}</a>
        <a href="${repo}/commit/${gcc.commit}" title="${gcc.commit}">${icon('git',16)}${gcc.commit.slice(0,8)}</a>
        <a id="raw-report" download>${icon('download',15)}Raw JSON</a>
      </div>
    </div>
    <div class="result-grid" role="group" aria-label="Measured operation latency in nanoseconds">
      <div class="result-labels measure-row">
        <span>Operation</span><span id="chart-label"></span>
        <div class="ranks">${ranks.map(r=>`<button data-rank="${r}" title="Chart ${r}">${r}${icon('down',13)}</button>`).join('')}</div>
      </div>
      <div id="distributions"></div>
    </div>
    <div class="measure-note">
      <span>${icon('info',15)}<b id="compiler-label"></b> · Select an operation for its histogram.</span>
      <span>Observed latency · No worst-case guarantee</span>
    </div>
  </article>
  <div class="evidence-grid">
    <article class="panel security">
      <div class="panel-head">
        <div class="section-title">${icon('shield',20)}<h2>QNX 8.0 security</h2></div>
        <div class="segments file-select">
          <button data-security="matrix">Abilities</button>
          <button data-security="policy">.secpol</button>
          <button data-security="ifs">.build</button>
        </div>
      </div>
      <div id="sec-view"></div>
      <div class="security-note"><span>Structural audit · qcc target pending</span>
        <a class="textlink" href="#audit">Inspect source ${icon('arrow',15)}</a></div>
    </article>
    <article class="panel diagnostic">
      <div class="panel-head">
        <div class="section-title">${icon('json',19)}<h2>yyjson diagnostic</h2></div>
        ${button('download','Export JSON','download','button primary')}
      </div>
      <div id="diag-view"></div>
    </article>
  </div>`;
}

function matrix() {
  return `<table class="ability-table">
      <thead><tr><th>procmgr_ability()</th><th>Startup</th><th>After attach</th></tr></thead>
      <tbody>${['PATHSPACE','PUBLIC_CHANNEL'].map(k=>`<tr>
        <td><button class="capability" data-ability="${k}">${k} ${icon('info',14)}</button></td>
        <td><span class="cyan">Allowed</span></td>
        <td><span class="good">${icon('lock',14)}Denied &amp; locked</span></td></tr>`).join('')}
      </tbody></table>
      <div class="path-grant"><span>allow_attach</span> cyphal_bus_t <b>/dev/cyphal0</b></div>`;
}

function details(key) {
  const desc=key==='PATHSPACE' ?
    'The startup policy permits attachment at /dev/cyphal0. No other path is listed. The resource manager drops its pathspace ability after the device is bound.' :
    'The manager creates a public dispatch channel before attaching the device. It then drops the ability to create additional public channels.';
  dialog('PROCMGR_AID_'+key,`<div class="provenance">
    <h3>Static source review</h3><p>${desc}</p>
    <p>Both abilities start with <code>nonroot</code> and <code>unlock</code>. The C path applies <code>PROCMGR_AOP_DENY</code> and <code>PROCMGR_AOP_LOCK</code> in the root and non-root domains. A failed call stops startup.</p>
    <p>Kernel enforcement requires a board policy, secpolcompile and a QNX target.</p></div>`);
}

export function initBench(catalog, reports, run) {
  const section=$('#benchmarks');
  section.innerHTML=layout(run,reports.gcc);
  let compiler='gcc', rank='p99', security='matrix';
  function results() {
    const report=reports[compiler];
    const diag=report.diagnostic;
    const largest=Math.max(...Object.values(report.metrics).map(m=>m[rank]));
    for(const el of $$('[data-cc]')) el.setAttribute('aria-pressed',el.dataset.cc===compiler);
    for(const el of $$('[data-rank]')) el.setAttribute('aria-pressed',el.dataset.rank===rank);
    $('#raw-report').href='./data/'+files[compiler];
    $('#chart-label').textContent=rank+' latency (ns)';
    $('#compiler-label').textContent=compiler==='gcc'?'GCC '+report.version:report.version.split(' (')[0]+' · ASan + UBSan';
    $('#distributions').innerHTML=metrics.map(([key,name,info,symbol,tone],i)=>{
      const m=report.metrics[key];
      const scale = 100 * m[rank] / largest;
      const suffix = key==='xxh3_4096' ? m.gb_per_s.toFixed(2)+' GB/s · 4 KiB' : info;
      return `<button class="measure-row op tone${tone}" data-metric="${i}" aria-label="${name} ${suffix}, ${ranks.map(r=>r+' '+m[r]+' ns').join(', ')}. Open histogram">
        <span class="op-label">${icon(symbol,19)}<strong>${name}</strong><span>${suffix}</span></span>
        <span class="bar-track"><i style="width:${scale}%"></i></span>
        <span class="values">${ranks.map(r=>`<span class="${r===rank?'active':''}" data-caption="${r}">${format(m[r])}</span>`).join('')}</span>
      </button>`;
    }).join('');
    $('#diag-view').innerHTML=`
      <div class="telemetry">
        <div><span>Frames</span><strong>${format(diag.frames)}</strong></div>
        <div><span>Transfers</span><strong>${format(diag.transfers)}</strong></div>
        <div><span>Peak arena</span><strong>${(diag.peak_allocated/1024).toFixed(1)} <em>KiB</em></strong></div>
      </div>
      <div class="diag-code"><div><span>invariants</span> <b>${diag.invariants}</b></div>
        <div><span>oom_count</span> <b>${diag.oom_count}</b></div>
        <div><span>xxh3_64</span> <b>${diag.xxh3_64}</b></div></div>
      <div class="diag-note"><span>CI loopback snapshot</span><button class="textlink" data-act="preview">View JSON ${icon('code',16)}</button></div>`;
  }
  function showSecurity() {
    for(const el of $$('[data-security]')) el.setAttribute('aria-pressed',el.dataset.security===security);
    if (security==='matrix') $('#sec-view').innerHTML=matrix();
    else {
      $('#sec-view').innerHTML=`<div class="editor" id="config" tabindex="0" aria-label="QNX artifact preview"></div>
        <button class="square bare" data-expand="config" aria-label="Expand QNX artifact">${icon('expand',16)}</button>`;
      const file = security==='ifs'?ifsPath:secPath;
      editor('config',catalog.files[file],file);
    }
  }
  section.addEventListener('click',e=>{
    const target=e.target.closest('button');
    if (!target) return;
    const d=target.dataset;
    if(d.cc) {compiler=d.cc;results()}
    if(d.rank) {rank=d.rank;results()}
    if(d.security) {security=d.security;showSecurity()}
    if(d.ability) details(d.ability);
    if(d.metric!==undefined) histogram(reports[compiler],Number(d.metric));
    if(d.act==='download') saveJSON('cyphal-yyjson-'+compiler+'.json',JSON.stringify(reports[compiler].diagnostic)+'\n');
    if(d.act==='preview') dialog('yyjson · Linux CI snapshot',`<div class="provenance"><pre class="snapshot">${JSON.stringify(reports[compiler].diagnostic,null,2)}</pre></div>`);
  });
  results();
  showSecurity();
}
