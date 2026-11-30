const { chromium, expect } = require('@playwright/test');
const { installMock } = require('./studio-review-mock.cjs');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { mkdirSync } = require('node:fs');
const entry=pathToFileURL(resolve('dist/ui/index.html')).href;
const out=process.env.GLASS_WALL_OUT;
if(out)mkdirSync(out,{recursive:true});
const b=(p,name)=>p.getByRole('button',{name,exact:true});
const transparent='rgba(0, 0, 0, 0)';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--allow-file-access-from-files']});
 try{
  const ctx=await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce',locale:'zh-CN'});
  await ctx.addInitScript(installMock,{portable:true,historyDelay:90});
  const p=await ctx.newPage(), tray=await ctx.newPage(), toast=await ctx.newPage(), errors=[];
  for(const page of [p,tray,toast])page.on('pageerror',error=>errors.push(error.message));
  await tray.setViewportSize({width:420,height:565});await toast.setViewportSize({width:460,height:146});
  await Promise.all([p.goto(entry),tray.goto(entry+'?surface=tray'),toast.goto(entry+'?surface=toast&kind=critical&device=headset')]);
  await Promise.all([p.evaluate(()=>studioReview.ready()),tray.evaluate(()=>studioReview.ready())]);
  await expect(toast.getByRole('main',{name:'桌面电量提醒'})).toBeVisible();
  const go=name=>b(p.getByRole('navigation',{name:'主导航'}),name).click();
  const shots=async(page,id)=>{if(out)await page.screenshot({path:resolve(out,id+'.png'),animations:'disabled'});};
  await go('设置');await p.getByRole('radio',{name:'自定义',exact:true}).check();
  const options=p.getByRole('region',{name:'自定义背景选项'});
  for(const [tone,label] of [['graphite','深色'],['light','浅色']]){
   for(const [name,id,ink] of [['雪山','snow','rgb(21, 38, 56)'],['星空','night','rgb(245, 248, 252)'],['街景','city','rgb(245, 248, 252)']]){
    await go('设置');await b(options,label).click();await b(options,name).click();
    await expect(tray.locator('html')).toHaveAttribute('data-main-theme',tone);
    await expect(toast.locator('html')).toHaveAttribute('data-main-theme',tone);
    await expect(toast.locator('html')).not.toHaveAttribute('data-wall-fit','cover');
    const brand=p.locator('[data-view] > header img').first();
    await expect(brand).toHaveCSS('filter',id==='snow'?'brightness(0.23)':'none');
    const key=tone+'-'+id;
    await expect(options.locator('xpath=ancestor::section[1]')).toHaveCSS('background-color',transparent);
    await shots(p,key+'-settings');
    for(const [tab,view] of [['总览','overview'],['设备','devices'],['提醒','alerts'],['记录','history']]){
     await go(tab);
     await expect(p.locator('[data-view="'+view+'"] [data-wall-page]:visible')).toHaveCSS('background-color',transparent);
     if(view==='overview'){
      const labels=p.locator('[data-wall-device-copy]');
      for(const label of await labels.all())await expect(label).toHaveCSS('background-color',transparent);
      await expect(labels.first()).toHaveCSS('color',ink);
      const hero=p.locator('[data-wall-copy]');
      await expect(hero).toHaveCSS('background-color',transparent);
      expect(await hero.evaluate(el=>getComputedStyle(el,'::before').content)).toBe('none');
      await shots(p,key+'-stage');
      await b(p,'列表模式').click();await expect(p.locator('[data-wall-device-copy]').first()).toHaveCSS('background-color',transparent);
      await shots(p,key+'-list');await b(p,'展台模式').click();
     }else{
      if(view==='devices'){
       const header=p.locator('[data-view=devices] thead th').first();
       const refresh=b(p,'立即刷新'), search=p.getByRole('searchbox',{name:'搜索设备'});
       const sort=p.getByRole('combobox',{name:'设备排序'});
       await expect(refresh).toHaveCSS('color',ink);
       await expect(search).toHaveCSS('color',ink);
       expect(await header.evaluate(el=>el.closest('thead').getBoundingClientRect().height)).toBeLessThanOrEqual(1);
       const muted=await search.locator('..').evaluate(el=>getComputedStyle(el).color);
       expect(await search.evaluate(el=>getComputedStyle(el,'::placeholder').color)).toBe(muted);
       const selected=p.locator('tr[data-device-row][data-selected=true]');
       const low=ink==='rgb(21, 38, 56)'?'rgb(105, 67, 9)':'rgb(255, 218, 157)';
       await expect(selected.locator('[data-tone=amber] strong')).toHaveCSS('color',low);
       await expect(p.getByRole('region',{name:'设备预览'}).getByText('低电量',{exact:true})).toHaveCSS('color',low);
       await sort.click();
       await expect(p.getByRole('listbox')).toHaveCSS('color',ink);
       await shots(p,key+'-dropdown');
       await p.keyboard.press('Escape');
       await expect(p.getByRole('region',{name:'设备预览'}).locator('dl')).toHaveCSS('background-color',transparent);
       expect(await selected.locator('xpath=ancestor::table').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(transparent);
       await shots(p,key+'-devices');
       await b(p,'查看详情 · DualSense').click();
       await expect(p.locator('[data-view=detail] [data-wall-page]:visible')).toHaveCSS('background-color',transparent);
       await shots(p,key+'-detail');
      }else if(view==='alerts'){
       expect(await p.locator('#charge-heading').evaluate(el=>el.offsetWidth/el.parentElement.offsetWidth)).toBeLessThan(.65);
       await expect(p.locator('#charge-heading')).toHaveCSS('background-color',transparent);
       await shots(p,key+'-alerts');
      }else{
       const plot=p.locator('[data-history-plot]');
       await expect(plot).toBeVisible();
       await expect(plot.locator('..')).toHaveCSS('backdrop-filter','blur(7px) saturate(0.88)');
       await expect(p.locator('[data-event-lanes]')).toHaveCSS('background-color',transparent);
       await shots(p,key+'-history');
      }
     }
    }
    await expect(tray.getByRole('button', {name:/^DualSense/})).toHaveCSS('background-color',transparent);
    await shots(tray,key+'-tray');await shots(toast,key+'-toast');
   }
  }
  // Exact failure class: a bright photo dimmed until the page needs light ink.
  await go('设置'); await b(options,'深色').click(); await b(options,'雪山').click();
  await options.getByRole('slider',{name:'蒙层强度'}).fill('55');
  await expect(p.locator('html')).toHaveAttribute('data-wall-foreground','light');
  await go('设备');
  await expect(b(p,'编辑设备备注')).toHaveCSS('color','rgb(245, 248, 252)');
  await expect(p.locator('tr[data-selected=true] [data-tone=amber] strong')).toHaveCSS('color','rgb(255, 218, 157)');
  await shots(p,'snow-dimmed-devices');
  // A local crop can put nearly white behind some text and pitch-black behind others.
  await go('设置');
  await options.getByRole('slider',{name:'蒙层强度'}).fill('0');
  const png=await p.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=600;canvas.height=360;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,600,360);
    ctx.fillStyle='#101010';ctx.fillRect(0,0,294,360);return canvas.toDataURL('image/png').split(',')[1];
  });
  await options.locator('input[type=file]').setInputFiles({name:'split.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await expect(p.locator('html')).toHaveAttribute('data-wall-local','');
  await go('设备');
  const colors=await p.getByRole('searchbox',{name:'搜索设备'}).evaluate(input=>{
    const surface=input.parentElement, sheet=document.createElement('canvas').getContext('2d');
    const convert=color=>{sheet.clearRect(0,0,1,1);sheet.fillStyle=color;sheet.fillRect(0,0,1,1);return Array.from(sheet.getImageData(0,0,1,1).data)};
    return {bg:convert(getComputedStyle(surface).backgroundColor),fg:convert(getComputedStyle(input).color)};
  });
  const luminance=rgb=>rgb.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
    .reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const [lo,hi]=[luminance(a),luminance(b)].sort((x,y)=>x-y);return (hi+.05)/(lo+.05)};
  const blend=(a,b)=>a.slice(0,3).map((x,i)=>x*(a[3]/255)+b[i]*(1-a[3]/255));
  for(const extreme of [[0,0,0],[255,255,255]]) expect(contrast(colors.fg,blend(colors.bg,extreme))).toBeGreaterThan(4.5);
  await go('设置'); await b(options,'街景').click();
  await p.setViewportSize({width:520,height:680});
  await go('设置');await expect(options).toBeVisible();
  expect(await options.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await go('记录');
  const media=await ctx.newCDPSession(p);
  await media.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
  await expect(p.locator('[data-history-plot]').locator('..')).toHaveCSS('backdrop-filter','none');
  await media.detach();
  await p.emulateMedia({forcedColors:'active'});
  await expect(p.locator('[data-wall-layer]')).toBeHidden();
  expect(errors).toEqual([]);
  console.log('Six tone/photo pairs, five tabs, controls and status colors, tray/toast, dimmed snow, mixed local contrast and forced colors passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
