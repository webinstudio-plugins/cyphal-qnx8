import { chromium } from 'playwright';
import { serve } from './serve.mjs';

export async function workbench(live=false) {
  const site = live ? {url:'https://webinstudio-plugins.github.io/cyphal-qnx8/',close:async()=>{}} : await serve();
  const browser = await chromium.launch({
    headless:true,
    env:{...process.env,CUDA_VISIBLE_DEVICES:''},
    args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing',
      '--disable-lcd-text','--font-render-hinting=none','--disable-background-networking']
  }).catch(async error=>{await site.close();throw error});
  const errors = [];
  async function open(width=1440,height=900,view='ports',reducedMotion='no-preference') {
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,
      reducedMotion,locale:'en-US',permissions:['clipboard-read','clipboard-write']});
    const page=await context.newPage();
    page.setDefaultTimeout(live?30000:10000);
    page.on('pageerror',error=>errors.push('Page: '+error.message));
    page.on('console',msg=>{if (msg.type()==='error') errors.push('Console: '+msg.text())});
    page.on('requestfailed',req=>errors.push(req.url()+' '+req.failure()?.errorText));
    page.on('response',r=>{if (r.status()>=400) errors.push(r.status()+' '+r.url())});
    page.on('request',req=>{
      if (req.url().startsWith('http') && !req.url().startsWith(site.url)) errors.push('External request '+req.url());
    });
    const response=await page.goto(site.url+'#'+view);
    if(response?.status()!==200) throw Error('Unexpected response '+response?.status());
    await page.locator('body[data-ready=true][data-view="'+view+'"]').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    return page;
  }
  return {open,errors,site,close:async()=>{await browser.close();await site.close()}};
}
