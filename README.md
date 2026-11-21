# wx-agent · 视频号解析管道

给一条微信视频号分享链接，自动拿到该视频的**逐字稿 + 核心总结**，并归档到本地。

## 为什么需要它

微信视频号的分享页是纯前端 + 微信客户端原生桥，外部脚本直接抓是空壳（实测：任何 UA 都只返回 2.7KB 空壳，视频流还是加密直链）。但腾讯自家的**元宝**能解析视频号内容——于是本项目的思路是：用 Playwright 驱动本机 Chrome 操作元宝网页版，把"解析"交给元宝，把"抓取 + 归档"做自动化。

## 工作流程

```
视频号链接 → 元宝网页版（混元多模态解析）→ 抓取回复 → 归档 data/results/*.md
```

- 登录态持久化在独立浏览器档案里，一次登录长期复用
- 元宝登录态**只存在 cookie 中**（`hy_user` / `hy_token`），不依赖 localStorage，因此也支持只给 cookie 的跨机复用

## 环境要求

- Node.js 18+
- 本机已安装 Google Chrome
- macOS / Linux（Windows 请设置 `CHROME_PATH` 指向 chrome.exe）

## 安装

```bash
git clone <repo-url> wx-agent
cd wx-agent
npm install

# 首次登录（扫码）
node login.js
```

Chrome 路径默认是 macOS 的 `/Applications/Google Chrome.app/...`，其他平台用环境变量覆盖：

```bash
export CHROME_PATH="/usr/bin/google-chrome"
```

## 项目结构

```
wx-agent/
├── pipe.js            # 主入口：解析一条链接
├── status.js          # 登录态体检
├── qr.js              # 无界面登录（快捷登录 / 二维码）
├── login.js           # 有界面扫码登录
├── import_cookie.js   # 注入 cookie（跨机复用）
└── data/              # 运行时生成（.gitignore 已排除）
```

## 用法

```bash
# 登录态体检（含 hy_token 到期时间）
node status.js

# 解析一条链接（默认无头静默）
node pipe.js "https://weixin.qq.com/sph/xxxx"

# 自定义指令
node pipe.js "https://weixin.qq.com/sph/xxxx" "提取逐字稿并拆成口播结构"

# 想看到浏览器窗口（排查用）
HEADLESS=0 node pipe.js "https://weixin.qq.com/sph/xxxx"
```

结果打印在终端，同时存到 `data/results/<时间戳>.md`。

## 各种场景怎么办

| 场景 | 处理 |
|---|---|
| 登录有效（人在不在电脑） | 零操作，直接跑 |
| 登录失效 + 人在电脑 | `node login.js` 弹窗扫码；或 `node qr.js --quick` 用当前微信快捷登录 |
| 登录失效 + 人不在电脑 | `node qr.js --shot-only` 出二维码图 → 发到手机 → 微信"扫一扫→相册"识别 |
| 想知道何时过期 | `node status.js` |
| 只剩 cookie | `node import_cookie.js "hy_user=..; hy_token=.."` |

`qr.js` 的三个分支：

```bash
node qr.js --quick        # 用当前关联微信快捷登录（需本机微信客户端）
node qr.js                # 切到二维码，后台等待扫码
node qr.js --shot-only    # 只输出 data/login-qr.png 后退出
```

## 输出示例

`data/results/<时间戳>.md` 内含：逐字稿（或还原版口播稿）+ 结构化总结。

## 已知限制

- 元宝的转写有时是视频原话，有时会明确标注为"近似还原版"——不是法律级逐字稿。需要 100% 逐字可自行对原视频跑 ASR。
- **原视频文件拿不到**：元宝页内不加载视频流（卡片是链接卡，转写在服务端完成）。
- 元宝的解析口子随时可能收紧，本项目会随接口变化调整。

## 免责声明

本项目仅用于**学习与技术研究**，自动化操作第三方平台存在被风控的可能。请：

- 控制调用频率，不要批量轰炸
- 遵守腾讯元宝、微信视频号的用户协议与相关法律法规
- 解析结果仅供个人学习，不得二次上传或商用
- 登录 cookie 等同于账号控制权，请自行妥善保管，切勿提交到仓库

## License

[MIT](LICENSE)
