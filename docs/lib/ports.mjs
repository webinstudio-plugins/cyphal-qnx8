import { $, $$, repo, icon, editor, dialog } from './ui.mjs';

const descriptions = {
  o1heap:['chip', 'Constant-time allocator', 'O(1) allocation and release from a fixed arena.'],
  libcanard:['network', 'Cyphal / CAN FD transport', 'Publish, subscribe and exchange RPCs over CAN FD.'],
  yyjson:['json', 'JSON parser & serializer', 'Parse and serialize diagnostic snapshots in a caller-owned pool.'],
  xxHash:['hash', 'Frame integrity checksums', 'Compute deterministic, non-cryptographic XXH3_64bits checksums.']
};
const fileNames = ['common.mk','qnx.nto.toolchain.cmake','CMakeLists.txt','base_testsuite.sh'];
const nativePath = 'src/qnx_resmgr/cyphal_resmgr.c';
const auditFiles = [
  ['Resmgr attach',nativePath,'resmgr_attach(dpp'],
  ['I/O handlers',nativePath,'io.read ='],
  ['Registered pulses',nativePath,'MsgDeliverEvent('],
  ['Ability drop',nativePath,'procmgr_ability('],
  ['Security policy','qnx8/secpol/cyphal_resmgr.secpol','allow_attach'],
  ['IFS fragment','qnx8/buildfiles/cyphal-qnx8.build','on -T cyphal_bus_t'],
];

export function initPorts(catalog) {
  const { packages,files,baseline } = catalog;
  let selected=packages[0], file='common.mk', check=0;
  const official = 'https://github.com/qnx-ports/build-files/tree/' + baseline.commit + '/ports';
  const root = () => 'ports/' + selected.name + '/';
  $('#baseline').href=official;
  $('#baseline').innerHTML = `<span>${icon('branch',16)}<strong>${baseline.count} ports compared</strong>${icon('external',14)}</span>
    <small>All four absent from the pinned qnx-ports tree.</small>`;
  $('#libraries').innerHTML = packages.map(({name,tag},i)=>{
    const [symbol,detail]=descriptions[name];
    return `<button class="library-row tone${i}" data-lib="${name}" aria-pressed="false">
      <span class="lib-icon">${icon(symbol,26)}</span>
      <span class=" lib-info"><span class="lib-top"><strong>${name}</strong><span class="version">${tag}</span></span>
      <span class="lib-copy">${detail}</span></span>${icon('right',17)}</button>`;
  }).join('');
  $('#file-tabs').innerHTML=fileNames.map(name=>`<button data-file="${name}">${name}</button>`).join('');
  function showRecipe() {
    for(const el of $$('[data-file]')) el.setAttribute('aria-pressed',el.dataset.file===file);
    const path=root()+file;
    editor('recipe', files[path],path);
    $('#recipe-path').innerHTML=icon('folder',16) + path;
  }
  function showPort() {
    const { name,license,repo:upstream,tag }=selected;
    for (const el of $$('[data-lib]')) el.setAttribute('aria-pressed',el.dataset.lib===name);
    $('#selected-port').innerHTML=`<div class="selected-title"><h2>${name}</h2><span class="license">${license}</span>
      <button class="proof" data-provenance>${icon('verified',15)} SHA-256 verified</button></div>
      <span class="selected-description">${descriptions[name][2]}</span>`;
    $('#port-ref').innerHTML=`<a class="source-link" href="https://github.com/${upstream}/releases/tag/${tag}">Upstream ${icon('external',16)}</a>`;
    showRecipe();
  }
  $('#libraries').addEventListener('click',e=>{
    const el=e.target.closest('[data-lib]');
    if(!el) return;
    selected=packages.find(p=>p.name===el.dataset.lib);
    showPort();
  });
  $('#file-tabs').addEventListener('click',e=>{
    const el=e.target.closest('[data-file]');
    if (!el) return;
    file=el.dataset.file;
    showRecipe();
  });
  $('#selected-port').addEventListener('click',e=>{
    if (!e.target.closest('[data-provenance]')) return;
    const {name,tag,repo:origin,commit,files:inputs}=selected;
    dialog(name+' · '+tag,`<div class="provenance">
      <h3>Upstream integrity</h3><p>CI verified the SHA-256 checksum of each vendored file. Click a file to inspect the original bytes at the pinned revision.</p>
      <a href="https://github.com/${origin}/commit/${commit}" class="source-link">${icon('git',16)}${commit}${icon('external',16)}</a>
      ${inputs.map(f=>`<div class="proof-file"><a href="https://github.com/${origin}/blob/${commit}/${f.upstream}">
        ${icon('verified',16)}${f.upstream}${icon('external',14)}</a><code>${f.sha256}</code></div>`).join('')}
      <a class="textlink" href="${repo}/blob/main/THIRD_PARTY_LICENSES.md">License ledger ${icon('external',16)}</a></div>`);
  });
  showPort();

  function audit() {
    const rows = [...auditFiles,...fileNames.map(name=>[name,root()+name,''])];
    $('#audit').innerHTML=`
      <div class="page-head"><div><a class="back" href="#ports">${icon('back',15)}Port pack / ${selected.name}</a>
        <h1 id="audit-heading">QNX integration audit</h1></div>
        <span class="badge amber">${icon('shield',16)}Structural checks only</span></div>
      <div class="audit-layout">
        <aside class="panel audit-steps">
          <h2>QNX OS 8.0</h2>
          ${rows.map(([label],i)=>`${i===6 ? '<h2>'+selected.name+' recipe</h2>' : ''}
            <button data-check="${i}">${icon('verified',16)}${label}${icon('right',15)}</button>`).join('')}
          <a class="textlink" href="${repo}/blob/main/scripts/audit_qnx.mjs">Audit script ${icon('external',16)}</a>
        </aside>
        <article class="panel audit-source">
          <div class="code-header"><span class="path" id="audit-path"></span>
            <button class="bare copy" data-copy="review">${icon('copy',16)}Copy</button>
            <button class="bare square" data-expand="review" aria-label="Expand source">${icon('expand',16)}</button>
          </div>
          <div class="editor" id="review" tabindex="0" aria-label="QNX audit source"></div>
          <div class="code-foot"><span>QNX SDP 8.0 · aarch64le / x86_64</span>
             <a class="textlink" id="open-source">View source ${icon('external',15)}</a></div>
        </article>
      </div>`;
    function display() {
      for (const el of $$('[data-check]')) el.setAttribute('aria-pressed',+el.dataset.check===check);
      const [,path,mark]=rows[check];
      $('#audit-path').innerHTML=icon('file',17)+path;
      $('#open-source').href=repo+'/blob/main/'+path;
      editor('review',files[path],path,mark);
    }
    for (const el of $$('[data-check]')) el.addEventListener('click',()=>{
      check=+el.dataset.check;
      display();
    });
    display();
  }
  return audit;
}
