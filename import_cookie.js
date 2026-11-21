/**
 * 元宝 cookie 注入工具
 * 用法1（直接传 cookie 字符串）:
 *   node import_cookie.js "hy_user=xxx; hy_token=yyy; _qimei_uuid42=zzz"
 * 用法2（传一个 JSON 文件，内容为 [{name,value}] 或 {cookies:[...]}）:
 *   node import_cookie.js cookies.json
 * 生成的 data/yuanbao-state.json 会被 pipe.js 优先使用（可移植，不依赖本机 profile）
 */
const fs = require('fs');
const path = require('path');

const arg = process.argv[2];
if (!arg) {
  console.error('用法: node import_cookie.js "<cookie字符串>" | <cookies.json路径>');
  process.exit(1);
}

let cookies = [];
if (fs.existsSync(arg)) {
  const j = JSON.parse(fs.readFileSync(arg, 'utf8'));
  cookies = Array.isArray(j) ? j : (j.cookies || []);
} else {
  const str = arg.replace(/\r?\n/g, ';');
  cookies = str.split(';').map(s => s.trim()).filter(Boolean).map(kv => {
    const i = kv.indexOf('=');
    const name = kv.slice(0, i).trim();
    const value = kv.slice(i + 1).trim();
    return { name, value, domain: '.tencent.com', path: '/', secure: true, sameSite: 'None' };
  });
}

// 规范化：补全字段
cookies = cookies.map(c => ({
  name: c.name,
  value: c.value,
  domain: c.domain || '.tencent.com',
  path: c.path || '/',
  expires: c.expires || -1,
  httpOnly: !!c.httpOnly,
  secure: c.secure !== false,
  sameSite: c.sameSite || 'None',
})).filter(c => c.name && c.value);

const names = cookies.map(c => c.name);
const need = ['hy_user', 'hy_token'].filter(n => !names.includes(n));
if (need.length) console.error('⚠️ 警告：缺少核心 cookie:', need.join(', '), '（可能无法登录）');

fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
const out = path.join(__dirname, 'data', 'yuanbao-state.json');
fs.writeFileSync(out, JSON.stringify({ cookies, at: new Date().toISOString() }, null, 2));
console.log('✅ 已写入', out);
console.log('cookie 数量:', cookies.length);
console.log('包含:', names.join(', '));
