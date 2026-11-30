// Wallpaper material regression using the user's 20 / 40 appearance settings.
const { chromium, expect } = require('@playwright/test');
const { installMock } = require('./studio-review-mock.cjs');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { mkdirSync } = require('node:fs');
const out=process.env.MATERIAL_FEEDBACK_OUT;
const b=(p,n)=>p.getByRole('button',{name:n,exact:true});
const entry=pathToFileURL(resolve('dist/ui/index.html')).href;
const take=(target,file)=>out?target.screenshot({path:resolve(out,file+'.png'),animations:'disabled'}):null;
const rootCss=(p,key)=>p.locator('html').evaluate((el,k)=>getComputedStyle(el).getPropertyValue(k).trim(),key);
(async()=>{
 if(out)mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--allow-file-access-from-files']});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900}, reducedMotion:'reduce',locale:'zh-CN'});
  await context.addInitScript(installMock,{portable:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(entry);await page.evaluate(()=>studioReview.ready());
  const nav=page.getByRole('navigation',{name:'主导航'});
  const go=n=>b(nav,n).click();
  const controls=page.getByRole('region',{name:'自定义背景选项'});
  // Official Fog White: the image under the selected device is only a local soft shadow.
  await go('设置');await page.getByRole('radio',{name:'雾白'}).check();
  await go('设备');
  const preview=page.getByRole('region',{name:'设备预览'});
  const stage=preview.locator('[data-detail=true][data-art=dualsense]');
  const shadow=await stage.evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
  expect(shadow).toContain('10% 22% at 19% 48%');
  expect(shadow).not.toContain('at 13%');
  await take(preview,'01-雾白设备预览');
  await go('设置');await page.getByRole('radio',{name:'自定义'}).check();
  await b(controls,'浅色').click();await b(controls,'雪山').click();
  await controls.getByRole('slider',{name:'蒙层强度'}).fill('20');
  await controls.getByRole('slider',{name:'边缘渐隐'}).fill('40');
  await expect(page.locator('html')).toHaveAttribute('data-wall-shade','soft');
  await go('总览');await b(page,'列表模式').click();
  const prop=page.locator('[data-list-artwork]'), veil=page.locator('[data-mode-bottom-veil]');
  await expect(veil).toHaveCSS('background-image','none');
  await expect(prop.locator('[data-list-art-layer]').first()).toHaveCSS('opacity','0.55');
  expect(await prop.evaluate(el=>el.clientWidth/innerWidth)).toBeLessThan(.20);
  await take(page,'02-浅色雪山列表');
  await go('设备');
  const table=page.getByRole('table',{name:/^设备（/});
  await expect(table).toHaveCSS('backdrop-filter','none');
  await expect(table).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(table).toHaveCSS('border-top-width','0px');
  await expect(table.locator('tbody tr:last-child td').first()).toHaveCSS('border-bottom-color','rgba(0, 0, 0, 0)');
  await expect(table.locator('tbody tr:first-child td').first()).not.toHaveCSS('border-bottom-color','rgba(0, 0, 0, 0)');
  // When row 4 is selected its divider with row 5 must match other rows.
  const bodyRows=table.locator('tbody tr');
  await expect(bodyRows.nth(3)).toHaveAttribute('data-selected','true');
  const separator=await bodyRows.first().locator('td').first().evaluate(el=>getComputedStyle(el).borderBottomColor);
  await expect(bodyRows.nth(3).locator('td').last()).toHaveCSS('border-bottom-color',separator);
  await page.mouse.move(0,1);
  const rows=table.locator('tbody tr:not([data-selected=true])');
  const backgrounds=await rows.evaluateAll(items=>items.map(row=>[row,...row.cells].map(el=>getComputedStyle(el).backgroundColor)));
  expect(backgrounds.length).toBeGreaterThan(1);
  expect(backgrounds.every(track=>track.every(color=>color==='rgba(0, 0, 0, 0)'))).toBe(true);
  const selection=table.locator('[data-list-selection-mark]');
  await expect(selection).toHaveCSS('width','2px');
  await expect(selection).not.toHaveCSS('box-shadow','none');
  await take(page,'03-雪山设备表格');
  await table.getByRole('button',{name:'Xbox 无线手柄',exact:true}).click();
  await expect(table.locator('tbody tr:last-child')).toHaveAttribute('data-selected','true');
  await page.mouse.move(0,1); await take(page,'06-末行选中');
  await go('提醒');
  const switcher=page.getByRole('group',{name:'通知预览级别'});
  await switcher.scrollIntoViewIfNeeded();
  const track=switcher.locator('[data-liquid-selection=segment-track]');
  const lens=switcher.locator('[data-liquid-selection=segment-thumb]');
  for(const el of [track,lens]){
    await expect(el).toHaveAttribute('data-refracting','true');
    await expect(el).toHaveCSS('backdrop-filter',/url\(/);
    await expect(el).toHaveCSS('box-shadow','none');
  }
  await expect(b(switcher,'低电量')).toHaveAttribute('aria-pressed','true');
  const checkCenter=async name=>{
    const center=await b(switcher,name).evaluate(button=>{
      const host=button.parentElement, thumb=host.querySelector('[data-preview-thumb]');
      const range=document.createRange();range.selectNodeContents(button);
      const [label,cell,slab]=[range.getBoundingClientRect(),button.getBoundingClientRect(),thumb.getBoundingClientRect()];
      return [Math.abs(label.x+label.width/2-slab.x-slab.width/2),Math.abs(cell.y+cell.height/2-slab.y-slab.height/2)];
    });
    expect(center[0]).toBeLessThan(1);
    expect(center[1]).toBeLessThan(1);
  };
  await checkCenter('低电量');
  await take(page,'07-提醒预览低电量');
  const before=await switcher.locator('[data-preview-thumb]').boundingBox();
  await b(switcher,'电量告急').click();
  expect((await switcher.locator('[data-preview-thumb]').boundingBox()).x).toBeGreaterThan(before.x+60);
  await expect(b(switcher,'电量告急')).toHaveAttribute('aria-pressed','true');
  await checkCenter('电量告急');
  await take(page,'04-提醒预览轻磨砂');
  await go('设置');await b(controls,'街景').click();
  for(const tone of ['浅色','深色']){
   await b(controls,tone).click();
   await expect(page.locator('html')).toHaveAttribute('data-wall-shade','deep');
   expect(await rootCss(page,'--wall-scrim')).toBe('#101926');
   expect(await rootCss(page,'--wall-veil')).toBe('20%');
   await expect(controls.getByRole('slider',{name:'边缘渐隐'})).toHaveValue('40');
  }
  await take(page,'05-街景夜色');
  await go('设备');
  const cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
  await expect(table).toHaveCSS('backdrop-filter','none');
  await go('提醒');await expect(track).toHaveCSS('backdrop-filter','none');await expect(lens).toHaveCSS('backdrop-filter','none');
  expect(errors).toEqual([]);
  console.log('Preview contact shadow, list watermark, table frost and no final rule, two-state switcher, automatic night scrim at 20/40 and reduced transparency passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
