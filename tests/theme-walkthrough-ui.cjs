// Verify real renderer colors and keyboard focus on default body portals.
const { chromium, expect } = require('@playwright/test');
const { installMock } = require('./studio-review-mock.cjs');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { mkdirSync } = require('node:fs');
const out = process.env.OFFICIAL_THEME_OUT;
if (out) mkdirSync(out, { recursive: true });
const entry = pathToFileURL(resolve('dist/ui/index.html')).href;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const css = (node,key) => node.evaluate((el,key) => getComputedStyle(el).getPropertyValue(key),key);
const rgb = hex => 'rgb(' + [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)).join(', ') + ')';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--allow-file-access-from-files'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN', reducedMotion: 'reduce' });
    const p = await context.newPage();
    await context.addInitScript(installMock, { portable: true, historyDelay: 120 });
    await p.goto(entry);
    await p.evaluate(() => studioReview.ready());
    const nav = p.getByRole('navigation', { name: '主导航' }), root = p.locator('html');
    const go = name => button(nav,name).click();
    const tray = await context.newPage();
    const toast = await context.newPage();
    await tray.setViewportSize({ width: 420, height: 565 });
    await toast.setViewportSize({ width: 460, height: 146 });
    await tray.goto(entry + '?surface=tray');
    await toast.goto(entry + '?surface=toast&kind=critical&device=headset');
    await tray.evaluate(() => studioReview.ready());
    const trayPanel = tray.getByRole('main', { name: '托盘面板' });
    const toastPanel = toast.getByRole('main', { name: '桌面电量提醒' });
    const shot = (page, name) => out ? page.screenshot({ path: resolve(out, name + '.png') }) : undefined;
    for (const [id,label,raised] of [['graphite','石墨白','#1d222c'],['ice','冰蓝灰','#1c2a3b'],['warm','暖钛灰','#2b251f'],['light','雾白','#ffffff']]) {
      const overlay = async (pop, portal = true) => {
        await expect(pop).toBeVisible();
        expect(await css(pop,'background-color')).toBe(rgb(raised));
        expect(await css(pop,'color')).toBe(await css(root,'color'));
        if (portal) expect(await pop.evaluate(el => !el.closest('[data-view]'))).toBe(true);
      };
      const plate = () => p.locator('[data-view][data-theme]').evaluate(el => {
        const css = getComputedStyle(el,'::before');
        return [css.backgroundImage, css.backgroundPosition, css.backgroundSize, css.opacity];
      });
      await go('设置');
      await p.getByRole('radio',{name:label}).check();
      const settingsPlate = await plate();
      expect(settingsPlate[0]).toContain(id === 'graphite' ? 'stage.webp' : 'stage-' + id + '.webp');
      await expect(root).toHaveAttribute('data-main-theme',id);
      for (const window of [tray, toast]) await expect(window.locator('html')).toHaveAttribute('data-main-theme', id);
      await expect(trayPanel).toBeVisible(); await expect(toastPanel).toBeVisible();
      expect(await css(trayPanel,'color')).toBe(await css(root,'color'));
      const critical = id === 'light' ? '#a52b2b' : '#ff9d96';
      expect((await css(toastPanel,'--toast-accent')).trim()).toBe(critical);
      expect(await css(tray.locator('[data-tray-device="headset"] strong'),'color')).toBe(rgb(critical));
      await shot(tray,id+'-tray'); await shot(toast,id+'-toast'); await shot(p,id+'-settings');
      const tip = button(p,'开机启动说明');
      await tip.focus(); await overlay(p.getByRole('tooltip'),false); await p.keyboard.press('Escape');
      const retain = p.getByRole('combobox',{name:'记录保留上限'});
      await retain.focus(); await retain.press('Enter');
      const list = p.getByRole('listbox'); await overlay(list); await shot(p,id+'-dropdown');
      await p.keyboard.press('ArrowUp');
      expect(await css(list.locator('[data-highlighted]'),'background-color')).not.toBe(rgb(raised));
      await p.keyboard.press('Escape'); await expect(retain).toBeFocused();
      await retain.click(); await p.getByRole('option',{name:'7 天',exact:true}).click();
      await overlay(p.getByRole('dialog')); await p.keyboard.press('Escape'); await expect(retain).toBeFocused();
      await go('记录'); expect(await plate()).toEqual(settingsPlate); await expect(p.locator('g[data-series]').first()).toBeVisible(); await shot(p,id+'-history'); const add=button(p,'对比设备');await add.focus();await add.press('Enter');
      await overlay(p.getByRole('menu',{name:'对比设备'}));await p.keyboard.press('Escape');await expect(add).toBeFocused();
      await go('设备'); expect(await plate()).toEqual(settingsPlate); const search=p.getByRole('searchbox',{name:'搜索设备'});await search.focus();
      expect(await css(search.locator('..'),'outline-color')).toBe(rgb((await css(root,'--focus-ring')).trim()));
      await shot(p,id+'-devices');
      await go('提醒'); expect(await plate()).toEqual(settingsPlate);
      const queue=p.getByRole('region',{name:'待充电'});
      const alert = queue.getByText('9%',{exact:true}).first();
      expect(await css(alert,'color')).toBe(rgb(critical));
      await go('总览');
      const hero=p.getByRole('region',{name:'主设备',exact:true});
      await expect(hero.getByText('低电量',{exact:true})).toBeVisible();
      expect(await css(hero.getByText('低电量',{exact:true}),'color')).toBe(rgb(id === 'light' ? '#80500d' : '#efb76c'));
      expect(await plate()).toEqual(settingsPlate);
      await shot(p,id+'-overview');
    }
    await go('设置');
    await p.getByRole('radio',{name:'自定义',exact:true}).check();
    for (const tab of ['总览','设备','提醒','记录','设置']) {
      await go(tab);
      await expect(p.locator('[data-wall-layer=main]')).toBeVisible();
      expect(await p.locator('[data-view]').evaluate(el => getComputedStyle(el,'::before').content)).toBe('none');
    }
    await tray.reload();
    await expect(tray.locator('html')).toHaveAttribute('data-main-theme', 'light');
    console.log('Five tabs, four palettes, shared live and reopened tray/toast, popovers, and status colors passed.');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
