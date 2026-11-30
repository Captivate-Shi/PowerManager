const {chromium,expect}=require('@playwright/test');
const {installMock}=require('./studio-review-mock.cjs');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--allow-file-access-from-files']});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',reducedMotion:'no-preference'});
  await p.addInitScript(installMock,{portable:true});await p.goto(pathToFileURL(resolve('dist/ui/index.html')).href);
  await p.evaluate(()=>studioReview.ready());
  const b=(el,name)=>el.getByRole('button',{name,exact:true}), nav=p.getByRole('navigation',{name:'主导航'});
  await b(nav,'设置').click();
  await p.getByRole('radio',{name:'自定义',exact:true}).locator('xpath=ancestor::label[1]').click();
  await p.waitForTimeout(550);
  const opts=p.getByRole('region',{name:'自定义背景选项'});await b(opts,'雪山').click();await p.waitForTimeout(550);
  await b(nav,'总览').click();
  const rail=p.getByRole('region',{name:'切换设备'}), mode=p.locator('[data-mode]');
  await expect(mode.locator('[data-active-stage] img[data-art-ready]')).toBeVisible();
  const click=b(rail,'列表模式');
  const handoff=await click.evaluate(btn=>{
    const rail=btn.closest('[data-mode-rail]');
    const before=rail.getBoundingClientRect().top;
    btn.click();
    const motion=rail.getAnimations().find(a=>a.effect.getKeyframes().some(f=>f.width!==undefined));
    if(!motion)return;
    motion.currentTime=0;
    const first=rail.getBoundingClientRect().top;
    motion.currentTime=439;
    const last=rail.getBoundingClientRect().top;
    return {before,first,last};
  });
  expect(handoff).toBeTruthy();
  expect(Math.abs(handoff.first-handoff.before)).toBeLessThan(.2);
  expect(Math.abs(handoff.before-handoff.last)).toBeLessThan(.2);
  await expect(mode.locator('[data-list-artwork] img[data-art-ready]')).toBeVisible();
  await expect(mode).not.toHaveAttribute('data-overview-morph','list');
  // Click and sample now in the same task so the surrogate cannot finish before inspection.
  const proof=await b(rail,'展台模式').evaluate(btn=>{
    btn.click();
    const el=document.querySelector('[data-mode-hero]'), plane=el?.parentElement;
    const anim=plane?.getAnimations().find(a=>a.effect.getKeyframes().some(f=>f['--overview-matte-open']!==undefined));
    if(!anim)return;
    const stops=anim.effect.getKeyframes();
    anim.currentTime=449;
    const css=getComputedStyle(plane);
    return {first:stops[0]['--overview-matte-open'],last:stops.at(-1)['--overview-matte-open'],
      actual:Number(css.getPropertyValue('--overview-matte-open')),masks:css.maskImage};
  });
  expect(proof).toBeTruthy();
  expect([String(proof.first),String(proof.last)]).toEqual(['0','1']);
  expect(proof.actual).toBeGreaterThan(.99);
  expect(proof.masks).toContain('rgb(0, 0, 0)');
  await expect(mode).not.toHaveAttribute('data-overview-morph','stage');
  await expect(mode.locator('[data-active-stage] img[data-art-ready]')).toBeVisible();
  await expect(mode.locator('[data-mode-hero]')).toHaveCount(0);
  await click.click();
  await p.waitForTimeout(85);
  await b(rail,'展台模式').click();
  await expect(mode).toHaveAttribute('data-mode','stage');
  await expect(mode.locator('[data-active-stage] img[data-art-ready]')).toBeVisible();
  await expect(mode.locator('[data-mode-hero]')).toHaveCount(0);
  await b(nav,'提醒').click();
  const alpha=el=>el.evaluate(el=>{
    const ctx=document.createElement('canvas').getContext('2d');
    ctx.fillStyle=getComputedStyle(el).backgroundColor;ctx.fillRect(0,0,1,1);
    return ctx.getImageData(0,0,1,1).data[3]/255;
  });
  expect(await alpha(b(p,'30 分钟后提醒').first())).toBeLessThan(.40);
  const switcher=p.getByRole('group',{name:'通知预览级别'});
  expect(await alpha(switcher.locator('[data-liquid-selection=segment-track]'))).toBeLessThan(.33);
  console.log('List watermark clears on normal and fast return; pale-theme secondary buttons and glass track remain translucent.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
