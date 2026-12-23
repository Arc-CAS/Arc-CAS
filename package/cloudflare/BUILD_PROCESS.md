# 弧光 CAS 计算 · Cloudflare 网页构建与部署

应用 v0.0.7，界面和计算插件协议为 1。发布目标为 Cloudflare Pages 免费版，部署后浏览器通过 HTTPS 域名访问。本文最后一节也记录同版本 Android APK 的独立打包流程。网页端与 APK 可分别构建、发布或卸载。

## 直接部署成品

| 文件 | 用途 |
| --- | --- |
| [Arc-CAS-v0.0.7-Cloudflare.zip](output/Arc-CAS-v0.0.7-Cloudflare.zip) | 控制台直接上传，ZIP 根目录包含 `index.html` |
| `output/site/` | 与 ZIP 内容相同，适合目录上传及 Wrangler 命令行 |
| [校验码](output/Arc-CAS-v0.0.7-Cloudflare.zip.sha256) | ZIP 的 SHA-256 |
| [资源清单](output/manifest.json) | 文件总数、大小、逐文件 SHA-256 和发行版本，保留在本地 |

本次 ZIP 大小为 10,259,484 字节，SHA-256 为 `e3adeee62bda811681849108e399e88fa2aaaddcd503b1abe81275dd4abeb8b8`。重新构建时请以对应的 `.sha256` 文件为准。

1. 使用 Cloudflare 免费账号，进入 **Workers & Pages → Create application → Pages**，选择 **Direct Upload** 或 **Drag and drop your files**。输入当前可用的项目名，例如 `qingchen-cas`。名称只影响分配的网址，页面标题为「弧光 CAS 计算」。
2. 拖入上表的单个 ZIP，确认入口位于包的根目录，点击部署。也可上传 `output/site` 目录。**不要上传整个项目、`package`、`cloudflare` 或 `output` 父目录**。不需要指定构建命令、运行服务器、环境变量或密钥。操作入口见 [Pages 直接上传](https://developers.cloudflare.com/pages/get-started/direct-upload/)。
3. 部署完成后打开项目给出的 `https://<项目名>.pages.dev/`，点「CAS 计算」，输入 `2/6` 后按 EXE。再按 S⇔D，检查分数和小数能切换。界面就绪后自动预热，等待期间可以输入算式。
4. 绑定自己的域名时，在该 Pages 项目的 **Custom domains → Set up a custom domain** 添加域名。子域名如 `cas.example.com` 可按提示在外部 DNS 新增 CNAME 指向 `<项目名>.pages.dev`。根域名方案需先将该域名的 DNS 区域接入 Cloudflare。先在项目中关联，再按提示配置 DNS，等证书就绪再用 HTTPS 验收。参阅 [Pages 自定义域名](https://developers.cloudflare.com/pages/configuration/custom-domains/)。
5. 使用独立站点根路径 `/`。沿用旧部署项目名和 `qingchen-cas` 浏览器存储标识，改名后同一域名可继续读取原有记录。各浏览器按协议、主机名、端口隔离数据，临时预览域与自定义域的历史各自独立。建议尽早选定常用地址。更新时在同一项目新建生产部署并上传新 ZIP，保留原域名。浏览器检测到新构建后会在后台准备资源，自动切换页面。需要回退可重新发布之前已校验的静态包。

[Cloudflare 上传上限](https://developers.cloudflare.com/pages/get-started/direct-upload/)规定控制台拖放最多 1,000 个文件，单文件最多 25 MiB。[Pages 平台限制](https://developers.cloudflare.com/pages/platform/limits/)列出免费项目总文件限制。此版仅含 61 个文件，最大文件为 `pyodide.asm.wasm`，10,105,545 字节，约 9.64 MiB。ZIP 约 9.78 MiB。全部请求为静态资源读取，按 [Pages 计费说明](https://developers.cloudflare.com/pages/functions/pricing/) 无需按运算次数付费。本包不使用 Pages Functions、远程 CAS、不需要 D1、KV 或 R2。自有域名的购买与续费由域名提供商决定，直接用分配的网址即可。

## 运行方式与权限边界

- 网页使用原有编辑器、表达式转换、数学动作、图形绘制和分析插件。浏览器仅需支持 WebAssembly、ES 模块、Web Worker、CSS 容器查询和现代 JavaScript。Windows、Android、macOS、Linux 均可使用相应的现代浏览器。低内存手机可开启低功耗模式。设备承担计算，复杂任务会受内存与运算能力限制。
- `public/index.html` 是专属入口，`plugins/web/entry.js` 装配网页插件。首屏组装期间，`#stage` 设为 `inert` 并应用 8px 高斯模糊，`#boot` 的圆环独立居中，其下方显示「正在加载」和「JREion & 青尘工作室联合开发」。启用减少动态效果时保留静态环。首屏挂载后自动启动 Web Worker，恢复界面后立即移除遮罩。引擎预热期间顶栏显示阶段提示。线程请求同站点的 Pyodide 0.27.7、Python 标准库和数学归档，单独在线程中执行 SymPy 1.14.0 与 mpmath 1.3.0。未压缩的界面资源合计约 336 KiB，首次引擎文件总计约 17.4 MiB，实际线路传输量受 HTTP 压缩和缓存影响。此后的运算复用当前线程。按 EXIT 或「停止」可取消。
- `plugins/web/worker.js` 把数学 ZIP 写入 Pyodide 内存文件系统，通过 `sys.path` 加载 `plugins/python/cloud_bridge.py` 对应模块。`start` 恢复 JSON 快照，`request` 调度计算、存储器、图形采样、坐标与分析。存储对象通过受限的 SymPy 类型表编解码。计算不访问 `/api/*`，用户算式不上传到服务端。
- `plugins/web/storage.js` 优先将历史、草稿、设置、统计表、绘图和数学状态合并写入 IndexedDB 数据库 `qingchen-cas`、对象仓库 `sessions`。编辑合并间隔 110 毫秒。页面隐藏或关闭时主动提交，仍有待提交事务时用 localStorage 补记，下一次打开按时间恢复。IndexedDB 不可用则使用 localStorage，两者均不可用时提示本次临时使用。系统直接杀死进程、隐私模式、浏览器配额不足或清除站点数据仍可能丢失记录。不会跨设备同步，不建议在多个独立标签同时编辑同一份记录。
- 默认保留最近 100 条计算、10 组绘图和至多 4 条当前曲线。「设置 → 数据存储容量」支持直接输入或使用加减键，计算为 1–1000 条，每次增减 10 条，绘图为 1–100 组，每次增减 1 组。`limits` 与历史一同保存，旧版未设置时取默认值。可恢复精确 Ans、M、变量、假设与函数。个别无法编码的特殊数学对象会有提示。绘图保存函数、角度、数域、视窗和网格，打开后用当前变量重新采样。历史菜单与绘图记录可单独清理。「设置 → 清空浏览器记录」删除计算、统计表和绘图数据，保留偏好。清理全部站点数据会同时移除设置和离线缓存。
- `service-worker.js` 构建时生成 `sw.js`，用资源内容创建版本化缓存。首次安装只预缓存界面，数学资产在预热时缓存。跨版本安装先备齐新资源，再接管旧页。支持 Service Worker 且允许缓存的浏览器可在完成首次预热和缓存后断网复用。缓存失效可联网重新载入。静态缓存只匹配本源的已知路径。`_headers` 限定同源脚本、Worker 与连接，开放 WebAssembly 执行权限，同源画中画框架可嵌入。建议为计算器使用独立子域，避免与其他站点共享根路径和存储。
- 桌面端顶栏「小窗」响应用户点击，优先申请文档画中画，可用时置顶，其他环境退回普通可调大小的弹窗。小窗大小受屏幕可用尺寸和浏览器限制。主页面在交接前保存，锁定面板并暂停写入，关闭小窗或点「回到本页」后重新读取。浏览器可能要求允许弹窗。
- 大屏 APP 使用 `web/app-layout.js`、`web/app-layout.css` 和相同模板目录。点右上角、在设置中指定或使用 `/?layout=app` 进入。键盘四组按键按窗口宽高重排，收放只改变内容区高度。网页 `viewport` 继续提供安全区与输入法尺寸锁，不对大屏套用仿真面板比例。右上角再次点击会返回本轮先前的自动、一体或分离布局。仅屏幕保留在设置中。选择的布局随同源记录恢复。
- 移动布局同时测量安全区、可视视口与实际机身。竖屏按宽高约束等比例适配，较短视口使用紧凑键距，横屏自动左右分离，选择仅屏幕时靠顶。`#ime` 是使用普通文字输入法的透明文本控件。轻触公式时锁定机身尺寸，优先使用 `interactive-widget=overlays-content` 和 `VirtualKeyboard.overlaysContent`，不支持该接口的内核仍会冻结尺寸。控件位于顶部并使用 18px 字号以降低自动缩放风险。没有禁用用户手动缩放。使用「设置 → 允许弹出系统自带键盘」或 F6 可以关闭，关闭后移除文本控件。系统输入法浮动方式、浏览器工具栏及强制视口策略仍由设备控制。
- `package/cloudflare` 以外只需读取共享模块、许可证和 Android JSON 会话适配器。构建不会更改这些文件。站点不含密钥库、APK、原生桥、桌面启动器、项目测试或额外服务端进程。其他平台运行不依赖本目录。

### 更新与缓存切换

将新 ZIP 上传至同一 Pages 项目并保留原域名及 `/sw.js` 路径。`build.py` 对入口模板、版本、静态资源和 Service Worker 源码计算稳定摘要，写入 `index.html` 的 `data-build` 和 `sw.js`。相同输入重新打包会得到同一构建号。`/`、`/index.html`、`/web/*`、`/plugins/*`、`/sw.js` 使用 `no-cache` 以便重新验证，带版本或内容摘要的 `/runtime/*`、`/engine/*` 保持长期缓存。

1. `plugins/web/updates.js` 注册同源脚本，指定 `updateViaCache: 'none'`。已接管的页面在启动、重新可见与恢复联网时调用 [registration.update()](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/update)。检查在后台完成。同一构建直接使用已有界面、运行库和数学归档。
2. 新版使用 `qingchen-app-<构建号>` 独立准备缓存。重新获取界面文件并核对 HTML 标识，升级时从旧缓存复制 URL 完全相同的运行库和数学归档，缺失资源按需下载。安装失败只清理候选缓存。成功后使用 [skipWaiting](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/skipWaiting) 和 [clients.claim](https://developer.mozilla.org/en-US/docs/Web/API/Clients/claim) 接管，在激活时清除本应用旧版本资源。
3. 页面比对 `arc:build` 消息和当前构建。相同则继续使用，发生变化时等待计算结束，保存会话后重新加载一次。小窗交接期间暂停写入的原页由小窗返回流程重开。存储不可用或写入失败时会提示用户自行保存后刷新。首次从 v0.0.6 等旧版升级时，旧页面没有消息处理器，若 1 秒内未收到确认，新 Service Worker 会对原计算器 URL 发起一次导航。此兼容路径依靠旧页的退出保存，不能等待旧版正在执行的运算。
4. 更新不会清空 IndexedDB 或 localStorage。已存变量中的 x 与当前假设在共享引擎中按作用域匹配。原有历史保留旧计算的输出，不自动重放赋值。重新执行 `diff(a,x)` 可核对结果。

### 统计页与可选资源

`build.py` 通过 `runpy.run_path` 读 `arc/__init__.py` 的 `ENABLE_STATISTICS`、`PAGE_FILES` 和 `page_plugins`。默认把 `web/statistics/` 中五份页面资源加入同源缓存，将 `arc/stat_table.py` 放入数学归档，把 `statistics` 写入 `index.html` 的 `data-pages`。关闭统一开关并重建后，统计页与表格动作均不可用，主页设置的编号自动跟随入口数量变化。原有 `mean` 等函数保留。

`Registry.optionalPages()` 在移除加载遮罩前装配页面。表格通过 `transport/cas` 调用同一 Pyodide 工作线程执行 `table`。预览合并和过期响应检查由统计页处理。`extensions.statistics` 保存原式、选中格、频数开关和未提交草稿。重开时校验页面是否存在，缺失时回主菜单。科学常数旧提示在历史恢复时清理。

## 从源码生成网页包

以下命令从项目根目录开始。Windows 可用 PowerShell 7、Python 3.10 以上版本和系统 `curl.exe`。macOS 或 Linux 可将 `python` 换为 `python3`，使用 `cd package/cloudflare`。下载与归档只用 Python 标准库和 curl，不用在原项目安装新的 Python 依赖。

```powershell
Set-Location -LiteralPath .\package\cloudflare
New-Item -ItemType Directory -Path .work\tmp -Force | Out-Null
$env:TEMP = (Resolve-Path .work\tmp).Path
$env:TMP = $env:TEMP
$env:TMPDIR = $env:TEMP
$env:PYTHONDONTWRITEBYTECODE = '1'
$env:npm_config_cache = "$env:TEMP\npm"
$env:WRANGLER_LOG_PATH = "$env:TEMP\wrangler-logs\"
python -B -X utf8 build.py
python -B -X utf8 tests/verify.py
Get-FileHash -Algorithm SHA256 -LiteralPath .\output\Arc-CAS-v0.0.7-Cloudflare.zip
```

1. `build.py` 从 `../../arc/__init__.py` 读取版本，按 `DEPS` 固定的 URL 与 SHA-256 下载 Pyodide npm 压缩包、SymPy 和 mpmath 的纯 Python wheel、Pyodide 和 CPython 许可证到 `.work/`。初次构建需要访问 npm、Python 包文件站和 GitHub 的原始许可文本。摘要不符立即中止。缓存完整后执行 `python -B -X utf8 build.py --offline` 即可重建。
2. `math_archive` 显式包含 `arc/constants.py`，将 CODATA 2022 数值与定义式编入同源 Python 归档。前端装配共享的 `web/constants.js`、`web/history.js` 和 `web/graph.js`，移除原平台绘图包装。`math_archive` 过滤测试、基准和解释器缓存。收录运行所需的 `arc` 模块，将 `../android_arm/plugins/python/android_cas.py` 作为 `session_codec.py` 只读复制，加入网页专用 Python 入口。文件按名称排序，使用固定 ZIP 时间戳。数学文件名含内容哈希。
3. `collect` 收录共享 `web` 模块和画面资源，跳过桌面入口。将 `public` 作为站点根目录、`plugins/web` 作为站点 `plugins`，提取五个运行库文件和许可证，替换构建占位符，生成 `sw.js`。
4. `build` 按前一份清单仅清理已不需要的生成文件。发布目录包含其他未知文件时中止。检查文件数量、单文件大小，写出站点、ZIP、摘要和清单。`tests/verify.py` 检查 ZIP 完整性、共享资产逐字节一致、数学模块、许可、响应头、静态入口和缓存范围。
5. `.work/`、`.wrangler/` 和 `output/` 是本目录内的生成内容，已独立忽略。仅从版本库检出时需要先构建。更新数学依赖时同时复核版本、来源、许可、摘要及示例回归，勿直接改 `output/site`。

## 本地预览、可选命令行部署

Node.js 22+ 可用 `node preview.mjs`，默认只监听 `http://127.0.0.1:8788/`。指定其他端口可运行 `node preview.mjs 8790`。它仅读取发布文件并应用响应头，不提供任何计算接口。按 Ctrl+C 停止。`file://` 不是可用的预览方式。

使用本地安装的 Wrangler 或按需执行下列命令。控制台直接上传无需运行这些命令。本次使用 Wrangler 4.108.0 做本地验证。

```powershell
npx wrangler@4.108.0 pages dev output/site --ip 127.0.0.1 --port 8788
```

若使用 CLI 正式发布，请先停止预览并登录自己的 Cloudflare 账号，项目名换为实际名称。已有项目跳过创建。Wrangler 接收目录，控制台可直接接收 ZIP。

```powershell
npx wrangler@4.108.0 login
npx wrangler@4.108.0 pages project create qingchen-cas --production-branch main
npx wrangler@4.108.0 pages deploy output/site --project-name qingchen-cas --branch main
```

`wrangler.toml` 的 `pages_build_output_dir` 指向 `./output/site`。如选用 Workers Static Assets，可单独通过 `npx wrangler@4.108.0 deploy --config wrangler.assets.toml --dry-run --outdir .work/wrangler-output` 检查资源绑定。该检查不上传。Pages 已能承载全部站点，选用其中一种托管即可。

## 验证与排错

在本目录使用现有 Playwright 1.61.1 开发依赖及浏览器内核。缺少依赖时，可在本目录运行 `npm install --prefix . --no-save --package-lock=false playwright@1.61.1`，将 `PLAYWRIGHT_BROWSERS_PATH` 指向本目录的 `.work/browsers` 后再运行 `npx playwright install chromium firefox webkit`。测试用浏览器安装和 Node.js 不进入部署包。

```powershell
python -B -X utf8 tests/verify.py
node tests/browser.mjs chromium
node tests/browser.mjs firefox
node tests/browser.mjs webkit
```

默认启动只监听回环地址的临时静态服务。`startup` 暂缓加载入口模块，检查 1240×820、844×390、320×240、390×844 下圆环中心与视口中心的偏差小于 1 CSS 像素。另检查启动署名、关于页面和预热期间提交的首个算式只运行一次。另可设 `$env:CAS_PREVIEW_URL = 'http://127.0.0.1:8788/'` 后运行 `node tests/browser.mjs chromium desktop catalog offline`，指向上文的 Wrangler 预览。测试使用独立浏览器上下文，截图存放在 `.work/browser/`。

`node tests/browser.mjs chromium assumptions upgrade` 在本地测试假设切换及缓存升级，也可用 `firefox` 和 `webkit`。运行升级测试时不要设置 `CAS_PREVIEW_URL`。若本地有 v0.0.6 的 ZIP 和校验文件，测试会在 `.work/browser` 下解出旧版本，按相同 URL 从旧缓存升级，核对历史、草稿、符号计算和运行库复用。还会模拟安装中断、同版本重开、下一次升级与源站离线。缺少旧包时只执行当前版本起的检查。

- 实测环境为 Windows 上的 Chromium、Firefox、WebKit。验证 82 个目录例题通过原表达式转换并由 SymPy 返回非空结果，另检查 `2/6`、`9/2`、`integrate(sin(x),x,0,pi)`、函数、Ans、存储器、历史精确与近似、`x+2` 与 `sin(x)` 的交点残差、网格和绘图恢复。WebKit 通过刷新验证页面重建，Chromium 与 Firefox 还会关闭页面后重开。Chromium 使用同一测试配置目录关闭并重启整个浏览器，验证曲线、精确分数及 Ans 恢复。WebKit 会忽略 `interactive-widget`，使用布局锁定路径。
- `node tests/browser.mjs chromium statistics` 检查主页顺序、公式引用、频数、线性拟合、图表读数、修改原式、三步退格、草稿重开、统计结果和清空记录。Chromium、Firefox 与 WebKit 均已通过该项和全套网页包测试。
- `node tests/browser.mjs chromium retention` 检查容量加减、直接输入、确认裁剪与重启、常数符号和变量隔离、绘图重开、大屏快捷键。可用 Firefox 或 WebKit 复测。
- `node tests/browser.mjs chromium appLayout` 可单独回归大屏布局。另用 Firefox 与 WebKit 验证 10 种不同视口的键盘命中、收起前后栏高不变、恢复普通面板尺寸、定积分、QWERTY、保存偏好和切换仅屏幕键盘。浏览器内核切换与前述测试命令一致。
- 三内核分别覆盖 13 组触控视口，从 320×568、568×320、640×280 到 768×1024 和 1024×768。检查全部面板按钮边界、横竖屏、模板点击、组合输入、禁用输入法和输入期间模拟高度收缩。另验证小窗交接、快速退出时保存、IndexedDB 受限及完全禁用存储。Chromium 另测无计算时的预热与缓存、断网刷新后首次计算、取消和清空。实际手机输入法与真实 macOS、Linux 设备的效果需在目标设备复查。
- 本地 Pages 预览使用发布目录验证同源 CSP、计算、绘图、菜单和离线缓存。没有向任何账号上传、注册域名或修改 DNS。线上发布后可在开发者工具确认所有请求来自本站，数学线程自动请求 `runtime/` 和 `engine/`，没有远程计算请求。
- 若加载引擎失败，检查站点根目录、WASM 文件响应为 `application/wasm`、脚本没有被重定向成 HTML，且 CSP 允许同源 Worker 与 `wasm-unsafe-eval`。检查代理是否改写了 `_headers`。更新后仍见旧页面时先关闭同一来源的标签和小窗再重新进入，谨慎使用「清除站点数据」，该操作会同时清掉历史。

## Android v0.0.7 独立打包过程

以下按现有 [Android ARM64 打包记录](../android_arm/BUILD_PROCESS.md) 说明 Android 流程。本次变量假设修复也已独立打包至 Android，浏览器访问无需安装 APK。Android 命令需在单独的终端中从项目根目录运行，避免把两套构建目录混在一起。

1. Android 项目位于 `package/android_arm`，应用名「弧光 CAS 计算」，包名 `online.cyandust.cas`，versionCode 7，最低 API 24，目标 API 35，仅 `arm64-v8a`。准备项目已有的 SymPy 1.14.0、mpmath 1.3.0 和已配置 `JAVA_HOME` 的 JDK。Android 脚本单独准备 SDK Platform 35、Build Tools 35.0.0、Chaquopy 17.2.0 和匹配的 CPython 3.12 运行库。
2. 切换到 Android 目录，将临时文件限定在其自己的 `.work/tmp`。下载的依赖由该目录的 `build.py` 依次校验。Android 的网页资源来自原始 `web` 和 Android 插件，不会读取 Cloudflare 发布目录。

```powershell
Set-Location -LiteralPath .\package\android_arm
New-Item -ItemType Directory -Path .work\tmp -Force | Out-Null
$env:TEMP = (Resolve-Path .work\tmp).Path
$env:TMP = $env:TEMP
$env:TMPDIR = $env:TEMP
$env:ANDROID_USER_HOME = $env:TEMP
python -B -X utf8 build.py --prepare
python -B -X utf8 build.py --offline --unsigned
```

3. `aapt2 compile/link` 编译图标、资源与清单，`javac --release 8` 使用 Android 35 的 `android.jar` 编译 WebView、输入连接和计算服务。D8 转换 Java 与 Chaquopy 桥为 `classes.dex`。应用和数学插件打入 `assets/chaquopy/app.imy`，数学依赖进入 `requirements-common.imy`，另加入标准库、引导文件和 `lib/arm64-v8a`。生成资产摘要后用 `zipalign -P 16 4` 对齐。
4. 由 Android 构建脚本读取原有 `../apk.keystore`，通过无回显提示提供口令。口令与签名文件都不进入网页包和构建文档。使用 `apksigner` 完成并检查 v2/v3 签名，复核证书、包名、ABI、版本和对齐。

```powershell
python -B -X utf8 build.py --offline --sign-only
python -B -X utf8 build.py --offline --verify
python -B -I -S -X utf8 tests/verify.py
Get-FileHash -Algorithm SHA256 -LiteralPath .\output\Arc-CAS-v0.0.7-arm64-v8a.apk
```

5. Android 发布文件为 `package/android_arm/output/Arc-CAS-v0.0.7-arm64-v8a.apk`，只分发签名后的 APK。覆盖安装需要相同的签名证书。Android 的 WebView 使用应用私有文件和本地服务，恢复记录不依赖 Cloudflare。详细的模拟器安装和交互回归见上述 Android 专属文档。
