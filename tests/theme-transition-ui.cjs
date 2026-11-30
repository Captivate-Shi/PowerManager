const { chromium, expect }=require('@playwright/test');
const { installMock }=require('./studio-review-mock.cjs');
const { pathToFileURL }=require('node:url');
const { resolve }=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--allow-file-access-from-files']});
 try{
  const p=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'no-preference'});
  await p.addInitScript(installMock,{portable:true});
  await p.goto(pathToFileURL(resolve('dist/ui/index.html')).href);
  await p.evaluate(()=>studioReview.ready());
  await p.getByRole('navigation',{name:'主导航'}).getByRole('button',{name:'设置',exact:true}).click();
  const root=p.locator('html');
  async function reveal(selector, theme) {
   await p.evaluate(selector=>document.querySelector(selector).click(),selector);
   await p.waitForFunction(()=>document.getAnimations().some(a=>a.animationName==='skin-spread'));
   const snapshots = await p.evaluate(()=>{
    const a=document.getAnimations().find(a=>a.animationName==='skin-spread');
    a.pause(); const masks=[];
    for(const t of [16,180,395]){
     a.currentTime=t;
     masks.push(getComputedStyle(document.documentElement,'::view-transition-new(root)').maskImage);
    }
    a.play();return masks;
   });
   expect(snapshots.every(mask=>mask.includes('radial-gradient'))).toBe(true);
   expect(new Set(snapshots).size).toBe(3);
   await expect(root).toHaveAttribute('data-main-theme',theme);
   await expect(root).not.toHaveAttribute('data-skin-transition','');
  }
  const shell=p.locator('[data-view=settings]');
  const palettePaints=async()=>shell.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el,'::before').backgroundImage]);
  const paints=[await palettePaints()];
  await reveal('label[data-palette="ice"]','ice');paints.push(await palettePaints());
  await reveal('label[data-palette="warm"]','warm');paints.push(await palettePaints());
  await reveal('label[data-palette="light"]','light');paints.push(await palettePaints());
  expect(new Set(paints.map(i=>i[0])).size).toBe(4);
  expect(new Set(paints.map(i=>i[1])).size).toBe(4);
  await reveal('label[data-palette="custom"]','light');
  await p.getByRole('slider',{name:'蒙层强度'}).fill('39');
  expect(await root.evaluate(el=>el.style.getPropertyValue('--wall-veil'))).toBe('39%');
  await expect(root).not.toHaveAttribute('data-skin-transition','');
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.locator('label[data-palette="warm"]').click();
  await expect(root).toHaveAttribute('data-main-theme','warm');
  await expect(root).not.toHaveAttribute('data-skin-transition','');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.evaluate(()=>{ document.querySelector('label[data-palette="ice"]').click();document.querySelector('label[data-palette="light"]').click(); });
  await expect(root).toHaveAttribute('data-main-theme','light');
  console.log('Circular diffusion has distinct frames, follows official/custom choices, coalesces rapid changes, and skips sliders and reduced motion.');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
