# 文件结构、接口和 UI 映射

版本 v0.0.7。本文记录运行时可调用函数、插件、页面、按键和数据流。目录名称按项目约定保留为 `TRUCTURE.md`。

## 文件树

```text
.
├── .gitattributes                 Git 文本行尾策略
├── .gitignore                     环境、缓存、构建输出排除项
├── LICENSE                        项目许可证
├── README.md                      中文操作指南与本地部署
├── app.py                         启动参数、HTTP 路由和生命周期
├── start.bat                      Windows 源码启动
├── start.sh                       macOS / Linux 源码启动
├── requirements.txt               Python 运行依赖
├── package.json                   JS 测试命令与 Playwright 开发依赖
├── package-lock.json              Node 开发依赖锁文件
├── arc/
│   ├── __init__.py                VERSION、API、可选插件开关和页面清单
│   ├── desktop.py                 发现应用窗口浏览器并启动
│   ├── plugins.py                 插件描述、注册表与用户输入异常
│   ├── host.py                    内存会话、工作进程监督器
│   ├── worker.py                  子进程入口和资源约束
│   ├── runtime.py                 工作进程装配、分发、错误与事务
│   ├── syntax.py                  词法、语法、优先级和输入约束
│   ├── engine.py                  求值上下文、作用域、基础函数
│   ├── operations.py              代数、微积分、方程、矩阵和统计
│   ├── stat_table.py              可选工作表、频数、统计量、回归与图表数据
│   ├── presentation.py            结果、存储器、状态与 MathML
│   ├── constants.py               CODATA 2022 科学常数值、定义式与只读函数
│   ├── real_roots.py              图形视窗内的多精度实根搜索
│   └── graph.py                   数值采样、函数限制与符号分析
├── web/
│   ├── index.html                 桌面 HTML 入口
│   ├── app.webmanifest            主屏幕名称、图标和独立显示参数
│   ├── arc.svg                    原创标志与页面图标
│   ├── arc.ico                    Windows 应用图标
│   ├── arc-192.png                小尺寸主屏幕图标
│   ├── arc-512.png                大尺寸主屏幕图标
│   ├── main.js                    前端组合入口
│   ├── core.js                    注册表、客户端、页面壳、列表和弹层
│   ├── results.js                 共用结果模式、数值标记与预览
│   ├── constants.js               科学常数选单、符号与快捷编号
│   ├── history.js                 容量策略、历史恢复、绘图记录与容量子页
│   ├── ui.js                      DOM 工厂、图标、局部滚动
│   ├── scroll.js                  内容层三角箭头、自绘滑块与页面溢出处理
│   ├── device.css                 机身、分离/仅屏幕、键帽与低功耗样式
│   ├── screen.css                 显示区控件、页面布局、尺寸适配
│   ├── home.js                    主菜单、设置和帮助
│   ├── keypad.js                  计算器键表、物理键盘和剪贴板
│   ├── compact.js                 屏内键盘
│   ├── app-layout.js              大屏 APP 布局插件、四组触控键和导航
│   ├── app-layout.css             大屏显示区、折叠和宽窄屏样式
│   ├── input.js                   编辑、符号、变量、存储和重置命令
│   ├── catalog.js                 分组目录、引导、公式和矩阵模板
│   ├── templates.js               模板 SVG 图标、网格选择、触摸预览与底栏名称
│   ├── cas.js                     计算页、历史、算式与结果详情
│   ├── graph.js                   函数编辑、视窗、手势和追踪
│   ├── plot.js                    画布绘制、投影和坐标
│   ├── analysis.js                图形分析入口、结果和标记
│   ├── statistics/                统计页可选插件
│   │   ├── index.js               页面、表格编辑、任务、快照及菜单装配
│   │   ├── sheet.js               数据、批量粘贴、引用重排与撤销
│   │   ├── results.js             统计量及回归报告、详情和带入
│   │   ├── chart.js               箱线图、散点、回归曲线和读数
│   │   └── style.css              统计入口、表格与报告样式
│   └── math/
│       ├── plugin.js              转换器、编辑器与渲染器注册
│       ├── convert.js             可编辑树、参数名和语法转换
│       ├── editor.js              编辑命令、选区、路径、撤销栈
│       ├── view.js                数学盒排版、命中和结果渲染
│       └── math.css               数学轴、根线、分式、光标、选区
├── package/
│   ├── apk.keystore               本地签名文件，不纳入版本管理
│   ├── cloudflare/
│   │   ├── .gitignore              仅忽略本站构建、下载与测试产物
│   │   ├── BUILD_PROCESS.md        静态站点构建、部署、验证及 Android 构建对照
│   │   ├── build.py                下载和校验依赖、收集资源、生成站点及 ZIP
│   │   ├── preview.mjs             本机静态预览，应用站点响应头
│   │   ├── wrangler.toml           Pages 输出目录
│   │   ├── wrangler.assets.toml    可选 Workers Static Assets 配置
│   │   ├── service-worker.js       生成 sw.js 的缓存模板
│   │   ├── public/
│   │   │   ├── index.html          网页端显示区、面板和小窗返回按钮
│   │   │   ├── app.webmanifest     站点名称、独立显示及图标
│   │   │   ├── 404.html            缺失文件提示
│   │   │   └── _headers            CSP、权限和缓存指令
│   │   ├── plugins/
│   │   │   ├── python/cloud_bridge.py   WebAssembly 环境的 JSON 计算入口
│   │   │   └── web/
│   │   │       ├── entry.js        注册表、页面装饰与启动
│   │   │       ├── updates.js      构建检查、激活通知与保存后刷新
│   │   │       ├── storage.js      IndexedDB、退出补记与还原
│   │   │       ├── transport.js    BrowserCAS 和任务生命周期
│   │   │       ├── worker.js       在独立线程加载 Pyodide、接入 Python
│   │   │       ├── settings.js     网页设置、开关与清除操作
│   │   │       ├── viewport.js     整机测量、旋转与输入法布局锁
│   │   │       ├── keyboard.js     触控、输入法、组合输入与模板防穿透
│   │   │       ├── window.js       文档画中画和独立小窗
│   │   │       └── browser.css     安全区、紧凑面板、提示与窗口样式
│   │   ├── tests/
│   │   │   ├── verify.py           归档、共享代码一致性和边界验证
│   │   │   ├── upgrade.mjs         本地跨版本接管、安装失败、缓存复用和离线验证
│   │   │   └── browser.mjs         网页包三内核测试
│   │   ├── .work/                  本地下载缓存、临时目录、测试截图
│   │   └── output/                 site/、发行 ZIP、.sha256、manifest.json
│   └── android_arm/
│       ├── AndroidManifest.xml     应用清单、窗口、服务、SDK 配置
│       ├── BUILD_PROCESS.md        APK 构建步骤、插件和安装验证
│       ├── build.py                编译、依赖、打包、签名和验证
│       ├── native/
│       │   ├── CalculatorActivity.java   本机 WebView、系统栏和私有文件桥
│       │   ├── MathKeyboard.java         普通文本输入连接
│       │   ├── Engine.java               绑定服务、超时与取消
│       │   └── MathService.java          独立进程中的 Python 入口
│       ├── plugins/
│       │   ├── python/android_cas.py     数学状态编码、恢复和调度
│       │   └── web/
│       │       ├── index.html            移动页面入口
│       │       ├── entry.js              AndroidRegistry 和 AndroidShell
│       │       ├── keyboard.js           输入法、组合输入和编辑命令
│       │       ├── mobile.css            靠顶与移动布局
│       │       ├── persistence.js        本机历史、设置与草稿
│       │       ├── settings.js           Android 设置和清除
│       │       ├── template-touch.js     模板触摸事件
│       │       └── transport.js          原生计算传输适配
│       ├── tests/
│       │   ├── apk_browser.mjs     签名 APK 网页资源与数学归档联调
│       │   ├── device.ps1          隔离模拟器
│       │   ├── on_device.py        安装、触控、历史与交点回归
│       │   ├── outside.py          独立打包时的目录边界验证
│       │   └── verify.py           归档和运行库验证
│       └── output/                 已签名的 APK、校验值、报告和预览
├── design/
│   ├── math_input.md              输入需求参考
│   └── style_reference.md         视觉参考
├── docs/
│   ├── DEVELOP.md                 版本、开发、测试和构建记录
│   ├── TRUCTURE.md                本文件
│   ├── PLUGINS.md                 插件树和扩展契约
│   └── images/
│       ├── overview.png           阅读指南中的浏览器实测预览
│       ├── statistics.png         表格、统计量、回归和图表实测截图
│       ├── intersection.png       求交结果与对应图形标记
│       └── history.png            短结果与历史长式分段查看的截图
├── tests/
│   ├── test_engine.py             SymPy、语法、会话、曲线与分析测试
│   ├── test_statistics.py         独立统计数值对照与可选装配测试
│   ├── sheet.test.js              表格状态与公式移动测试
│   ├── test_host.py               子进程、HTTP 和存储测试
│   ├── test_contracts.py          跨语言语法、文档、版本和归档校验
│   ├── editor.test.js             编辑模型和转换层测试
│   ├── serve.py                   浏览器测试专用临时服务
│   └── browser.mjs                端到端测试、尺寸和截图
└── tools/
    ├── package.py                 便携归档、桌面打包与烟雾验证
    └── measure.py                 启动、内存和常用任务计时
```

生成目录不参与运行逻辑的版本维护。`.venv/` 是 Python 虚拟环境，`.uv-cache/`、`__pycache__/` 是缓存，`node_modules/` 仅用于开发。`build/browser/` 存放浏览器验证截图，`build/freeze/` 存放桌面打包中间文件。`dist/` 发布 `Arc-v0.0.7.pyz`、`Arc-v0.0.7-win32-AMD64.zip` 及同名 `.sha256` 文件。

## 运行链路

`arc.ENABLE_STATISTICS` 默认开启。`arc.PAGE_FILES` 声明可选页面所需资源，`page_plugins(exists)` 返回可装配页面的空格分隔名称。`app.page_assets` 用 `find_spec` 检查 Python 模块，静态资源按文件目录或便携 ZIP 查找。`GET /` 和 `GET /index.html` 替换 `@PAGES@`。两平台构建脚本用 `runpy.run_path` 读取同一版本、开关及资源清单，写入各自的 `<html data-pages>`。静态站点将 `stat_table.py` 按需加入数学归档。三个入口均在装配默认服务之后、创建页面之前等待 `optionalPages()`。服务失配或文件缺失时可用原有入口启动。

```text
网页键盘 / 屏内键盘 / 系统键盘 / 触屏
  → Shell.press → Page.press 或 command/input → Editor
  → 编辑树 → converter/calculator.write → source
  → Client.run → POST /api/run → Supervisor.run
  → 私有管道 → worker.run → runtime.process → dispatch
  → Context.parse → syntax.Node → Context.value → 注册函数 → SymPy
  → results / plot / plot-analysis / stat-table → 成功才提交快照
  → JSON → 历史、MathML、曲线、统计量或错误提示
```

会话权威状态分为两部分。浏览器的 `Shell` 保有页面、设置、历史、当前公式、选区、撤销栈、视窗和剪贴板。后端 `Session` 保有精确 Ans、M、变量和假设。前端只读取少量状态文本。精确对象不经展示字符串回传重建。

### Cloudflare 静态网页链路

```text
index.html → plugins/entry.js → BrowserRegistry → BrowserShell
  → BrowserCAS.run → Web Worker → Pyodide → cloud_bridge.request
  → store/session.execute → runtime.dispatch → 原数学插件
  → result + 可选 snapshot → 结果控制器、曲线或历史 → 同源存储
```

网页版只通过 HTTPS 读取资源，下节的 `/api/*` 接口属于本机服务。`build.py` 的 `sha/prepare` 校验下载，`archive/math_archive` 生成固定时间戳的压缩包，`collect` 收集通用 UI、专属插件、Python 运行库和许可，替换入口路径并生成 `sw.js`。`build` 复核文件数量、大小与未登记文件，生成部署目录、摘要和压缩包。`output/site/web` 是共享前端的只读副本。`runtime/0.27.7` 存放 Pyodide，`engine/cas-<摘要>.zip` 含数学库、原 `arc` 模块、`cloud_bridge.py` 及只读复用的 `session_codec.py`。`preview(port,record,override)` 默认仅从清单提供站点文件，测试可指定响应覆盖函数。

| 网页模块 | 接口与职责 |
| --- | --- |
| `entry.js` | `start` 在注册离线缓存的同时读取浏览器存储，完成首屏及路由恢复后撤下遮罩。`BrowserRegistry.use/add` 装饰工厂并替换设置和重置。`BrowserShell.sessionData/setLayout/press/header/list` 连接存储、显示、小窗、输入与帮助。 |
| `updates.js` | `watchUpdates(service)` 注册 `/sw.js` 并返回 Shell 绑定函数。`check` 在打开、恢复联网及重新可见时检查脚本。`probe` 向当前控制者发送 `arc:check`，收到 `arc:build` 回报时核对来源和构建号。`refresh` 在构建不同且会话可写时等待计算结束、保存并刷新一次。 |
| `service-worker.js` | `owned/previous` 仅匹配本应用新旧格式的 16 位构建缓存。`install` 预备并验证新缓存，成功后 `skipWaiting`。`activate` 接管客户页并删除旧缓存。`notify` 发送构建号，旧协议通过消息端口的回复或超时区分是否需要导航。`fetch` 只处理同源 GET，入口和已登记静态资源优先查新缓存。 |
| `transport.js`、`worker.js` | `BrowserCAS.send/run/drop/cancel/start/status/dispatch/stop` 实现共享传输协议。`open` 从 `idle` 启动唯一 Worker，`loading` 时保留首个请求，`ready` 后派发。主线程发 `start{snapshot}`、`run{id,payload}`，线程返回 `stage/ready/result/error`。`id` 与当前任务一致才交付，坐标请求按需等待读取，重置直接清空快照。 |
| `cloud_bridge.py` | `start(saved)` 在内存文件系统挂载已保存的 JSON，通过 `browser-session` 注册限定构造器的会话对象。`request(payload)` 接受 JSON 文本，返回原动作结果。`calculate/memory/reset` 成功时附上更新后的数学快照。 |
| `storage.js` | `openDatabase/access/createStorage` 管理 `qingchen-cas/sessions` 中的 `qingchen-cas:v1`。`remember/schedule/flush/journal/checkpoint/clear/mount` 合并编辑、写入、关闭补记及清理。记录含 `version/savedAt/options/route/history/state/math/draft/graph/drawings/limits`。`validTree/restore/workspace` 校验并恢复树、位置和选区，提供 `draft()`。 |
| `settings.js` | `restoreOptions` 用选项表验证保存值。`settingsPage` 的 `current/open/render/press` 映射设置列表、F1、F2、F3、F6 与方向键。`command/reset` 同时重置历史、草稿、函数、图形与数学状态，保留偏好。 |
| `viewport.js`、`browser.css` | `mount/fit/pixels/resize/set/freeze/thaw` 测量安全区和面板高度。`#stage` 用 `--stage-w/h`、`--fit-w`、`--key-w`、`--gap` 控制尺寸。`#device` 的 `data-layout/mobile/stacked/compact` 调整布局。 |
| `keyboard.js` | `mount/configure/show/hide/insert/reset` 管理 `#ime` 普通文本输入目标。触控轻点 `.editor` 时聚焦，`beforeinput/input/compositionstart/compositionend` 交给 `press/paste`。模板区在原视图卸载后拦截同次触控的合成点击。关闭开关移除输入目标。 |
| `window.js` | `mount/open/back/windowButton` 管理 `#popout`、`#away`、`#resume` 和 `/?window=1`。小窗使用同源计算器，交接前刷新存储，原页暂停写入并锁定面板。 |
| `index.html`、`service-worker.js` | `#boot` 的 `.ring` 在视口正中心显示不定进度，`.caption` 在下方显示加载文字与联合署名。`#stage[inert]` 在启动时禁用并模糊，恢复页面后解除。顶栏 `#engine` 用 `data-phase` 显示引擎加载阶段，`.graph-archive` 打开绘图记录。`install/activate/fetch` 预缓存界面、清理旧版本、按需缓存同源静态资源。 |

## HTTP 接口

仅监听本机，检查 Host 和 Origin。POST 需要 `Content-Type: application/json`，正文最多 65536 字节。`sid`、`job` 由前端随机生成，允许英数字、下划线和短横线，最长 64 字符。`job` 省略时默认为 `"0"`。响应禁用存储。

| 方法和路径 | 请求和返回 |
| --- | --- |
| `GET /`、`GET /<资源>` | 只读取 `web/` 下允许的类型，可从磁盘或应用归档读取 |
| `GET /api/info` | `{ok, version, api}`，不启动 CAS |
| `POST /api/open` | `{sid}` 注册桌面页生命周期并调用可选的 `warmup()`，返回版本。工作进程异步导入 SymPy，响应不代表已完成导入 |
| `POST /api/run` | `{sid, job, op, options?, ...}`，执行已注册动作 |
| `POST /api/cancel` | `{sid, job}`，只停止完全匹配的活动任务，返回 `{ok,cancelled}` |
| `POST /api/drop` | `{sid}`，删除该会话并停止其活动任务，返回 `{ok}` |

`options` 接收 `domain = real / complex`、`angle = rad / deg`、`digits` 和 `precision`。后两者为 3 到 100 的整数，数值计算精度至少为显示精度。界面默认值依次为 real、rad、12、32。

一个普通计算请求可写成下列 JSON。

```json
{
  "sid": "local-example",
  "job": "first",
  "op": "calculate",
  "source": "integrate(sin(x),x,0,pi)",
  "options": {"domain":"real","angle":"rad","digits":12,"precision":32}
}
```

| `op` | 增量请求字段 | 成功响应中的数据 |
| --- | --- | --- |
| `calculate` | `source` | `exact, approx, numeric, notes, autoApprox?`，同时提交精确 Ans |
| `memory` | `action = add / subtract / clear / read`，加减可选 `source` | M 的 `exact, approx, notes`，省略算式时加减 Ans |
| `inspect` | 无 | 当前状态 |
| `table` | `rows: string[][]`、`frequency?: boolean`、`task?`，排序另收 `column,reverse?` | `preview` 返回 `cells`，`sort` 返回 `order`，其他任务返回 `metrics,chart`。只读会话。 |
| `plot` | `sources` 数组、`min,max,steps` | `min,max,curves[]`，各曲线含等距 `ys` 与断开线段的索引 `gaps`，失去定义时用 `null` |
| `investigate` | `kind = roots / stationary / intersection / integral`、`source,min,max`，求交时还需 `other` | `exact,approx,notes,points[]`。搜索离散点时还有 `searched,numeric` |
| `coordinates` | `source,min,max,steps,indices`，一次 1 到 21 个索引 | `points[]`，按请求顺序返回坐标，函数无定义时 y 为空 |

每个坐标点含用于画布的 `x,y`，用于呈现的 `exactX,exactY,approxX,approxY` 和标记 `numeric`。`searched` 表示调用了视窗数值搜索。数值解没有可用的闭式时，精确字段为 `null`，显示插件选择近似字段并标 `≈`。混合解集保留能解析求出的各点。`coordinates` 与 `investigate` 均不修改 Ans。

所有成功的工作进程响应都有 `ok:true` 和 `state:{variables,functions,assumptions,memory,hasAns,approx}`。`functions` 以函数名为键，其值为 `{params,body}` 摘要。`state.approx` 提供变量、函数计算值和 M 的近似文本。显示值为 `{text,math}`，其中 `math` 为 MathML 片段或空值。运算失败用 `{ok:false,error}`，忙时另有 `busy:true`。请求格式错误、来源不匹配、静态文件不存在分别返回 HTTP 400、403、404。展示文本不应被当作适用于全部解集和函数的反向序列化协议。

### 统计表请求

`rows` 各行依次为 X、Y、F 三个字符串，空串表示空格。表格引用从 1 开始，不区分大小写，排序索引从 0 开始。支持前导 `=` 的计算器语法。每行至多三个单元格，最多 160 行，每格 512 字符。前端检查序列化的 `rows` 不超过 56,000 UTF-8 字节，留出协议开销。开启 `frequency` 后按整数次数加权，空频数取 1，统计总频数最多 10,000。单列忽略该列空格，配对统计要求同一行的 X 和 Y 同时存在，空行跳过。

```json
{"sid":"table-example","job":"mean","op":"table","task":"pair","frequency":true,
 "rows":[["sqrt(4)","=2*X1+1","1"],["3","2*X2+1","2"]]}
```

- 默认任务 `preview` 对应与输入同形的 `cells`，元素为 `null`、`{exact,approx}` 文本或 `{error}`。隐藏的频数列不作为权重。`sort` 对 `column=0/1` 做稳定排序，`reverse` 默认关闭，空值置末。原表由前端按返回的 `order` 重排。
- `x / y / pair` 对应单列或成对统计。`metrics.n` 为总次数。列前缀为 `X.` 或 `Y.`，后接 `mean,sum,squares,std,variance,sampleStd,sampleVar,min,q1,median,q3,max,range`。成对统计另有 `products,cov,sampleCov,r`。示例中的 `X.mean` 为 `8/3`，`r` 为 `1`。
- `linear / quadratic / cubic / log / exp / power / inverse` 对应线性、二次、三次、对数、指数、幂、反比。系数为 `a,b,c,d` 的适用部分，另返回 `r2`，一次模型含 `r`。拟合方程与系数顺序见 `statistics/results.js` 的 `models`。带变换的模型在变换空间计算拟合指标。
- 每个指标为 `{exact,approx,numeric}` 或 `null`。单变量 `chart.box` 是五数概括，配对 `chart.points` 为 `[x,y,weight]` 列表，回归另含 `curve:{ys,gaps}`。图表浮点数超出范围或不能区分原数据时 `chart=null`，结果页仍可查看统计量。

## Python 内部接口

| 模块 | 类、函数与职责 |
| --- | --- |
| `app.py` | `main` 解析参数和区分工作进程。`make_server` 绑定回环地址。`ExitPolicy.update` 跟踪窗口并延时关闭。`Handler.local/reply/do_GET/do_POST/log_message` 负责同源、输出、路由和静默访问日志。 |
| `desktop.py` | `candidates` 枚举本机可用浏览器，`launch` 打开独立应用窗口或使用默认浏览器。 |
| `plugins.py` | `Plugin(id, setup, needs, api)` 描述扩展，`Registry.use/add/get/find` 校验并分发。`InputError` 携带可安全展示的用户提示。 |
| `host.py` | `build_host` 创建存储和执行插件。`VolatileStore.read/write/drop/empty` 管理有界 RAM。`Supervisor.warmup` 在锁内复用或启动空闲子进程，不占用任务或写快照。`Supervisor._ensure/_stop/_interrupt` 负责进程与定时终止，`run/cancel/drop/close` 面向宿主。 |
| `worker.py` | `run` 设定缓存和资源上限，初始化计算注册表，在专用标准流上读取任务、写回结果。仅内部父子进程使用快照序列化。 |
| `runtime.py` | `build_registry` 装配数学插件。`dispatch` 从 action 组取处理器，`process` 在独立快照上执行并提交，`error_text` 转换可预期错误。 |
| `stat_table.py` 读取 | `address/references` 处理表格地址与语法树引用。`Sheet.__init__/cell` 校验三列格式，按引用递归求值，用 `cache/active/errors` 避免重复、循环和错误扩散。`canonical` 在符号数无法比较时调用 SymPy 化简，识别相等数据。`preview/sample/order` 分别生成单元格、数据与权重或排序索引。 |
| `stat_table.py` 统计 | `summary` 通过 `FiniteRV/E/variance` 建立经验分布，按频数展开排序值的引用并以 `median` 取四分位数。`paired` 用同一权重向量和中心化矩阵点积计算协方差与 r。`regression` 通过 `Matrix.solve_least_squares` 解加权最小二乘，报告残差和决定系数。 |
| `stat_table.py` 输出 | `prepare/approximate` 对复杂函数列和数值模型使用 SymPy 额外 20 位计算精度，保留有理数精度。`metric` 控制输出近似标志及格式。`chart` 用已验证的数值和内部模型采样。`table` 分派任务，注册为 `action/table`。 |
| `syntax.py` | `tokens` 规格化字符并分词。`Node(kind,value,args)` 是不可变节点。`Parser.advance/expression/matrix_separator/parse` 实现优先级解析、矩阵行列、深度检查和完整消费。`parse` 为转换器入口。 |
| `engine.py` | `Session` 保存计算状态。`check_integer/bounded/valid_size` 检查整数范围、对象、矩阵与树规模。`checked_power/factorial/division/elementwise` 在参数检查后调用数学库。 |
| `Context` | `parse/symbol/lookup` 处理语法、符号、常量和本轮值。`scope` 建立词法绑定。`restrictions/require/restrict_function` 跟踪常见实数域和分母约束。`define/apply_definition` 捕获形参、函数体和约束，通过 SymPy Lambda 代入。`value/evaluate` 递归求值。`compute` 处理最外层赋值、假设、清除与最终检查。 |
| `Context.current_symbol(name) / rebind(value)` | 先检查当前作用域中的普通符号，然后选取当前假设或数域。读取已存数学对象时比较自由符号，变动才调用 `subs` 和 `bounded`。函数形参在处理函数体与约束时优先绑定。`presentation.memory` 同步 M 与省略算式时使用的 Ans，`state.display` 生成匹配当前假设的菜单预览，保留原对象。 |
| `engine.py` 注册函数 | `register` 建立别名及元数。`trig` 处理 DEG/RAD，`nth_root` 选择实根或主值，`piecewise` 处理分支，`elementary` 注册初等函数和引擎。 |
| `operations.py` 微积分 | `diff/integral/limit/aggregate/series/calculus` 处理阶数、积分上下界、左右极限、有限/无穷和、连乘、泰勒展开。 |
| `operations.py` 代数 | `residual/solutions/numeric_solve/differential_equation/substitute/expand/algebra` 处理等式残差、实复数与不等式解集、线性/非线性方程组、数值初值、常微分方程、代入和展开约束。 |
| `operations.py` 多元运算 | `partial_equation/transform/multivariate/advanced` 分发 `pdsolve`、拉普拉斯变换及其逆、梯度、雅可比矩阵、海森矩阵。 |
| `operations.py` 矩阵与数据 | `matrix/vector/eigen/linear` 校验形状、调用矩阵运算和提取重根。`statistic/median/combination/statistics` 处理等权经验分布、中位数及排列组合。 |
| `presentation.py` | `plain/format_value/decimal/formats/describe` 产生文本、MathML、数值近似和提示。`calculate/memory/state/summary/setup` 负责求值、M 操作、摘要和注册。 |
| `constants.py` | `setup` 注册 `physical(context,key)` 与 `finite_decimal(value)`。`MEASURED` 和 `VALUES` 存储 46 个 SI 推荐量。使用 SymPy 有理数和定义式，可精确写为有限小数时提供相等的文本。 |
| `graph.py` | `expression` 解析关于 x 或 X 的实函数。`compile_curve/numeric/sample/plot` 编译数值函数、剔除非有限点并检查中点断线。`window/point/coordinates` 处理区间与双格式坐标。`setup_analysis/investigate` 注册和分发符号分析、数值搜索和积分。 |
| `real_roots.py` | `compiled/real` 只对内部 SymPy 对象生成 mpmath 函数并筛选有限实数。`scan/refine/search/accept` 细化定义域边缘，按变号和导数零点分段，二分求根，验证残差、去重并按横坐标排序。 |

### 运算名称和别名

`engine.register` 注册的函数只接受明确的参数个数。其他可见命令还包括外层 `assume(name,flag)`、`clear(name)`、`name:=expr`、`f(x):=expr` 以及符号函数 `y,f,g,h,u,v,F`。一元自定义函数还支持 `f'(a)` 和高阶撇号求导。

| 类别 | 输入函数 |
| --- | --- |
| 科学常数 | `phys` 接收一个原始名字节点，按下表顺序查找，区分大小写，不查变量表。 |
| 初等与数值 | `sin cos tan cot sec csc asin acos atan atan2 acot sinh cosh tanh asinh acosh atanh exp sqrt root nthroot cbrt abs Abs ln log log10 sign ceil floor re im arg conjugate erf erfc sinc approx N vpa min max frac piecewise` |
| 数论和统计 | `factorial gcd lcm mod rem binomial nCr nPr mean median variance std` |
| 代数 | `simplify factor expand cancel together trigsimp expand_trig radsimp apart collect subs` |
| 方程 | `solve solveset nsolve dsolve ode pdsolve pde` |
| 微积分 | `diff derivative partial integrate int integral limit lim leftlimit rightlimit sum symsum prod product series taylor laplace ilaplace grad gradient jacobian hessian` |
| 线性代数 | `matrix Matrix det inv transpose rank trace norm rref eig eigenvals eye dot cross` |

### 科学常数键与编号

类别编号为 1–5。各行从左到右对应 `1234567890ABCDEFG`，例如 `phys(c)` 为 1、3。常数采用 [CODATA 2022 推荐表](https://physics.nist.gov/cuu/Constants/Table/allascii.txt) 的 SI 数值，`Vm` 指 273.15 K 和 101325 Pa。

| 类别 | `phys` 键 |
| --- | --- |
| 1 普适常数 | `h hbar c eps0 mu0 Z0 G lP tP` |
| 2 电磁常数 | `muN muB e phi0 G0 KJ RK` |
| 3 原子与原子核常数 | `mp mn me mmu a0 alpha re lambdaC gammaP lambdaCp lambdaCn Rinf mup mue mun mumu mtau` |
| 4 物理与化学常数 | `mu F NA k Vm R c1 c2 sigma` |
| 5 采用值 | `gn atm RK90 KJ90` |

## JavaScript 内部接口

| 文件 | 函数和核心逻辑 |
| --- | --- |
| `main.js` | 创建 `Registry`，顺序安装内置扩展，实例化 `Shell`。 |
| `core.js` | `Registry.use/add/get/all` 注册。`identifier` 生成会话和任务号。`Client.send/run/cancel/drop` 发出请求、管理任务与状态。`local.setup` 注册传输、内存会话和宽高比。`soft/isArrow/step/wrap` 构造功能键和方向循环。 |
| `Shell` | 构造末尾先 `draw()` 挂载首屏，再调用 `client.send("open")` 预热。`view` 取最上层视图。`editor/render/invoke` 分发服务。`guard/error` 统一处理同步或异步错误。`go/open/back/dismiss` 切换页面和弹层。`clearLayer/setLayout/draw/header` 更新键盘层、布局和显示。`setKeys(keys,caption)` 单独更新软键与右侧说明。`changeAngle/toggleDecimal/toast/hideNotice` 处理快捷设置与提示。`press/copy/paste/list/message` 处理命令、剪贴板、列表和确认框。 |
| `ui.js` | `el/span/button/svg/icon` 生成 DOM 和原创矢量图标。`ensureInView(container,target,pad,verticalPad)` 分别为水平箭头与竖向边缘留出空间。 |
| `scroll.js` | `attach` 安装滚动层。`sync` 重新登记当前视图的滚动容器。`schedule/refresh` 通过 ResizeObserver、scroll、formula-change 和动画帧合并重算。`edges/pan` 生成两端三角，每次平移约 68% 可视宽度。`scrollbar/drag/updateThumb/pageScroll/clamp` 管理拖动、点击、滚轮、滑块位置，以及小窗口整机滚动。 |
| `home.js` | `artwork` 生成入口图形。`help` 调用帮助列表，三端共享 `about(ui,details)` 返回的「关于弧光 CAS 计算」菜单项，展示联合署名、版本与平台说明。`homePage/settingsPage` 返回页面对象，内部 `open` 选择设置。 |
| `keypad.js` | `key/mount/keyboard` 分别生成键帽、安装面板和适配系统键盘。`navigation/science/numeric` 声明按键及 SHIFT/ALPHA 映射。 |
| `compact.js` | `compact` 复用当前 Editor，`change` 在数字、函数、字母之间切换，`done` 返回原视图。 |
| `app-layout.js` | `appLayout.setup` 注册 `layout/app`、`mount/app-layout`。`mount` 安装 `panel`，`active/toggle/sync` 管理启用、往返切换与卸载。`build/measure` 创建键盘、观察机身并选择宽版。`switchTab/refresh` 按当前页、矩阵、大小写和收放状态刷新。`mark/key/letterRows/templateKey` 创建图标及按键，`openField/press` 把主菜单直接输入和编辑命令转给原页面。 |
| 布局选项 | `core.panelLayouts(registry)` 提供内置布局及插件选项。三个入口使用同一注册表，Android 和网页 `settings.optionsFor(registry)` 同时用于设置与恢复校验。网页 `viewport.fit` 对插件布局跳过原比例计算，`BrowserShell.setLayout` 转交 `layout.set`。桌面和网页可用 `?layout=app`，固定尺寸参数仍优先选仅屏幕。 |
| `input.js` | `refresh/copy/paste/editMenu` 管理编辑和剪贴板。`memory/vars/symbols` 管理存储器、变量与常量。`input` 路由文本、模板、移动和工具命令。`reset` 执行经确认的会话更换。 |
| `constants.js` | `categories/table/physical` 将录入键映射成带 `scientific` 标志的原子。`picker` 以 `select/populate/focus` 联动两栏。`shortcutLetter/press` 解析编号，`confirm/back/choose` 切换焦点、插入或退出。 |
| `history.js` | `historySession(cache,valid)` 校验 `limits.calculations/drawings`，缺省 100/10，计算记录取末尾，绘图记录取开头。`recordDrawing` 按函数、角度和数域去重。`archive` 重开或清空绘图。`capacityPage` 的 `select/change/save/apply` 分别处理选行、调整、确认裁剪和提交。 |
| `catalog.js` | `entries/block` 将中文分类行变成引导定义和节点。`destination` 记录原编辑位置。`example/guide/catalogMenu` 装入例题、逐项填写和浏览目录。`pick/fill/finish/next` 控制步骤。`matrixBuilder/templates` 构造矩阵与数学模板。`templateItems(ui)` 为弹层与大屏键盘提供同一组 `{key,label,run}`，矩阵内自动增加行列命令。 |
| `templates.js` | `box/stroke/text/fraction/series/templateIcon` 生成 SVG 结构图标，所有参数框使用 `fill="none"`。`templateGrid` 接收 `{key,label,run}` 数组。`select` 移动高亮并更新右下角名称。`choose` 执行插入或进入矩阵尺寸选择。`press` 使用 CSS 列数支持上下移动和左右遍历。 |
| `results.js` | `createMode` 在初始化页面前创建结果服务。`echoes/selectOutput/select/summary` 为输出选择格式和等号或约等号。`preview/set/toggle/next/label` 处理临时预览、持久偏好和按键文案。输入树从不经过这些函数。 |
| `cas.js` | `page/historyItem` 创建工作区和当前显示值。`reuse/detail/records` 重用与查看。`loadEarlier/fillTape/selectedRow/showSelection/historyMove` 补载历史、定位和移动高亮。`recall/resume` 带入所选项或取消。`workKeys/browseKeys` 提供两种功能栏。`calculate` 递交输入并比较版本，防止异步结果覆盖更新的算式。`starter/render` 展示快捷任务和计算页面。 |
| `graph.js` 坐标 | `positionIndex/coordinates/coordinate/settle` 将追踪位置映射为索引，按需查询和缓存精确与近似坐标。标记分析点沿用原结果，移动时先显示采样值。 |
| `graph.js` | `standard/valid/graphPage` 提供初始范围、检查与页面状态。`currentView/repaint/select/add/remove/examples` 操作当前图形和曲线。`snapshot/hydrate/rememberView/restore` 保存或恢复当前曲线、视窗与网格。`sample/schedule` 采样、延迟刷新与丢弃旧响应。`setWindow/zoom/autoFit/toggleTrace/toEdit/table/investigate/windowForm/windowOptions` 管理分析、视窗、追踪、坐标表和编辑切换。`gestures/plotView/editorView` 绑定指针和生成画面。 |
| `plot.js` | `viewport/sampleAt/spacing/ticks/clamp/compact` 进行坐标映射、刻度选择和格式化。`paint` 绘制网格、坐标轴、彩色折线以及追踪标记。 |
| `analysis.js` | `analyze/select/request/show` 构造分析菜单、选择另一条曲线、请求结果并浏览。`choose/cycle` 在离散点间切换并标记。 |
| `math/plugin.js` | `notation.setup` 注册转换。`editor.setup` 注册编辑器工厂及 input、panel、expression、result 四个渲染器。 |
| `math/convert.js` | `chars/clone/node/atom/matrix/call/slotName` 构造节点。`empty/resolveSlots/resolveTree` 识别完全留空的可选参数并递归生成提交树。`emitNode/convert/juxtaposed/compoundBase/emptySlot` 负责转换、隐式乘法、复合底数和漏填检查。`fromText/tailName/numericEnd/numericStart/operandStart/operandEnd/ungroup/foldPowers/foldFractions` 处理粘贴、线性模式切换和运算优先级。 |
| `math/editor.js` | `seq/parent/locate/label` 按路径检索。`snapshot/mutate/undo` 按事务更新历史。`setMode/text/submission/load` 转换、检查、生成提交用 `{tree,source}` 与载入。`selectAll/bounds/selected/take/put/paste` 处理选区。`linear/insert/template/type/joinScientific/surround/unwrap/delete/move` 操作结构并识别科学计数法。`matrixInfo/resizeMatrix` 定位矩阵和增删行列。 |
| `math/view.js` | `em/small/box/total/glyph/row/column` 定义数学轴与盒尺寸。`bracket/shape/fraction/script/radical/typeset/sequence` 递归排版。`renderSequence/mountEditor` 生成静态或可交互公式，`draw/reveal/nearest/place` 实现光标、边缘留白与命中，触屏滑动取消定位。`output` 仅导入许可的 MathML 元素或回退为文本。 |

### 可选页面与统计前端

- `Registry.optionalPages` 根据本地入口的 `data-pages` 加载相对模块与 CSS，拒绝不合规则的路径。`homePage.shortcut` 按 `entries` 的位置把数字、字母和 F 键映射为索引。`home-entry` 插入图形与设置之间，`help-topic` 插入帮助。`--tile-count` 按实际数量最多取 4。更多入口用 `.tiles.multiple` 换行、垂直导航和自绘滚动条。停用统计后设置成为第三张卡片。
- `Shell.notifyPages(method,...args)` 派发 `reset/modeChanged/settingsChanged`。`recordLabels` 汇总 `dataLabel`，用于清空确认和帮助。`pageData` 从已有 `cache.extensions` 开始收集各页 `save()`，不覆盖未安装插件的快照。`Shell.paste` 优先把整块数据交给当前视图的 `paste`，没有处理时走共享编辑器。三个客户端的 `run(ui,op,data,background)` 用 `reading` 标记后台读操作，前台任务等待完成。坐标查询默认后台，统计预览显式选择后台。

| 模块 | 内部函数与职责 |
| --- | --- |
| `statistics/index.js` | `glyph/page` 注册图标和页面。`here/payload/dirty/load/tellError` 取路由、请求、编辑版本、原式和错误提示。`schedule/cellText/refreshCells` 合并 100 ms 内修改并刷新显示。`commit/focus/select/submit/edit/edited/change/confirm` 管理浏览、草稿、写入及批量变更。 |
| 统计任务与视图 | `request/analyze/analysis/sort/tools/reset/examples` 管理菜单、请求检查、排序和示例。`keys/reveal/render/press` 映射 F 键、光标可见性、网格和编辑行为。`enter/leave/resize/settingsChanged/modeChanged/reset/save/paste` 处理重新求值、过期响应、编辑模式、清除和保存。快照 `extensions.statistics={rows,row,col,frequency,draft}`。 |
| `statistics/sheet.js` | `blank/address/validRow/inRange/copy/check/retarget` 提供空行、位置、格式检查和引用重写。`Sheet.width/current/name/focus/snapshot/change/undo` 管理选中格、持久化输入与 30 次撤销。`write/paste/rearrange/insert/remove/sort/fill` 原子修改数据。保留完整标识符，新增或排序时同步更新引用，删除仍被其他行引用的行时中止。 |
| `statistics/results.js` | `models/labels/describe` 映射模型名、符号和中文指标。`showResults/close/copy/toCAS/detail/select` 生成结果、选择项、复制到会话剪贴板、写入 CAS 和切换全局精度。`statReport` 标记角度变化后应丢弃的结果。 |
| `statistics/chart.js` | `showChart/paint/px/py/line/text/select` 绘制高 DPI 箱线图、散点和拟合曲线，执行点击命中、步进和数据读数。图表页实现 `render/resize/press`。 |

### 编辑模型

- `Editor.delete(forward)` 优先处理选区。相邻的已填写模板先通过 `move` 进入对应边缘。退格只删除一个字符，空指数、下标或分母再退格时 `unwrap` 保留底数或分子。空首槽带有默认 `preset` 的未填写模板可一次取消。单独的阶乘号可以直接移除。移动不改动撤销栈、重做栈与修订号。`before/after` 跳至模板两侧，顶层跳至整式两端。`fromText` 解析上标及幂和分数的序列化形式，只有回写一致时才合并额外括号。
- `physical` 直接返回常数表中的数值。`historySession` 恢复旧快照时去除对应测量说明，保留其他提示。

- `Context.compute` 保留当前请求的 `input_tree`。`calculate` 对精确结果文本只作语法比较，若结构与输入相同且近似文本不同则返回 `autoApprox: true`。`selectOutput` 对该记录固定选取近似值，`echoes` 为旧记录比较本地记号。历史显示不重放计算，请勿用该标记替换精确 Ans。
- `notation` 通过 `readAtom` 按注册表查找 `phys` 原子。`linearItems` 和 `Editor.linear` 在单行模式与复制粘贴中保留常数的符号与操作边界。`surround` 包裹选区或当前等式一侧，`unwrap` 在删除外层时保留内部内容并防止相邻数位或变量名合并。

- `root` 是一串字符或 `{k, slots, ...}` 节点。`slots` 是由独立可编辑序列组成的数组。`fn` 附带函数名，`atom` 存储语义值和显示标签，`matrix` 保存行数、列数和按行排列的槽。
- `path = [节点序号, 槽序号, ...]` 交替定位，`pos` 是当前序列内的边界位置，`anchor` 是同层选区起点。草稿保留可点空框 `□`。正式提交沿原路径检查必填项，再生成计算树。双空积分限省为不定积分，缺阶数转一阶导数，缺根指数按平方根，带分数缺整数转普通分数。显式函数调用标有 `explicit`，不忽略空参数。`Tab` 遍历时仍可找到可选槽。
- CAS 的 `cursor=-1` 表示编辑模式，第 i 条记录的输入与输出分别是 `2*i` 和 `2*i+1`。空输入按上键从最后一次输出开始，向下经过最新输出即退出。高亮移动只滚动当前行，不修改公式。EXE 按当前输入模式载入输入树或显示值，EXIT、AC 取消。上下键在有草稿时只用于公式导航。
- 每个盒子按数学轴上方和下方的高度排列。宽度由 DOM 内容决定，字号缩放有下限。指针从最近的 `.sequence` 和子项水平中点计算插入位置。光标移动和复杂表达式变高时只滚动其所在容器。
- 默认分数槽为分子、分母。根式为被开方数、根指数。幂和下标为底数、脚本。积分为函数、变量、可选下限与上限。极限为函数、变量、趋近值。求导为函数、变量、可选阶数。求和与连乘为通项、变量、下限与上限。二元方程组为两个方程和两个未知量。
- 命令模板与键入运算符有独立导航语义。物理键盘 `^` 和普通除法按优先级退出。面板专用幂、分数模板保留光标直到显式移动。选区可作为模板首参数。撤销和重做栈上限 60 步。输入限制由前后端分别检查。

## HTML 元素与事件映射

Cloudflare 专属 `html[data-version][data-build]` 分别标记发行版本与构建摘要，`data-pages` 仍声明启用的页面。`build.collect` 先对输入模板与资源求摘要，再写入 `index.html` 和 `sw.js`。`controllerchange` 触发版本核对，`online` 及 `visibilitychange` 触发后台检查。`arc:build` 携带 `build`，支持经 `MessagePort` 确认接收。普通重开不会清空用户存储。

| 选择器 | 显示或操作 |
| --- | --- |
| `#device` | 机身根。`data-layout` 一体、分离、仅屏幕或大屏 APP，`data-page` 当前页面，`data-layer` 修饰层，`data-fixed` 固定显示尺寸，`data-lite` 低功耗 |
| `#device[data-layout=app]` | 使用可用宽高，隐藏 `#pad-shell` 并解除 4∶3 约束。`data-wide-keys` 启用宽版排列。顶栏 `.expand` 往返切换大屏和完整面板。 |
| `#app-keyboard .app-toolbar` | `.app-tab[data-tab]` 的 `basic/templates/letters/tools` 分别是基本计算、数学模板、QWERTY、常用功能。`.app-fold` 设置 `data-folded`，收起后仅保留右侧打开按钮。 |
| `#app-keys` | `.app-key[data-command]` 复用 `Shell.press`。`case` 控制单次大写，`.app-template[data-template]` 按当前编辑器取得命令并插入。`data-group=menu/plot` 提供导航或视窗复位。原底栏仍可直接点按。 |
| `#display-shell > #bezel > #display` | 显示容器、凹槽与核心内容边界。默认 `--screen-ratio: 4/3` |
| `#status` | 页面名、主菜单/返回、M 与修饰标志、精确/近似、角度、停止、屏内键盘和布局切换 |
| `#content` | 活动页面或栈顶弹层，只有这一层接收页面命令 |
| `#softkeys > .soft[data-fn]` | 按列对应 F1–F6，空槽可以省略。`#toast` 用于非模态提示与错误 |
| `.template-grid > .template-key[data-template]` | 24 个 SVG 模板按钮。横屏 6 列，竖屏 4 列。矩阵内增加 4 个命令，横屏 7 列。`.current` 指示当前项，`#softkeys .template-caption` 显示对应名称 |
| `.scroll-layer .scroll-edges` | `.scroll-arrow.before/after` 仅出现在有遮挡的一端。`.clipped-left/right` 为公式两侧留白，点击不会进入编辑或触发历史详情 |
| `.scroll-rail .scroll-thumb` | 竖向滚动条可拖动、点按或使用滚轮。结果行只有横向滚动，历史共用一个竖向滑块。整机超出视口时滚动条在 body 下 |
| `#pad-shell > #pad` | 键盘面板。`.fn-grid` 功能键，`.nav-grid` 导航键，`.dpad` 方向与确认，`.science-grid` 科学键，`.number-grid` 数字和运算键 |
| `.key[data-key], .direction, .legend` | 主命令、方向、SHIFT 紫色与 ALPHA 绿色小字 |
| `.tiles > .tile[data-page]` | 主菜单 CAS、图形、可选的统计、设置。`.shortcut` 与按键按页面顺序生成，设置始终置末。`.home-description` 说明当前入口，`.home-actions` 提供操作和帮助 |
| `.stat-page .stat-head/.stat-column` | 行号及 X、Y、频数列标题，点列名跳至首行，`.weighted` 表示启用频数 |
| `.stat-grid .stat-row .stat-cell[data-cell]` | 数据网格与自绘滚动，`.current` 当前格，`.invalid` 错误格，`data-row/col` 对应零起始索引。显示区不足 165 像素高时，隐藏独立表头并通过 `data-column` 在每格内显示列名 |
| `.stat-address`、`.stat-page .input-panel` | 当前格地址、共享数学编辑器、写入键。`.editing` 区分浏览与光标编辑 |
| `.stat-report .stat-metric[data-metric]` | `.stat-mark/.stat-label/.stat-value` 显示指标符号、含义、当前结果。`.stat-model/.stat-tip` 说明模型和变换，详情复用 `.result-detail` |
| `.stat-chart .stat-canvas/.stat-readout` | 箱线、散点或回归图，以及当前选中点的坐标或频数 |
| `.constant-picker > .constant-list` | `.categories` 和 `.constants` 各自滚动。`.focused` 是当前栏，`.current` 是本栏选项。`.constant-row[data-constant]` 插入 `.scientific-atom`。F1 或 EXE 进入或选择，F2 或 EXIT 逐级返回。 |
| `.capacity .dimension` | `[data-limit=calculations]` 每次增减 10 条，`[data-limit=drawings]` 每次 1 组。上下选择，左右调整，数字键指定上限，F1 保存、F2 取消。`[data-context=shortcuts]` 在大屏下显示当前页的 `shortcutKeys`。 |
| `.curve-tabs .graph-archive` | 三端均提供绘图记录。`snapshot` 记录函数树及光标、视窗和网格，`hydrate` 恢复后用当前变量重新采样。 |
| `.list-body > .list-item` | 可滚动选择列表，`.current` 是当前项。`.settings-list [data-setting]` 对应设置字段 |
| `.message` | 消息或确认页，方向键滚动，F1 确认，F2 取消 |
| `.cas-page .tape` | 引导快捷任务或最近历史，`.history-source` 重用算式，`.history-answer` 打开 `.result-detail`。`.browsing` 取消输入栏高亮，`.tape .current` 指向选中的输入或结果 |
| `.input-panel .editor` | 真实编辑区。`data-source` 是即时草稿，`data-slot` 是参数名，`.submit` 执行，`.slot-label` 提示位置 |
| `.sequence[data-path] .math-item[data-index]` | 公式序列、树路径和子项索引。`.caret` 光标，`.hole` 缺项，`.selected` 选区，`.math-output` 结果 |
| `.guide-view .guide-head/.guide-info/.guide-steps` | 当前参数、中文说明、可点进度。`.matrix-size .dimension` 选择行列 |
| `.compact-view .mini-pad .mini-key` | 内嵌数字、函数、字母面板，编辑同一棵树 |
| `.plot-editor .curve-tabs/.curve-input` | 多条曲线的切换、添加、编辑。`.plot-examples` 调出例题 |
| `.plot-view .plot/.plot-legend/.trace-label` | 画布、活动曲线图例、坐标。点击追踪、拖动平移或追踪、滚轮缩放 |
| `.analysis-result .analysis-point/.analysis-note` | 符号坐标、近似坐标和说明，标记会回到绘图页面 |

### 功能键映射

| 视图 | F1 | F2 | F3 | F4 | F5 | F6 |
| --- | --- | --- | --- | --- | --- | --- |
| 主菜单默认快捷键 | CAS | 图形 | 统计 | 设置 | — | 帮助 |
| 主菜单停用统计 | CAS | 图形 | 设置 | — | — | 帮助 |
| 统计表 | 统计 | 回归 | 表格 | 修改或编辑 | 模板 | 写入 |
| 统计报告 | 详情 | 返回 | 精确或近似 | 复制 | 带入 | 图表 |
| 统计详情 | 带入 | 返回 | 精确或近似 | 复制 | — | — |
| 统计图表 | 返回 | 上一个 | 下一个 | — | — | — |
| CAS 工作区 | 运算 | 模板 | 变量 | 编辑 | 历史 | 计算 |
| 模板网格 | 选择 | 返回 | — | — | — | — |
| 工作区浏览历史 | 带入 | 返回 | 详情 | 近似或精确 | 历史 | — |
| 目录运算项 | 填写或插入 | 返回 | 示例 | 模板 | 说明 | — |
| 参数引导 | 下一项、计算或完成 | 取消或上一步 | 示例 | 模板 | 变量 | 插入 |
| 一般列表 | 选择 | 返回 | 按业务提供 | 按业务提供 | — | — |
| 矩阵大小 | 插入 | 取消 | 切换行列 | — | — | — |
| 历史列表 | 查看 | 返回 | 重用 | 清空 | 近似或精确 | — |
| 结果详情 | 重用 | 返回 | 近似或精确 | 复制结果 | 原式绘图 | 删除记录 |
| 图形输入 | 绘制 | 新增 | 删除 | 示例 | 模板 | 变量 |
| 绘图 | 函数 | 放大 | 缩小 | 追踪或退出 | 视窗 | 分析或坐标 |
| 自定视窗 | 应用 | 取消 | 上一项 | 下一项 | — | — |
| 分析列表 | 选择 | 返回 | 范围 | — | — | — |
| 分析结果 | 标记或返回 | 返回 | 上一个 | 下一个 | — | 可用时切换近似或精确 |
| 坐标表 | 追踪 | 返回 | 近似或精确 | — | — | — |
| 设置 | 更改 | 返回 | 帮助 | — | — | Android 键盘开关 |
| 屏内键盘 | 完成 | 函数或数字 | 字母 | 模板 | 符号 | 编辑 |

### 面板与物理键盘

`keypad.js` 的每条键表记录依次为主标签、主命令、副标签、副命令、字母、样式类。`txt:` 插入字符，`tpl:` 插入模板，`memory:` 操作 M，`f1` 至 `f6` 通过当前软键数组分发。方向键和 OK 由 `.dpad` 独立生成。

| 主键行 | SHIFT 副功能 | ALPHA |
| --- | --- | --- |
| SHIFT、OPTN、VARS、MENU | 修饰、函数目录、模板、设置 | — |
| ALPHA、x²、xⁿ、EXIT | 字母层、平方根、任意次根、撤销 | — |
| x、log、ln、sin、cos、tan | 角度、10 的幂、指数、反三角 | a–f |
| 分数、S⇔D、左括号、右括号、逗号、等号 | 带分数、近似、绝对值、倒数、阶乘、赋值 | g–l |
| 7、8、9、DEL、AC | 积分、导数、极限、编辑、重置 | m–o |
| 4、5、6、×、÷ | M+、M−、MR、方括号 | p–t |
| 1、2、3、＋、− | 求和、连乘、矩阵、小于、大于 | u–y |
| 0、小数点、×10ⁿ、负号、EXE | π、e、∞、Ans、近似 | z |

键盘事件将 Enter、Esc、Backspace、Delete、Home、End、Tab、Shift+Tab 和方向键转为通用命令。F1–F6 按屏幕映射，F7–F10 分别是运算、变量、主菜单、清空。Ctrl 或 Cmd 配合 A/C/X/V/Z/Y 对应全选、复制、剪切、粘贴、撤销、重做。配合左右键分别跳到当前模板之前和之后。计算期间 EXIT 优先取消当前任务。

## 工具与验证入口

- `tests/browser.mjs:assumptions` 使用自然书写逐键输入七步反馈算例。`tools/package.py:smoke` 从两种桌面发行包调用计算接口。Android `verify_engine` 在每一步之间重载归档里的 JSON 会话，`apk_browser.mjs` 再用包内界面执行算例。
- Cloudflare `tests/browser.mjs:assumptions` 在网页重载后继续计算。`tests/upgrade.mjs:legacySite/testUpgrade` 读取已校验的旧包，以 `preview(port,record,override)` 在同一回环地址提供不同构建。测试内 `ready/keys/check/noDownload` 验证页面、缓存、升级和网络请求。`override(file)` 仅用于本机测试时替换响应内容或状态。

- `tests/test_statistics.py` 核验插件启停、加权样本、回归系数、边界、精度及画图数据。`tests/sheet.test.js` 检查表格命令、快照和引用。`tests/browser.mjs` 的 `optionalPages/statistics` 覆盖丢失模块及端到端编辑。`tools/package.py:smoke` 同步验证打包入口与计算动作。
- Android `tests/apk_browser.mjs` 读取签名成品，在临时目录解出本地资源与数学归档，使用主机浏览器回放触控和存储，`requestCAS` 将 JSON 交给独立 Python 进程。`on_device.py:tap_label` 按可访问名称定位变化的卡片。Cloudflare `tests/browser.mjs:statistics` 使用部署包内的数学线程验证回归和持久化。

大屏模式下，`cas.fillTape` 在首次显示及高度增大时分批补载历史。`tests/browser.mjs` 的 `appLayout` 使用 `cmd/tab/template/layout` 检查布局切换、操作和计算。`package/cloudflare/tests/browser.mjs` 的 `appLayout` 通过 `metrics` 检查触控命中、显示区和键盘边界、上下栏高度与恢复。Android `tests/on_device.py` 的 `tap_label` 按控件名称定位收起、打开和返回完整面板按钮。

`package/cloudflare/tests/verify.py` 的 `check` 逐文件比对清单、ZIP、部署目录、原始共享代码和许可证。`package/cloudflare/tests/browser.mjs` 使用 `observe/open/shot/key/wait/paste/calculate` 操作静态包，`startup` 在入口加载暂停时检查模糊、圆心坐标与署名，并验证预热中的首个请求。`desktop/mobile/appLayout/waitForStage/catalog/popout/storage/retention/offline/restart` 验证真实计算和绘图、尺寸、输入法、示例、小窗、持久化、离线及进程重启恢复。命令见 [网页版构建流程](../package/cloudflare/BUILD_PROCESS.md)。

`tests/browser.mjs` 的 `resultMode/intersections` 检查全局显示模式、历史原式不变、坐标、交点列表和标记。Android 的 `tests/on_device.py` 新增 `result_modes`，`tests/verify.py` 使用 `build.APK` 定位当前版本。Android 的 `NativeClient.send("open")` 调用 `request(id,payload)` 发出只读 `inspect`，`run` 等待 `warming` 后提交首个请求。`cancel` 按 `warmId` 或任务号中断并阻止取消后的补发。`tests/on_device.py` 在首次按键前检查 `:cas` 进程。`persistence.js` 兼容 v0.0.2 历史，丢弃旧的单条近似锁定标志，保留双格式结果和算式。

- `tools/package.py` 的 `runtime_files/portable/desktop/smoke/main` 选择文件、归档、冻结、实际启动并核验发布包，写出 SHA-256。
- `tools/measure.py` 的 `memory/request/main` 可选统计进程树 RSS，测量本机端到端耗时。
- `tests/serve.py` 在测试中提供生命周期绑定到 stdin 的临时服务。`tests/browser.mjs` 的 `setup/watch/goto/press/type/pad/shot/submit/caretVisible/noOverflow` 提供浏览器操作和断言。`science/limits` 验证常数、编辑、自动近似、历史条数与绘图重开。`templates/history/scrolling/touchPan` 覆盖网格、历史选择、箭头、滑块与触摸手势。`homeAndCas/editor/settings/graph/small/catalogCheck/lifetime` 覆盖操作路径、低分辨率、目录例题、低功耗与取消恢复、刷新后清空。
- `tests/test_engine.py` 的 `Calculator/Operations` 分别验证求值上下文和封装后的动作。`tests/test_host.py` 的 `WorkerTests/WebAPI` 检查进程监督和 HTTP。`tests/editor.test.js` 以独立的 Editor 实例检查结构转换与导航。`tests/test_contracts.py` 的 `Contracts` 核对输入路径、文件索引、函数清单、文档链接、版本与已有构建包的校验码。
