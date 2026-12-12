import { $, icon, format, coloredLabel, button, dialog, notify, saveJSON } from './ui.mjs';
import { BusTwin, presets } from './cyphal-sim.mjs';

const hex = (value,n=2) => value.toString(16).toUpperCase().padStart(n,'0');
const kib = n => (n/1024).toFixed(1);
const role = { 42:'actuator', 17:'safety', 88:'lidar' };
const palette = [['safety','Safety'],['actuator','Actuator'],['lidar','Lidar'],['rx','RX'],['fragment','Stress'],['free','Free']];
const control = (id,label,svg) => `<button class="cmd" data-act="${id}">${icon(svg,15)}${label}</button>`;

function compactFlow() {
  return `<svg class="compact-flow" viewBox="0 0 330 213" role="img" aria-label="Three simulated CAN FD nodes, QNX resource manager, client and fault pulse">
    <g font-size="12.5" fill="#dae5f1" font-weight="500">
      ${[[17,'SafetyMonitor'],[42,'ActuatorController'],[88,'LidarTelemetry']].map(([id,name],i)=>`
        <g class="${role[id]}" transform="translate(0 ${i*43})">
          <rect x="2" y="5" width="157" height="33" rx="6" stroke="#34414d" fill="#151d25"/>
          <text x="12" y="26" fill="var(--tile)">${id}</text>
          <text x="36" y="26">${name}</text>
          <path d="M159 21H176V${64 - 43*i}H193" stroke="var(--tile)" fill="none" stroke-width="1.5"/>
          <circle cx="159" cy="21" r="3" fill="var(--tile)"/>
        </g>`).join('')}
      <g text-anchor="middle">
        <rect x="193" y="24" width="135" height="80" rx="8" fill="#211e19" stroke="#b37f42"/>
        <text x="260" y="59" fill="#ffb445" font-family="Mono,monospace">/dev/cyphal0</text>
        <text x="260" y="80">Resource manager</text>
        <path d="M60 170V144H218V105" fill="none" stroke="#62d6ed" stroke-width="1.6"/>
        <path d="M214 111 218 105 222 111" fill="none" stroke="#62d6ed" stroke-width="2"/>
        <text x="119" y="160" fill="#62d6ed">devctl()</text>
        <rect x="3" y="171" width="116" height="35" rx="6" fill="#14242b" stroke="#3d5563"/>
        <text x="61" y="193" fill="#a7edfb">Client</text>
        <path d="M284 105V171" class="pulse-line" stroke-dasharray="4 4" stroke-width="1.6"/>
        <path d="M280 164 284 170 288 164" class="pulse-line" stroke-width="2" fill="none"/>
        <text x="264" y="133" class="pulse-fill" text-anchor="end" font-size="11">MsgDeliverEvent</text>
        <rect x="211" y="171" width="116" height="35" rx="6" class="pulse-line" fill="#151d25"/>
        <text x="269" y="193" class="pulse-fill">Pulse</text>
      </g>
    </g>
  </svg>`;
}

function flowDiagram() {
  const nodes = [[17,'SafetyMonitor',27],[42,'ActuatorController',85],[88,'LidarTelemetry',143]];
  return `<svg class="flow" viewBox="0 0 620 170" role="img" aria-label="Modeled CAN FD traffic between three nodes and the resource manager. Clients send devctl commands and receive fault pulses through MsgDeliverEvent.">
    <defs>
      <pattern id="dots" patternUnits="userSpaceOnUse" width="13" height="13"><circle cx="1" cy="1" r=".75" fill="#303d49"/></pattern>
      <marker id="cyan-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5 0 10Z" fill="#63d7ed"/></marker>
      <marker id="fault-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5 0 10Z" class="pulse-fill"/></marker>
    </defs>
    <rect width="620" height="170" fill="url(#dots)"/>
    ${nodes.map(([id,name,y])=>{
      const path = `M190 ${y} H215 Q225 ${y} 225 ${(85+y)/2} T235 85 H267`;
      return `<g class="node ${role[id]}">
        <rect x="1" y="${y-20}" width="188" height="40" rx="7" fill="#151d25" stroke="#394450"/>
        <rect x="11" y="${y-12}" width="30" height="24" rx="5" fill="currentColor" opacity=".11"/>
        <text x="26" y="${y+4.5}" fill="currentColor" text-anchor="middle" class="flow-mono">${id}</text>
        <text x="51" y="${y+5}" fill="#e0e9f2">${name}</text>
        <path d="${path}" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".62"/>
        <path d="${path}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="7 75" class="travel"/>
        <circle cx="190" cy="${y}" r="3.3" fill="currentColor"/>
      </g>`;
    }).join('')}
    <g text-anchor="middle">
      <rect x="260" y="34" width="168" height="102" rx="10" fill="#1f1d1b" stroke="#c48d45" stroke-width="1.3"/>
      <g fill="none" stroke="#ffb445" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" transform="translate(331 47)">
        <path d="m13 1 12 6-12 6L1 7Zm-12 11 12 6 12-6M1 17l12 6 12-6"/>
      </g>
      <text x="344" y="95" class="flow-mono device" fill="#ffbd60">/dev/cyphal0</text>
      <text x="344" y="116" fill="#c6cbd2" font-size="13">Resource manager</text>
      <path d="M527 30H473Q461 30 461 42V52Q461 61 451 61H428" stroke="#63d7ed" stroke-width="1.7" fill="none" marker-end="url(#cyan-arrow)"/>
      <text x="474" y="18" class="flow-mono" fill="#63d7ed">devctl()</text>
      <rect x="528" y="10" width="91" height="40" rx="7" stroke="#3d5563" fill="#14242b"/>
      <text x="573" y="35" fill="#a7edfb">Client</text>
      <path d="M428 108h24q9 0 9 10v11q0 10 11 10h54" class="pulse-line" fill="none" stroke-width="1.8" stroke-dasharray="5 4" marker-end="url(#fault-arrow)"/>
      <rect x="528" y="119" width="91" height="40" rx="7" fill="#151d25" class="pulse-line"/>
      <text x="573" y="144" class="pulse-fill">Pulse</text>
      <text x="533" y="101" class="flow-mono pulse-fill">MsgDeliverEvent</text>
    </g>
  </svg>`;
}

function shell(p99) {
  return `<div class="page-head bus-head">
    <div class="row"><h1 id="bus-heading">Cyphal bus simulator</h1>
    ${coloredLabel('Interactive Browser Twin','cyan','bus')}</div>
    <a class="textlink" href="#benchmarks">${icon('verified',16)}Verified C11 CI Benchmarks${icon('arrow',16)}</a>
  </div>
  <div class="toolbar">
    <label class="select-wrap" for="scenario">
      <span>${icon('grid',16)}Scenario</span>
      <select id="scenario" aria-label="Scenario">${presets.map(p=>`<option value="${p.key}">${p.name}</option>`).join('')}</select>
      ${icon('down',17)}
    </label>
    <div class="transport">
      <span class="live" id="running-state"></span>
      <button id="run" class="button primary" data-act="play"></button>
      ${button('step','Step','step')}
      ${button('reset','Reset','reset')}
    </div>
  </div>
  <div class="sim-grid">
    <article class="panel arena">
      <div class="panel-head"><div class="section-title">${icon('chip',20)}<h2>o1heap arena</h2><span class="counter">64 KiB</span></div>
        <button id="holds" data-act="invariants"></button>
      </div>
      <div class="arena-body">
        <div class="memory-stats">
          <div><span>Allocated</span><strong id="used"></strong></div>
          <div><span>Peak</span><strong id="peak"></strong></div>
          <div><span>OOMs</span><strong class="good" id="oom"></strong></div>
          <div><span>Linux p99 · alloc</span><strong class="amber">${p99} <em>ns</em></strong></div>
        </div>
        <div id="tiles" role="img" aria-label="Modeled 64 KiB arena, 128 bytes per tile"></div>
        <div class="legend">${palette.map(([key,label])=>`<span class="${key}"><i></i>${label}</span>`).join('')}</div>
      </div>
    </article>
    <article class="panel ipc">
      <div class="panel-head"><div class="section-title">${icon('network',20)}<h2>QNX pulse flow</h2></div>
        <span id="pulse-count" class="mono"></span></div>
      <div class="diagram">${flowDiagram()}${compactFlow()}</div>
      <div class="cmds">${control('stats','GET_STATS','chart')}${control('reset-peak','RESET_PEAK','reset')}${control('export','EXPORT_JSON','download')}</div>
    </article>
  </div>
  <article class="panel trace">
    <div class="panel-head">
      <div class="section-title">${icon('bus',20)}<h2>CAN FD frames</h2><span class="counter" id="frame-total"></span></div>
      <div class="row integrity"><span class="mono">${icon('shield',16)} XXH3_64bits</span>
        <button class="button alert" data-act="corrupt" id="corrupt" aria-label="Corrupt 1 Bit / Tamper Check">${icon('bolt',16)}Corrupt 1 bit</button>
      </div>
    </div>
    <div id="rejection" role="status" hidden></div>
    <div class="frame-wrap"><table>
      <thead><tr>${['Seq','CAN ID','Source','Dest','Priority','TID','Part','Bytes','XXH3 checksum','State'].map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody id="frames"></tbody>
    </table></div>
  </article>`;
}

export function initBus(gcc) {
  const bus = $('#bus');
  bus.innerHTML=shell(gcc.metrics.o1heap_allocate.p99);
  const tiles=Array.from({length:512},(_,i)=>{
    const el=document.createElement('i');
    el.title=(i*128).toString(16).padStart(4,'0');
    return el;
  });
  $('#tiles').append(...tiles);
  const labels=['Seq','CAN ID','Source','Dest','Priority','TID','Part','Bytes','XXH3 checksum','State'];
  const cells = Array.from({length:6},(_,index)=>{
    const tr=document.createElement('tr');
    $('#frames').append(tr);
    return labels.map(label=>{
      const td=document.createElement('td');
      td.dataset.label=label;
      if (label==='Seq') td.innerHTML=`<button class="seq" data-frame="${index}" title="Inspect CAN FD bytes"></button>`;
      tr.append(td);
      return td;
    });
  });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let sim=new BusTwin(), running=!reduced, active=false;
  function paint() {
    const s=sim.devctl('GET_STATS');
    const halted=!!sim.fault;
    bus.classList.toggle('fault',halted);
    bus.classList.toggle('paused',!running);
    const virtual=sim.ticks * sim.preset.cadence / 1000;
    $('#running-state').innerHTML=`<i class="led"></i>${halted?'Rejected':running?'Running':'Paused'}<span>Sim ${format(virtual)} ms</span>`;
    $('#run').innerHTML=icon(running?'pause':'play',15)+(running?'Pause':'Run');
    $('#used').innerHTML=kib(s.allocated)+' <em>KiB</em>';
    $('#peak').innerHTML=kib(s.window_peak)+' <em>KiB</em>';
    $('#oom').textContent=s.oom_count;
    $('#holds').innerHTML=s.invariants ? icon('verified',16)+'Invariants hold' : icon('alert',16)+'Invariant fault';
    $('#holds').className=s.invariants?'good':'danger';
    $('#holds').title='Browser model of o1heapDoInvariantsHold() · Inspect the check';
    $('#pulse-count').textContent=format(sim.pulses)+' fault pulse'+(sim.pulses===1?'':'s');
    $('#frame-total').textContent=format(sim.sequence);
    sim.arena.tiles().forEach((c,i)=>{
      if (tiles[i].className!==c) {
        tiles[i].className=c;
        tiles[i].title='0x'+hex(128*i,4)+' · '+c+' · 128 B tile';
      }
    });
    cells.forEach((row,i)=>{
      const f=sim.frames[i];
      const values=['#'+String(f.seq).padStart(5,'0'),'0x'+hex(f.id,8),f.source+'  '+f.name,
        f.destination,f.priority,f.tid,f.part+'/'+f.total,f.data.length, f.valid?f.checksum:f.actual,f.valid?'Verified':'Rejected'];
      row[0].parentElement.className=f.valid?'':'invalid';
      row.forEach((td,j)=>{
        if (j===0) td.firstElementChild.textContent=values[j];
        else td.textContent=values[j];
        if (j===2) td.className=role[f.source];
        if (j===4) td.className=f.priority==='Exceptional'?'amber':'';
      });
    });
    $('#rejection').hidden=!halted;
    if (halted) {
      $('#rejection').innerHTML=`<strong>${icon('alert',17)} 1 bit changed · EBADMSG</strong><span>Expected <code>${sim.fault.checksum}</code></span>
        <span>Received <code>${sim.fault.actual}</code></span><span>Transfer blocked · Pulse sent in twin</span>`;
    }
    $('#corrupt').innerHTML=halted ? icon('reset',16)+'Clear fault' : icon('bolt',16)+'Corrupt 1 bit';
    $('#corrupt').setAttribute('aria-label',halted?'Clear fault':'Corrupt 1 Bit / Tamper Check');
  }
  function reset() {
    sim=new BusTwin($('#scenario').value);
    running=!reduced;
    paint();
  }
  $('#scenario').addEventListener('change',reset);
  bus.addEventListener('click', e=>{
    const inspect=e.target.closest('[data-frame]');
    if (inspect) {
      const f=sim.frames[+inspect.dataset.frame];
      const tail=f.data.at(-1);
      const bytes=Array.from(f.data,v=>hex(v)).join(' ');
      dialog('CAN FD · #'+f.seq, `<div class="provenance packet">
        <h3>${f.source} ${f.name} → ${f.destination}</h3>
        <p>${f.mode} · 0x${hex(f.id,8)} · ${f.priority} · frame ${f.part} of ${f.total}</p>
        <pre class="snapshot">${bytes}</pre>
        <p>Tail 0x${hex(tail)} · start ${tail>>7} · end ${tail>>6&1} · toggle ${tail>>5&1} · TID ${tail&31}</p>
        <code class="${f.valid?'good':'danger'}">XXH3_64bits · ${f.actual || f.checksum}</code>
        <p>The frame checksum covers the little-endian ID, one length byte and all ${f.data.length} data bytes, including the tail. Multi-frame transfers also use a CRC-16.</p></div>`);
      return;
    }
    const action=e.target.closest('[data-act]')?.dataset.act;
    if (!action) return;
    switch (action) {
      case 'play':
        if (sim.fault) sim.recover();
        running=!running;
        break;
      case 'step':
        running=false;
        if (sim.fault) sim.recover();
        sim.step();
        break;
      case 'reset': reset(); return;
      case 'corrupt':
        if (sim.fault) { sim.recover(); running=!reduced; }
        else { sim.corrupt(); running=false; }
        break;
      case 'invariants':
        dialog('Arena invariants',`<div class="provenance"><h3 class="good">o1heapDoInvariantsHold() · Browser model</h3>
          <p>The twin checks contiguous coverage, alignment, size classes, coalescing, ownership and high-water marks after every update. The C tests call the upstream allocator directly.</p>
          <p>Each cell shows the largest owner of a 128-byte region. The first 576 bytes hold LP64 allocator metadata. The simulated queue contains ${sim.preset.depth} release intervals.</p>
          <p>Each update advances ${sim.preset.cadence/1000} ms of virtual time. The p99 shown here comes from the GCC run on Linux x86_64. This observation does not bound target latency.</p>
          <a class="textlink" href="#benchmarks" data-close-link>View CI measurements ${icon('arrow',16)}</a></div>`);
        $('[data-close-link]').onclick=()=>$('#detail').close();
        break;
      case 'stats':
        dialog('DCMD_CYPHAL_GET_STATS',`<div class="provenance"><h3>Interactive Browser Twin</h3>
          <pre class="snapshot">${JSON.stringify(sim.devctl('GET_STATS'),null,2)}</pre></div>`);
        break;
      case 'reset-peak':
        sim.devctl('RESET_PEAK');
        notify('Window peak reset to current allocation');
        break;
      case 'export':
        saveJSON('cyphal-browser-twin.json', sim.devctl('EXPORT_JSON'));
        break;
    }
    paint();
  });
  setInterval(()=>{
    if (active && running && !document.hidden && !$('#detail').open) {
      sim.step();
      paint();
    }
  },450);
  paint();
  return on => {active=on; if (on) paint()};
}
