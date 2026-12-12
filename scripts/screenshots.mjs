import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { workbench } from './browser.mjs';

const shots = [
  ['ports','01_ports_pack_overview.png'],
  ['bus','02_cyphal_o1heap_bus_simulator.png'],
  ['benchmarks','03_c11_ci_benchmarks_secpol.png'],
  ['audit','04_qnx_recipe_and_resmgr_audit.png']
];
const app=await workbench(process.argv.includes('--live'));
mkdirSync('assets',{recursive:true});
try {
  for(const [view,file] of shots) {
    const page=await app.open(1440,900,view);
    if(view==='bus') {
      // Capture an interval with messages from all three simulated nodes.
      await page.locator('#frames').getByText('42  ActuatorController',{exact:false}).first().waitFor();
    }
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const rendered=await page.screenshot({path:'assets/'+file,animations:'disabled',type:'png'});
    assert.equal(rendered.readUInt32BE(16),1440);
    assert.equal(rendered.readUInt32BE(20),900);
    console.log(file,rendered.length,'bytes');
    await page.context().close();
  }
  assert.deepEqual(app.errors,[]);
} finally {await app.close()}
