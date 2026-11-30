const {chromium,expect}=require('@playwright/test');
const {installMock}=require('./studio-review-mock.cjs');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const {mkdirSync}=require('node:fs');
const out=process.env.LIST_THEME_OUT;
(async()=>{
 if(out)mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--allow-file-access-from-files']});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',reducedMotion:'reduce'});
  await p.addInitScript(installMock,{portable:true});await p.goto(pathToFileURL(resolve('dist/ui/index.html')).href);
  await p.evaluate(()=>studioReview.ready());
  const btn=(node,name)=>node.getByRole('button',{name,exact:true});
  const nav=p.getByRole('navigation',{name:'主导航'}),go=async name=>{await btn(nav,name).click();await p.mouse.move(0,1)};
  const check=async (el,pseudo=false)=>{
    const data=await el.evaluate((el,pseudo)=>{
      const mark=getComputedStyle(el,pseudo?'::before':undefined);
      return [mark.width,mark.boxShadow,mark.content,mark.backgroundColor];
    },pseudo);
    expect(data[0]).toBe('2px');
    expect(data[1]).not.toBe('none');
    expect(data[2]).toBe('""');
    const parent=pseudo?el:el.locator('..');
    await expect(parent).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  };
  const shot=async id=>out&&p.screenshot({path:resolve(out,id+'.png'),animations:'disabled'});
  const choices=[['石墨白','graphite'],['冰蓝灰','ice'],['暖钛灰','warm'],['雾白','light'],['自定义','custom-light'],['自定义','custom-dark']];
  for(const [label,key] of choices){
   await go('设置');await p.getByRole('radio',{name:label,exact:true}).check();
   if(key.startsWith('custom')){
     const opts=p.getByRole('region',{name:'自定义背景选项'});
     await btn(opts,key.endsWith('light')?'浅色':'深色').click();
     await btn(opts,key.endsWith('light')?'雪山':'星空').click();
   }
   await p.mouse.move(0,1);
   const cat=p.getByRole('navigation',{name:'设置分类'});
   await check(cat.locator('[aria-current]'),true);await shot(key+'-settings');
   await go('总览');
   const rail=p.getByRole('region',{name:'切换设备'});
   if(await btn(rail,'展台模式').getAttribute('aria-pressed')!=='true')await btn(rail,'展台模式').click();
   await check(rail.locator('[data-list-selection-mark]'));await shot(key+'-stage');
   await btn(rail,'列表模式').click();await p.mouse.move(0,1);
   await check(rail.locator('[data-list-selection-mark]'));await shot(key+'-list');
   await go('设备');
   const table=p.getByRole('table',{name:/^设备（/});
   await check(table.locator('[data-list-selection-mark]'));
   await expect(table.locator('[data-selected=true]')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
   await shot(key+'-device');
   await p.getByRole('combobox',{name:'设备排序'}).click();
   const option=p.getByRole('option',{selected:true});
   await expect(option).toHaveCount(1);
   expect(await option.evaluate(el=>getComputedStyle(el,'::before').width)).toBe('2px');
   await p.keyboard.press('Escape');
   await go('记录');await btn(p,'对比设备').click();
   const checked=p.getByRole('menuitemcheckbox',{checked:true}).first();
   await expect(checked).toBeVisible();
   expect(await checked.evaluate(el=>getComputedStyle(el,'::before').width)).toBe('2px');
   await p.keyboard.press('Escape');
   await go('提醒');
   await expect(p.getByRole('region',{name:'待充电'}).locator('[data-list-selection-mark]')).toHaveCount(0);
  }
  console.log('Leading mark: overview stage/list, device table, settings rail, sort and comparison menus; four official palettes and two custom modes.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
