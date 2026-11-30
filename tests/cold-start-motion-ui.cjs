const {chromium,expect}=require('@playwright/test');
const {installMock}=require('./studio-review-mock.cjs');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const motion='[data-ambient-motion]';
const b=(p,name)=>p.getByRole('button',{name,exact:true});
const shot=el=>el.evaluate(c=>c.toDataURL());
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--allow-file-access-from-files']});
 try{
 const page=await browser.newPage({viewport:{width:1280,height:800},locale:'zh-CN'});
 let available=true, claims=0, returningNull=0;
 await page.exposeBinding('claimFixture',()=>{
   if(returningNull-->0)return null;
   if(!available)return false;available=false;claims++;return true;
 });
 await page.addInitScript(installMock,{portable:true,historyDelay:90});
 await page.addInitScript(()=>{
   // Read at call time, after the fixture bridge has initialized.
   const hook=()=>{if(window.powerManager)window.powerManager.claimMainIntro=()=>window.claimFixture();else queueMicrotask(hook);};hook();
   window.mockHidden=false;
   Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.mockHidden});
   window.hideMock=(hidden)=>{window.mockHidden=hidden;document.dispatchEvent(new Event('visibilitychange'));};
 });
 const url=pathToFileURL(resolve('dist/ui/index.html')).href;
 const canvas=page.locator(motion);
 const nav=page.getByRole('navigation',{name:'主导航'});
 const root=page.locator('[data-view]');
 const pick=async name=>{
   const radio=page.getByRole('radio',{name,exact:true});
   await radio.locator('xpath=ancestor::label[1]').click();
   await expect(radio).toBeChecked();
   await page.waitForTimeout(560);
 };
 returningNull=2;
 await page.goto(url+'?intro=pending');
 await expect(canvas).toHaveAttribute('data-playing','');
 await expect(root).toHaveAttribute('data-ambient-entering','');
 await expect(canvas).not.toHaveAttribute('data-playing','',{timeout:2500});
 expect(claims).toBe(1);
 await page.goto(url);
 await expect(canvas).toHaveAttribute('data-ambient-running','');
 await expect(canvas).not.toHaveAttribute('data-playing','');
 expect(claims).toBe(1);
 for(const label of ['石墨白','冰蓝灰','暖钛灰','雾白']){
   await b(nav,'设置').click();await pick(label);
   for(const n of ['总览','设备','提醒','记录','设置']){
     await b(nav,n).click();
     await expect(canvas).toHaveAttribute('data-ambient-running','');
     await expect(canvas).not.toHaveAttribute('data-playing','');
     let still=await shot(canvas);await expect.poll(()=>shot(canvas)).not.toBe(still);
   }
 }
 await pick('自定义');
 await expect(canvas).toBeHidden();
 await expect(canvas).not.toHaveAttribute('data-ambient-running','');
 await expect(page.locator('[data-wall-layer=main]')).toBeVisible();
 const custom=page.getByRole('region',{name:'自定义背景选项'});
 await b(custom,'雪山').click();
 await custom.getByRole('slider',{name:'蒙层强度'}).fill('20');
 await custom.getByRole('slider',{name:'边缘渐隐'}).fill('40');
 const store=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('yudian.appearance.wallpaper.v1')));
 await expect.poll(store).toMatchObject({source:'snow',veil:20,edge:40});
 available=true;
 await page.goto(url+'?intro=pending');
 await expect.poll(()=>claims).toBe(2);
 await expect(canvas).toBeHidden();
 await expect(root).not.toHaveAttribute('data-ambient-entering','');
 await b(nav,'设置').click();await pick('雾白');
 await expect(canvas).toHaveAttribute('data-ambient-running','');
 await expect(canvas).not.toHaveAttribute('data-playing','');
 await page.evaluate(()=>window.hideMock(true));
 await expect(canvas).not.toHaveAttribute('data-ambient-running','');
 let frozen=await shot(canvas);await page.waitForTimeout(240);expect(await shot(canvas)).toBe(frozen);
 await page.evaluate(()=>window.hideMock(false));
 await expect(canvas).toHaveAttribute('data-ambient-running','');
 await expect(canvas).not.toHaveAttribute('data-playing','');
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(canvas).not.toHaveAttribute('data-ambient-running','');
 await page.emulateMedia({reducedMotion:'no-preference'});
 await expect(canvas).toHaveAttribute('data-ambient-running','');
 await expect(canvas).not.toHaveAttribute('data-playing','');
 console.log('Ambient: one launch claim across reload, 4 themes × 5 tabs render changing canvas frames, custom first-open bypass and 20/40 persistence, hidden/reduced-motion stop.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
