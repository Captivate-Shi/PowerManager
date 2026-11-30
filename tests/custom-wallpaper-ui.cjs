const { chromium, expect } = require('@playwright/test');
const { installMock } = require('./studio-review-mock.cjs');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { mkdirSync } = require('node:fs');
const out = process.env.CUSTOM_WALLPAPER_OUT;
if (out) mkdirSync(out, { recursive: true });
const entry = pathToFileURL(resolve('dist/ui/index.html')).href;
const button = (scope,name) => scope.getByRole('button',{name,exact:true});

(async()=>{
 const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--allow-file-access-from-files']});
 try {
  const ctx = await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce',locale:'zh-CN'});
  await ctx.addInitScript(installMock,{portable:true});
  const p = await ctx.newPage(), tray = await ctx.newPage(), toast = await ctx.newPage(), errors = [];
  for (const page of [p,tray,toast]) page.on('pageerror',error => errors.push(error.message));
  const shot = async(page,name) => { if(out) await page.screenshot({path:resolve(out,name+'.png'),animations:'disabled'}); };
  await tray.setViewportSize({width:420,height:565});
  await toast.setViewportSize({width:460,height:146});
  await Promise.all([p.goto(entry),tray.goto(entry+'?surface=tray'),toast.goto(entry+'?surface=toast&kind=critical&device=headset')]);
  await Promise.all([p.evaluate(() => studioReview.ready()),tray.evaluate(() => studioReview.ready())]);
  const trayPanel = tray.getByRole('main',{name:'托盘面板'});
  const notice = toast.getByRole('main',{name:'桌面电量提醒'});
  await expect(trayPanel).toBeVisible(); await expect(notice).toBeVisible();
  const nav = p.getByRole('navigation',{name:'主导航'});
  await button(nav,'设置').click();
  const custom = p.getByRole('radio',{name:'自定义',exact:true});
  const options = p.getByRole('region',{name:'自定义背景选项'});
  const edge = options.getByRole('slider',{name:'边缘渐隐'});
  const veil = options.getByRole('slider',{name:'蒙层强度'});
  const root = surface=>surface.locator('html');
  const image = surface=>root(surface).evaluate(el=>el.style.getPropertyValue('--wall-image'));
  const read = (surface,variable)=>root(surface).evaluate((el,v)=>el.style.getPropertyValue(v),variable);
  const layer = (surface,kind)=>surface.locator('[data-wall-layer='+kind+']');
  const bg = async(node,prop)=>node.evaluate((el,key)=>getComputedStyle(el,'::before')[key],prop);
  await expect(options).toHaveCount(0);
  await custom.check(); await expect(options).toBeVisible(); await expect(p.getByRole('dialog')).toHaveCount(0);
  const noPreview = p.locator('[data-wall-preview]');
  await expect(noPreview).toHaveCount(0);
  await expect(button(options,'星空')).toHaveAttribute('aria-pressed','true');
  await expect(root(p)).toHaveAttribute('data-wall-foreground','light');
  await expect(button(options,'星空')).toHaveCSS('color','rgb(245, 248, 252)');
  await expect(p.getByRole('combobox',{name:'电量轮询间隔'})).toHaveCSS('color','rgb(245, 248, 252)');
  for(const surface of [p,tray]) expect(await image(surface)).toContain('/wallpapers/night.webp');
  await shot(p,'01-外观与内联选项');
  for(const [tone,name] of [['graphite','深色'],['light','浅色']]){
   await button(options,name).click();
   await expect(root(toast)).toHaveAttribute('data-main-theme',tone);
   for(const [art,label] of [['night','星空'],['snow','雪山'],['city','街景']]){
    await button(options,label).click();
    for(const [fit,choice] of [['cover','等比铺满'],['tile','重复平铺'],['bottom','底部铺图']]){
     await button(options,choice).click();
     for (const [surface,kind] of [[p,'main'],[tray,'tray']]) {
      await expect(root(surface)).toHaveAttribute('data-wall-fit',fit);
      expect(await image(surface)).toContain('/wallpapers/'+art+'.webp');
      expect(await bg(layer(surface,kind),'backgroundRepeat')).toBe(fit==='tile'?'repeat':'no-repeat');
     }
    }
   }
  }
  const file=options.locator('input[type=file]');
  await file.setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
  await expect(options.getByRole('alert')).toHaveText('无法读取这张图片。');
  expect(await image(p)).toContain('/wallpapers/city.webp');
  await file.setInputFiles(resolve('public/wallpapers/city.webp'));
  await expect(button(options,'本地图片')).toHaveAttribute('aria-pressed','true');
  expect(await image(tray)).toContain('data:image/webp;base64,');
  await button(options,'等比铺满').click();
  await button(options,'浅色').click();
  await veil.fill('22'); await edge.fill('68');
  await expect.poll(()=>read(tray,'--wall-veil')).toBe('22%');
  await expect.poll(async()=>Number(await read(tray,'--edge-alpha'))).toBeGreaterThan(.6);
  expect(await image(toast)).toBe('');
  await button(options,'星空').click();
  await button(nav,'总览').click(); await shot(p,'02-总览换肤结果');
  await shot(tray,'03-托盘'); await shot(toast,'04-告急卡');
  for(const [label,view] of [['总览','overview'],['设备','devices'],['提醒','alerts'],['记录','history'],['设置','settings']]) {
   await button(nav,label).click();
   const page = p.locator('[data-view='+view+'] [data-wall-page]:visible');
   await expect(page).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  }
  await p.reload();await tray.reload();
  for(const surface of [p,tray]) await expect(root(surface)).toHaveAttribute('data-wall-fit','cover');
  await button(nav,'设置').click();
  await expect(custom).toBeChecked();
  await expect(edge).toHaveValue('68');await expect(veil).toHaveValue('22');
  await p.getByRole('radio',{name:'冰蓝灰'}).check();
  await expect(options).toHaveCount(0);
  await expect(root(tray)).toHaveAttribute('data-main-theme','ice');
  await expect(root(toast)).toHaveAttribute('data-main-theme','ice');
  await custom.check(); await expect(button(options,'星空')).toHaveAttribute('aria-pressed','true');
  await expect(edge).toHaveValue('68'); await expect(veil).toHaveValue('22');
  await button(options,'重置边缘渐隐').click(); await expect(edge).toHaveValue('35');
  await p.setViewportSize({width:520,height:680});
  expect(await options.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await p.getByRole('radio',{name:'冰蓝灰'}).check();
  await p.evaluate(() => { window.Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); }; });
  await custom.click();
  await expect(p.getByText('无法保存背景，当前外观未更改。')).toBeVisible();
  await expect(custom).not.toBeChecked();
  await expect(options).toHaveCount(0);
  await expect(root(p)).toHaveAttribute('data-main-theme','ice');
  expect(errors).toEqual([]);
  console.log('Custom wallpaper: 18 direct combinations, inline expansion/collapse, local import, immediate apply, persisted sliders, tray/toast sync, narrow layout and storage failure passed.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
