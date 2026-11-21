const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const USER_DATA = path.join(__dirname, 'data', 'yuanbao-profile');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MARK = path.join(__dirname, 'data', 'login_state.json');

(async () => {
  fs.mkdirSync(USER_DATA, { recursive: true });
  const ctx = await chromium.launchPersistentContext(USER_DATA, {
    executablePath: CHROME,
    headless: false,
    viewport: { width: 1280, height: 900 },
    args: ['--no-first-run', '--no-default-browser-check', '--disable-blink-features=AutomationControlled'],
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto('https://yuanbao.tencent.com/chat', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});

  const deadline = Date.now() + 15 * 60 * 1000; // 15 分钟
  let ok = false;
  while (Date.now() < deadline) {
    await page.waitForTimeout(2000);
    try {
      const st = await page.evaluate(() => {
        const t = document.body.innerText || '';
        return { notLogin: t.includes('未登录'), hasInput: !!document.querySelector('[contenteditable="true"]') };
      });
      if (!st.notLogin && st.hasInput) { ok = true; break; }
    } catch (e) { /* 页面刷新瞬间忽略 */ }
  }
  if (ok) {
    fs.writeFileSync(MARK, JSON.stringify({ ok: true, at: new Date().toISOString() }));
    console.log('LOGIN_OK');
  } else {
    console.log('LOGIN_TIMEOUT');
  }
  await ctx.close().catch(() => {});
  process.exit(ok ? 0 : 1);
})();
