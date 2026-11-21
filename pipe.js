/**
 * 视频号解析一键管道
 * 用法: node pipe.js <视频号链接> [指令]
 * 依赖: data/yuanbao-profile 中的元宝登录态（login.js 生成）
 * 输出: data/results/<时间戳>.md + .json
 */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const USER_DATA = path.join(__dirname, 'data', 'yuanbao-profile');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DEFAULT_PROMPT = '请提取这个视频号视频的完整文案（逐字稿），不要改动原话，然后再总结核心内容。';

async function openContext() {
  const HEADLESS = process.env.HEADLESS === '0' ? false : true;
  const baseOpts = {
    executablePath: CHROME, headless: HEADLESS, viewport: { width: 1280, height: 960 },
    args: ['--no-first-run', '--no-default-browser-check', '--disable-blink-features=AutomationControlled'],
  };
  // 优先使用可移植的 cookie（由 import_cookie.js 生成），否则用本机持久化 profile
  const stateFile = path.join(__dirname, 'data', 'yuanbao-state.json');
  if (fs.existsSync(stateFile)) {
    const j = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    const cookies = j.cookies || j;
    const ctx = await chromium.launchPersistentContext(path.join(__dirname, 'data', 'runtime-profile'), baseOpts);
    await ctx.addCookies(cookies);
    return ctx;
  }
  return chromium.launchPersistentContext(USER_DATA, baseOpts);
}

async function parseChannels(url, prompt = DEFAULT_PROMPT) {
  const ctx = await openContext();
  try {
    const page = ctx.pages()[0] || await ctx.newPage();
    await page.goto('https://yuanbao.tencent.com/chat', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3000);
    const notLogin = await page.evaluate(() => (document.body.innerText || '').includes('未登录'));
    if (notLogin) throw new Error('元宝登录态已失效（hy_token 可能过期），请重新提供 cookie 并运行 import_cookie.js');
    const ed = page.locator('.ql-editor[contenteditable="true"]').first();
    await ed.waitFor({ timeout: 15000 });
    await ed.click();
    await page.keyboard.insertText(prompt + '\n' + url);
    await page.waitForTimeout(800);
    await page.keyboard.press('Enter');

    try { await page.waitForSelector('.agent-chat__bubble--ai', { timeout: 180000 }); } catch (e) {}
    let last = '', stable = 0;
    const t1 = Date.now();
    while (Date.now() - t1 < 240000) {
      await page.waitForTimeout(4000);
      const t = await page.evaluate(() => {
        const md = [...document.querySelectorAll('.agent-chat__bubble--ai .hyc-common-markdown')];
        return md.length ? md[md.length - 1].innerText : '';
      });
      if (t && t === last) stable++; else { stable = 0; last = t; }
      if (stable >= 4 && last.trim().length > 50) break;
    }
    if (last.trim().length < 50) throw new Error('回复过短或未生成: ' + last.slice(0, 80));
    return { ok: true, url, reply: last, at: new Date().toISOString() };
  } finally {
    await ctx.close().catch(() => {});
  }
}

(async () => {
  const url = process.argv[2];
  if (!url) { console.error('usage: node pipe.js <视频号链接> [指令]'); process.exit(1); }
  const prompt = process.argv[3] || DEFAULT_PROMPT;
  try {
    const r = await parseChannels(url, prompt);
    const dir = path.join(__dirname, 'data', 'results');
    fs.mkdirSync(dir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const md = path.join(dir, ts + '.md');
    const js = path.join(dir, ts + '.json');
    fs.writeFileSync(md, '# 视频号解析 ' + r.at + '\n\n链接: ' + r.url + '\n\n---\n\n' + r.reply);
    fs.writeFileSync(js, JSON.stringify(r, null, 2));
    console.log('OK');
    console.log('MD:', md);
    console.log('--- REPLY ---');
    console.log(r.reply);
  } catch (e) {
    console.log('FAIL:', e.message);
    console.log('兜底：请在微信把该视频转发给元宝AI（指令：提取完整文案并总结），把结果贴回来。');
    process.exit(2);
  }
})();
module.exports = { parseChannels };
