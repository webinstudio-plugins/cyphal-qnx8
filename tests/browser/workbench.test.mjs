import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { workbench } from '../../scripts/browser.mjs';
import { presets } from '../../docs/lib/cyphal-sim.mjs';

const live=process.env.CYPHAL_PAGES==='1';
const read=path=>readFileSync(path,'utf8');
const catalog=JSON.parse(read('docs/data/catalog.json'));
const report=cc=>JSON.parse(read('benchmarks/ci_linux_x86_64_'+(cc==='gcc'?'results':'clang')+'.json'));
const scenarios=['ports','bus','benchmarks','audit'];
let app;
before(async()=>{app=await workbench(live)});
after(async()=>{
  await app.close();
  assert.deepEqual(app.errors,[], 'No console errors, exceptions, failed requests or external dependencies');
});
async function visit(view,run,options={}) {
  const p=await app.open(options.width, options.height, view, options.motion);
  try {await run(p)} finally {await p.context().close()}
}
async function download(page,locator) {
  const [result]=await Promise.all([page.waitForEvent('download'),locator.click()]);
  assert.equal(await result.failure(),null);
  return JSON.parse(await readFile(await result.path(),'utf8'));
}
async function checkLayout(p,desktop=false) {
  const problems=await p.evaluate(desktop=>{
    const bad=[];
    const visible=el=>!!el.getClientRects().length;
    const intersects=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
        Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
    if (document.documentElement.scrollWidth>innerWidth) bad.push('Horizontal page overflow');
    if (desktop && document.querySelector('footer').getBoundingClientRect().bottom>innerHeight+1)
      bad.push('Footer below fold: '+document.querySelector('footer').getBoundingClientRect().bottom);
    const groups=['nav','.top-row','.links','.library-row','.lib-top','.selected-title','.code-foot',
      '.memory-stats','.toolbar','.cmds','.transport','.integrity','.panel-head','.section-title',
      '.page-head','.measured','.origins','.measurement-head','.ranks','.values','.telemetry','.diag-note',
      '.code-header','.security-note','.diag-code','.ability-table tr','.trace tr','.legend','footer'];
    for (const group of groups) for (const el of document.querySelectorAll(group)) {
      if (!visible(el)) continue;
      const items=[...el.children].filter(visible);
      for(const [i,child] of items.entries()){
        const rect=child.getBoundingClientRect();
        if(rect.x < -1 || rect.right > innerWidth+1) bad.push(group+' exceeds viewport: '+child.textContent.slice(0,50));
        for(const other of items.slice(i+1)){
          if(intersects(rect,other.getBoundingClientRect())) bad.push(group+' overlap: '+child.textContent+' with '+other.textContent);
        }
      }
    }
    for(const el of document.querySelectorAll('button,a:not(.skip),th,td,.file-tabs,.frame-wrap,.capability,.op-label')) {
      if(visible(el) && el.clientWidth && el.scrollWidth>el.clientWidth+2)
        bad.push('Clipped: '+el.textContent.slice(0,50)+' '+el.scrollWidth+'/'+el.clientWidth);
    }
    if(!document.fonts.check('14px Space')||!document.fonts.check('12px Mono')) bad.push('Fonts missing');
    if(document.querySelector('.skip').getBoundingClientRect().bottom>=0) bad.push('Skip link obscures header');
    return bad;
  },desktop);
  assert.deepEqual(problems,[]);
}

const viewports = [
  [1440,900],[1280,800],[390,844],
  [320,680],[360,780],[412,915],[540,780],
  [768,1024],[820,980],[930,840],[1024,768],
  [1100,740],[1170,768],[1366,768],[1920,1080]
];
for(const [width,height] of viewports) {
  for(const view of scenarios) {
    test(view+' · '+width+'×'+height+' fits without control collisions',async()=>{
      await visit(view,async p=>{
        await checkLayout(p,width>=1280 && height>=800);
        if(view==='bus') {
          await p.locator('#corrupt').click();
          await checkLayout(p);
        }
        if(view==='audit') {
          const visible=await p.evaluate(()=>{
            const line=document.querySelector('#review .marked').getBoundingClientRect();
            const view=document.querySelector('#review').getBoundingClientRect();
            return line.y>=view.y && line.bottom<=view.bottom;
          });
          assert(visible,'Marked source line in the viewport of the editor');
        }
      },{width,height});
    });
  }
}

test('routes work by keyboard, back and forward',async()=>{
  await visit('ports',async p=>{
    await p.locator('[data-page=bus]').focus();
    await p.keyboard.press('Enter');
    await p.locator('#bus').waitFor();
    await p.locator('[data-page=benchmarks]').click();
    await p.locator('#benchmarks').waitFor();
    await p.goBack(); await p.locator('#bus').waitFor();
    await p.goForward(); await p.locator('#benchmarks').waitFor();
    assert.equal(await p.locator('nav a[aria-current]').count(),1);
  });
});
for (const {name,tag,files} of catalog.packages) {
  test(name+' · copied recipes and provenance match the repository',async()=>{
    await visit('ports',async p=>{
      await p.locator('[data-lib="'+name+'"]').click();
      assert.equal(await p.locator('#selected-port h2').innerText(),name);
      await p.locator('[data-provenance]').click();
      assert((await p.locator('#dialog-title').innerText()).includes(tag));
      assert.deepEqual(await p.locator('.proof-file code').allTextContents(),files.map(f=>f.sha256));
      await p.keyboard.press('Escape');
      for (const file of ['common.mk','qnx.nto.toolchain.cmake','CMakeLists.txt','base_testsuite.sh']) {
        await p.locator('[data-file="'+file+'"]').click();
        const path='ports/'+name+'/'+file;
        assert.equal((await p.locator('#recipe-path').innerText()).trim(),path);
        await p.locator('[data-copy=recipe]').click();
        await p.locator('[data-copy=recipe]:disabled').waitFor();
        // The Windows clipboard translates LF to CRLF in text/plain.
        const clipboard = await p.evaluate(()=>navigator.clipboard.readText());
        assert.equal(clipboard.replaceAll('\r\n','\n'),read(path));
      }
      await p.locator('[data-expand=recipe]').click();
      assert.equal(await p.locator('#expanded .line').count(),read('ports/'+name+'/base_testsuite.sh').trimEnd().split('\n').length);
      await p.locator('[data-close]').click();
      await p.locator('.audit-link').click();
      await p.locator('[data-check="6"]').click();
      assert((await p.locator('#audit-path').innerText()).includes('ports/'+name+'/common.mk'));
    });
  });
}

test('native checklist selects real, line-highlighted sources',async()=>{
  await visit('audit',async p=>{
    for (const [i,token] of ['resmgr_attach(dpp','io.read =','MsgDeliverEvent(','procmgr_ability(','allow_attach','on -T cyphal_bus_t'].entries()){
      await p.locator('[data-check="'+i+'"]').click();
      const selected=await p.locator('#review .marked code').first().innerText();
      assert(selected.includes(token));
    }
  });
});

test('simulator playback stops, advances one tick and restarts',async()=>{
  await visit('bus',async p=>{
    const seq=()=>p.locator('#frame-total').innerText().then(Number);
    await p.locator('#run').click();
    assert.equal(await p.locator('#run').innerText(),'Run');
    const n=await seq();
    await p.waitForTimeout(520);
    assert.equal(await seq(),n);
    await p.locator('[data-act=step]').click();
    assert([4,5].includes((await seq())-n));
    await p.locator('#run').click();
    await p.waitForFunction(n=>Number(document.querySelector('#frame-total').textContent)>n+5,n);
    await p.locator('[data-act=reset]').click();
    assert.equal(await p.locator('#run').innerText(),'Pause');
  });
});

test('reduced motion starts with a paused simulator',async()=>{
  await visit('bus',async p=>{
    assert.equal(await p.locator('#run').innerText(),'Run');
    await p.locator('#holds').click();
    assert((await p.locator('#dialog-body').innerText()).includes('o1heapDoInvariantsHold'));
  },{motion:'reduce'});
});

for (const scenario of presets) {
  test(scenario.key+' · model map, tamper rejection, recovery, inspection and JSON',async()=>{
    await visit('bus',async p=>{
      await p.selectOption('#scenario',scenario.key);
      await p.locator('#run').click();
      assert.equal(await p.locator('#tiles i').count(),512);
      assert.equal(await p.locator('#oom').innerText(),'0');
      assert.equal(await p.locator('#frames tr').count(),6);
      const original=await p.locator('#frames tr:first-child td:nth-child(9)').innerText();
      const count=await p.locator('#frame-total').innerText();
      await p.locator('#corrupt').click();
      assert((await p.locator('#rejection').innerText()).includes(original));
      assert.notEqual(await p.locator('#frames tr:first-child td:nth-child(9)').innerText(),original);
      assert.equal(await p.locator('#frames tr.invalid').count(),1);
      assert.equal(await p.locator('#pulse-count').innerText(),'1 fault pulse');
      assert.equal(await p.locator('#frame-total').innerText(),count);
      const twin=await download(p,p.locator('[data-act=export]'));
      assert.equal(twin.scenario,scenario.name);
      assert.equal(twin.origin,'Interactive Browser Twin');
      assert.equal(twin.diagnostic.checksum_errors,1);
      await p.locator('#corrupt').click();
      await p.locator('#run').click();
      assert.equal(await p.locator('#frames tr.invalid').count(),0);
      await p.locator('.seq').first().click();
      assert.match(await p.locator('#dialog-body').innerText(),/Tail 0x[0-9A-F]{2}/);
      await p.keyboard.press('Escape');
      await p.locator('[data-act=reset-peak]').click();
      await p.locator('[data-act=stats]').click();
      const stats=JSON.parse(await p.locator('dialog .snapshot').innerText());
      assert.equal(stats.allocated,stats.window_peak);
      assert.equal(stats.invariants,true);
    });
  });
}

for (const cc of ['gcc','clang']) {
  test(cc+' · every percentile, chart ratio, histogram, commit and download matches the Actions artifact',async()=>{
    await visit('benchmarks',async p=>{
      const expected=report(cc);
      await p.locator('[data-cc='+cc+']').click();
      assert((await p.locator('.origins a').first().getAttribute('href')).endsWith('/'+expected.run_id));
      assert((await p.locator('.origins a').nth(1).getAttribute('href')).endsWith('/'+expected.commit));
      const data=Object.values(expected.metrics);
      for (const rank of ['p50','p95','p99','max']) {
        await p.locator('[data-rank='+rank+']').click();
        const figures=await p.locator('.values .active').allTextContents();
        assert.deepEqual(figures.map(v=>Number(v.replaceAll(',',''))),data.map(m=>m[rank]));
        const widths=await p.locator('.bar-track i').evaluateAll(els=>els.map(el=>parseFloat(el.style.width)));
        const max=Math.max(...data.map(m=>m[rank]));
        widths.forEach((w,i)=>assert(Math.abs(w-100*data[i][rank]/max)<0.001));
      }
      for (const [i,metric] of data.entries()) {
        await p.locator('[data-metric="'+i+'"]').click();
        const counts=await p.locator('.hist-row span:nth-child(3)').allTextContents();
        assert.deepEqual(counts.map(x=>Number(x.replaceAll(',',''))),metric.histogram);
        await p.keyboard.press('Escape');
      }
      assert.deepEqual(await download(p,p.locator('#raw-report')),expected);
      assert.deepEqual(await download(p,p.locator('[data-act=download]')),expected.diagnostic);
      await p.locator('[data-act=preview]').click();
      assert.deepEqual(JSON.parse(await p.locator('dialog .snapshot').innerText()),expected.diagnostic);
    });
  });
}
test('startup grants, post-attach drop and both artifact previews',async()=>{
  await visit('benchmarks',async p=>{
    for (const key of ['PATHSPACE','PUBLIC_CHANNEL']) {
      await p.locator('[data-ability='+key+']').click();
      assert.equal(await p.locator('#dialog-title').innerText(),'PROCMGR_AID_'+key);
      assert((await p.locator('#dialog-body').innerText()).includes('PROCMGR_AOP_LOCK'));
      await p.keyboard.press('Escape');
    }
    for (const [tab,token] of [['policy','allow_attach'],['ifs','secpolpush']]) {
      await p.locator('[data-security='+tab+']').click();
      assert((await p.locator('#config').innerText()).includes(token));
      await p.locator('[data-expand=config]').click();
      assert((await p.locator('#expanded').innerText()).includes(token));
      await p.keyboard.press('Escape');
    }
    await p.locator('[data-security=matrix]').click();
    assert.equal(await p.locator('.ability-table .good').count(),2);
  });
});
test('all requests local, zero console errors and zero uncaught exceptions',()=>assert.deepEqual(app.errors,[]));
