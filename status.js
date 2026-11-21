/**
 * 登录态体检
 * 用法: node status.js
 * 退出码: 0=可用 / 1=失效 / 2=异常
 */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const USER_DATA = path.join(__dirname, 'data', 'yuanbao-profile');
const STATE = path.join(__dirname, 'data', 'yuanbao-state.json');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

async function openCtx() {
  const base = {
    executablePath: CHROME, headless: true, viewport: { width: 1280, height: 900 },
    args: ['--no-first-run', '--no-default-browser-check', '--disable-blink-features=AutomationControlled'],
  };
  if (fs.existsSync(STATE)) {
    const j = JSON.parse(fs.readFileSync(STATE, 'utf8'));
    const ctx = await chromium.launchPersistentContext(path.join(__dirname, 'data', 'runtime-profile'), base);
    await ctx.addCookies(j.cookies || j);
    return { ctx, source: 'cookie' };
  }
  return { ctx: await chromium.launchPersistentContext(USER_DATA, base), source: 'profile' };
}

(async () => {
  let r = {};
  try {
    const { ctx, source } = await openCtx();
    const page = ctx.pages()[0] || await ctx.newPage();
    await page.goto('https://yuanbao.tencent.com/chat', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(5000);
    const st = await page.evaluate(() => ({ notLogin: (document.body.innerText || '').includes('未登录'), hasInput: !!document.querySelector('[contenteditable="true"]') }));
    r = { source, status: (!st.notLogin && st.hasInput) ? 'OK' : 'EXPIRED', ...st };
    if (fs.existsSync(STATE)) {
      const j = JSON.parse(fs.readFileSync(STATE, 'utf8'));
      const t = (j.cookies || []).find(c => c.name === 'hy_token');
      if (t) r.hy_token_expires = (t.expires && t.expires > 0) ? new Date(t.expires * 1000).toISOString() : 'session';
    }
    await ctx.close().catch(() => {});
  } catch (e) { r = { status: 'ERROR', error: e.message }; }

  console.log(JSON.stringify(r, null, 2));
  if (r.status === 'OK') console.log('✅ 登录有效，可直接 node pipe.js "<链接>"');
  else if (r.status === 'EXPIRED') {
    console.log('⚠️ 登录已失效。按场景选：');
    console.log('  · 人在电脑前 → node login.js（弹窗扫码）');
    console.log('  · 人不在电脑 → node qr.js --shot-only（后台出二维码图），或手机微信"元宝"转发降级');
  } else console.log('❌ 异常:', r.error);
  process.exit(r.status === 'OK' ? 0 : (r.status === 'EXPIRED' ? 1 : 2));
})();
