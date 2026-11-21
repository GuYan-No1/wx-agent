/**
 * 登录助手（无界面模式）
 * 用法:
 *   node qr.js --quick         # 用当前关联的微信快捷登录
 *   node qr.js                 # 不用当前微信 → 切到二维码扫码（默认）
 *   node qr.js --shot-only     # 只出图就退出（把图发出去让人扫）
 * 可选: PROFILE=<dir> 指定档案目录
 */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const USER_DATA = process.env.PROFILE || path.join(__dirname, 'data', 'yuanbao-profile');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = path.join(__dirname, 'data', 'login-qr.png');
const shotOnly = process.argv.includes('--shot-only');
const QUICK = process.argv.includes('--quick');

(async () => {
  fs.mkdirSync(USER_DATA, { recursive: true });
  const ctx = await chromium.launchPersistentContext(USER_DATA, {
    executablePath: CHROME, headless: true, viewport: { width: 1280, height: 900 },
    args: ['--no-first-run', '--no-default-browser-check', '--disable-blink-features=AutomationControlled'],
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto('https://yuanbao.tencent.com/chat', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(4500);

  const st = await page.evaluate(() => ({ notLogin: (document.body.innerText || '').includes('未登录') }));
  if (!st.notLogin) { console.log('ALREADY_LOGIN'); await ctx.close(); return; }

  // 登录弹窗在微信开放平台 qrconnect iframe 里
  const offset = await page.evaluate(() => {
    const ifr = [...document.querySelectorAll('iframe')].find(i => (i.src || '').includes('open.weixin.qq.com'));
    if (!ifr) return null;
    const r = ifr.getBoundingClientRect();
    return { x: r.x, y: r.y };
  });
  console.log('IFRAME_OFFSET:', JSON.stringify(offset));

  if (offset) {
    const f = page.frames().find(fr => fr.url().includes('open.weixin.qq.com'));
    const target = QUICK ? '微信快捷登录' : '使用其他头像';
    const pos = await f.evaluate((kw) => {
      let best = null, bestArea = Infinity;
      for (const e of document.querySelectorAll('*')) {
        if ((e.textContent || '').includes(kw)) {
          const r = e.getBoundingClientRect();
          const a = r.width * r.height;
          if (a > 0 && a < bestArea) { best = e; bestArea = a; }
        }
      }
      if (!best) return null;
      const r = best.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    }, target).catch(e => { console.log('EVAL_ERR:', e.message); return null; });
    console.log('TARGET:', target, 'POS:', JSON.stringify(pos));
    if (pos) {
      await page.mouse.click(offset.x + pos.x, offset.y + pos.y);
      console.log('CLICKED:', target);
      await page.waitForTimeout(2500);
    }
  }

  await page.screenshot({ path: OUT });
  console.log('QR_SAVED:', OUT);
  if (shotOnly) { await ctx.close(); return; }

  const deadline = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadline) {
    await page.waitForTimeout(3000);
    try {
      const s = await page.evaluate(() => ({ notLogin: (document.body.innerText || '').includes('未登录'), hasInput: !!document.querySelector('[contenteditable="true"]') }));
      if (!s.notLogin && s.hasInput) {
        fs.writeFileSync(path.join(__dirname, 'data', 'login_state.json'), JSON.stringify({ ok: true, at: new Date().toISOString() }));
        console.log('LOGIN_OK');
        break;
      }
    } catch (e) {}
  }
  await ctx.close().catch(() => {});
})();
