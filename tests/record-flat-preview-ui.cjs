const {chromium,expect}=require('@playwright/test');
const {installMock}=require('./studio-review-mock.cjs');
const {pathToFileURL}=require('node:url');
const {resolve,join}=require('node:path');
const {mkdirSync,writeFileSync}=require('node:fs');
const out=process.env.SEGMENT_VIDEO_OUT;
const b=(scope,name)=>scope.getByRole('button',{name,exact:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--allow-file-access-from-files']});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',reducedMotion:'no-preference'});
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(installMock,{portable:true});await p.goto(pathToFileURL(resolve('dist/ui/index.html')).href);
  await p.evaluate(()=>studioReview.ready());
  const nav=p.getByRole('navigation',{name:'主导航'}), go=name=>b(nav,name).click();
  await go('设置');await p.getByRole('radio',{name:'自定义'}).locator('xpath=ancestor::label[1]').click();await p.waitForTimeout(510);
  const options=p.getByRole('region',{name:'自定义背景选项'});
  await options.getByRole('slider',{name:'蒙层强度'}).fill('20');await options.getByRole('slider',{name:'边缘渐隐'}).fill('40');
  for(const [tone,photo,key] of [['浅色','雪山','light'],['深色','街景','dark']]){
    await go('设置');
    await b(options,photo).click();await p.waitForTimeout(510);
    await b(options,tone).click();await p.waitForTimeout(510);
    if(key==='light'){
      await go('设备');const table=p.getByRole('table',{name:/设备（/});
      await expect(table.getByRole('columnheader',{name:'电量',exact:true})).toHaveCount(1);
      expect(await table.locator('thead').evaluate(el=>el.offsetHeight)).toBeLessThanOrEqual(1);
      if(out){await p.waitForTimeout(550);mkdirSync(out,{recursive:true});await p.screenshot({path:join(out,'设备-无可见表头.png')});}
    }
    await go('提醒');
    const group=p.getByRole('group',{name:'通知预览级别'}), thumb=group.locator('[data-preview-thumb]');
    await group.scrollIntoViewIfNeeded();
    for(const kind of ['segment-track','segment-thumb'])await expect(group.locator('[data-liquid-selection='+kind+']')).toHaveAttribute('data-refracting','true');
    const cdp=await p.context().newCDPSession(p),frames=[];
    const dir=out&&join(out,key);
    if(dir){
      mkdirSync(dir,{recursive:true});
      const region=await group.locator('../..').boundingBox();
      writeFileSync(join(dir,'crop.json'),JSON.stringify(region));
      cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{
        const name=String(frames.length).padStart(4,'0')+'.jpg';
        writeFileSync(join(dir,name),data,'base64');frames.push({name,t:metadata.timestamp??Date.now()/1000});
        void cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
      });
      await cdp.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1440,maxHeight:900,everyNthFrame:1});
    }
    const x=async()=>(await thumb.boundingBox()).x;
    const first=await x();
    await p.waitForTimeout(850);
    await b(group,'电量告急').click();
    const samples=await thumb.evaluate(el=>new Promise(resolve=>{
      const points=[],start=performance.now();
      function tick(t){points.push(el.getBoundingClientRect().x);if(t-start>285)resolve(points);else requestAnimationFrame(tick);}
      requestAnimationFrame(tick);
    }));
    const second=await x();expect(second-first).toBeGreaterThan(80);
    expect(samples.filter(x=>x>first+2&&x<second-2).length).toBeGreaterThan(1);
    await p.waitForTimeout(720);
    await b(group,'低电量').click();await p.waitForTimeout(330);
    expect(Math.abs(await x()-first)).toBeLessThan(1);
    await p.waitForTimeout(750);
    if(dir){
      await cdp.send('Page.stopScreencast');
      if(frames.length<15)throw Error('Insufficient animation frames');
      const lines=frames.map(({name,t},i)=>"file '"+name+"'\noption framerate 1000\nduration "+(frames[i+1]?Math.max(.001,frames[i+1].t-t).toFixed(3):'0.750')).join('\n');
      writeFileSync(join(dir,'frames.txt'),lines+"\nfile '"+frames.at(-1).name+"'\noption framerate 1000\n");
    }
    await cdp.detach();
  }
  expect(errs).toEqual([]);console.log('Device headers remain accessible without consuming space; two glass lenses and visible bidirectional animation in both themes.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
