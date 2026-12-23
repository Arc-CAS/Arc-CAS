# 开发与版本记录

## v0.0.7

桌面、Python 单文件、Android 与 Cloudflare 同步到 0.0.7。Android versionCode 为 7，沿用原包名、证书、API 1 和会话格式 1。旧版持久化记录无需迁移。

### 变量假设与已存表达式

SymPy 的同名符号带有不同假设时，结构比较可能不相等，参见 [SymPy 假设系统](https://docs.sympy.org/latest/guides/assumptions.html)。旧版保存 `a:=x^2` 后，`assume(x,positive)` 让新建的求导变量带上正数假设，旧表达式的 x 仍只带实数假设。结果出现 `diff(a,x)=0` 及两个不同的同名 x。

`Context.current_symbol` 按局部符号、显式假设、当前数域的优先级选择符号。`rebind` 读取变量、Ans、M、自定义函数体和约束时，仅对改变身份的普通自由符号调用 [SymPy subs](https://docs.sympy.org/latest/modules/core.html#sympy.core.basic.Basic.subs)。保留 Dummy、积分绑定变量、函数形参、图形横轴和赋值时捕获的数值。重绑定的结果仅用于当前操作，原始快照与历史保持不变。`presentation.state` 的变量、函数和 M 预览遵循同一规则。若赋值时已把表达式化简成常量，清除假设无法由常量反推出原式。

`tests/test_engine.py` 覆盖六类假设、清除、数域切换、函数与约束、矩阵、代入、求导、积分、方程、图形、预览和会话隔离。`tests/browser.mjs` 的 `assumptions` 和 `tools/package.py` 的 `smoke` 逐步执行反馈算例。三次导数均为 `2*x`，差值为 `0`。Android 在每一步重载 JSON，网页测试在添加假设和清除假设后重开页面。

### Cloudflare 缓存升级

`build.py` 将稳定的构建标识写入 HTML 和 `sw.js`。同一份输入可重复构建。首次预热保留按需缓存行为，更新时先准备完整的新缓存，复用路径未变的数学运行库。新 Service Worker 安装成功后立即接管，失败则保留原有版本。仅清理由本应用命名的旧构建，存储会话的 IndexedDB 和 localStorage 独立保留。

`plugins/web/updates.js` 检查当前页面与接管者的构建标识，待计算结束且保存成功后刷新一次。无更新时不重载页面。旧版页面不认识握手消息，沿用旧缓存名的客户端由新 Service Worker 兼容接管。生命周期依据 [Service Worker 更新流程](https://web.dev/articles/service-worker-lifecycle) 和 [WindowClient.navigate](https://developer.mozilla.org/en-US/docs/Web/API/WindowClient/navigate)。发布时保留原域名、`/sw.js` 路径和根作用域。升级测试与交付校验见 [Cloudflare 打包指南](../package/cloudflare/BUILD_PROCESS.md) 和 [Android 打包指南](../package/android_arm/BUILD_PROCESS.md)。

## v0.0.6

应用、Python 和 Node 清单、Windows 目录包、便携包、Android 和 Cloudflare 版本统一为 0.0.6。Android versionCode 为 6。保持 API 1、原包名、原签名证书和存储格式版本 1。

### 统计页与装配

- `arc/__init__.py` 的 `ENABLE_STATISTICS = True` 是统一开关。`page_plugins(exists)` 逐项检查后端模块和 `PAGE_FILES`。本机服务在返回入口时写入 `data-pages`，两个静态平台在构建时写入。修改后重启本机服务或重新打包。`Registry.optionalPages()` 动态加载同源脚本和样式，资源不可用时继续装配其他页面。`arc.runtime.build_registry` 条件安装独立的 `stat-table`。已有 CAS 函数 `mean`、`variance` 等仍归 `operations.py`。
- 主页先收集扩展入口，再追加设置。`homePage.shortcut` 根据显示顺序映射数字键和 F 键，普通面板、大屏 APP 和物理键盘保持一致。默认统计为 3、设置为 4。停用统计时设置为 3。多于四项时自动换行，`optionalPages` 还使用六个入口验证设置顺序、F6 和跨行定位。测试禁止依赖旧卡片的绝对位置，Android 使用 `tap_label`。
- 统计取用现有编辑器、菜单、变量、常数和结果服务。数据模型将公式存为三列文本，数值由 `action/table` 单独求出。`Sheet.cell` 用现有语法树和局部绑定解析引用，禁止赋值，错误按地址回传。编辑后 100 ms 合并预览，按任务版本和编辑器身份丢弃过期响应。后台读取沿用图形坐标的排队机制，避免抢占切页后的显示和退格操作。
- 表格操作参考 [CASIO 统计编辑器](https://support.casio.com/global/cn/calc/manual/fx-991CNCW_999CNCW_cn/using_calculator_apps/statistical_calculations.html) 和 [TI 列表统计](https://education.ti.com/html/webhelp/EG_TI84PlusCE/EN/content/eg_gsguide/m_stats/sts_stats101.HTML)。本应用保留每格公式，允许对同一张表随时分析 X、Y 或配对数据。频数开关保留原列，排序和行编辑维护引用。
- 使用 [SymPy 经验分布、期望与方差](https://docs.sympy.org/latest/modules/stats.html)、[矩阵最小二乘](https://docs.sympy.org/latest/modules/matrices/matrices.html) 及 [Python statistics.median](https://docs.python.org/3/library/statistics.html#statistics.median)。相同值先合并频数，协方差按原配对和权重计算。回归矩阵的行和右端同步乘以频数的平方根。变换回归在变换空间评估。回归采样复用 `arc.graph.sample`，用于显示的浮点坐标不参与数值统计。
- 桌面版只在内存中保存表格。持久化插件通过 `Shell.pageData` 收集页面可选快照，`extensions.statistics` 保存公式和未提交的编辑器。禁用插件时保留未知扩展数据。清空记录时同步清空扩展及当前页，显示确认文本由页面声明提供。旧历史只过滤原科学常数说明，其他计算错误和提示保留。

### 自然书写

参考 [CASIO 普通书面格式与模板跳转](https://support.casio.com/global/cn/calc/manual/fx-991CNCW_999CNCW_cn/inputting_expressions_and_values/inputting_an_expression_using_natural_textbook_format.html)、[TI MathPrint 编辑键](https://education.ti.com/html/eguides/scientifics/ti-30x-plus-mathprint/pdfs/en/ti-30x-plus-mathprint-guidebook_en.pdf#page=13) 与 [NumWorks 括号补全](https://www.numworks.com/calculator/update/version-20/)。三步退格是本应用明确采用的交互规则。光标在平方外时，先进入指数末尾，再删除数字，最后解除空指数并保留底数。已在指数内时直接编辑。单纯移动光标不生成撤销步骤。Ctrl 或 Cmd 配合左右键跳出当前模板。重新载入幂、分式时只在重新序列化逐字一致的情况下识别排版括号。Android 输入法对上标 ²、³ 保留结构。

### 验证重点

`tests/test_statistics.py` 对照 [TI 样本](https://education.ti.com/en/customer-support/knowledge-base/ti-83-84-plus-family/product-usage/34925)、CASIO 频数样本及 30 组固定种子的逐项展开数据，使用 Fraction 和标准库交叉检查。覆盖七个模型、正规方程残差、样本边界、未定义值、域错误、成环、精度、图表、等值符号表达式、精确输入与近似输入混合、缺包运行和 320×240 整窗大屏布局。`tests/sheet.test.js` 验证排序、增删、填充、容量与撤销的原子性。浏览器 `optionalPages` 和 `statistics` 检查插件缺失、编号、触控与按键、图表和低分辨率。发行包检查见 [Android](../package/android_arm/BUILD_PROCESS.md) 和 [Cloudflare](../package/cloudflare/BUILD_PROCESS.md)。

## v0.0.5

应用、Python、Node、Android 与 Cloudflare 发行包统一为 0.0.5，Android versionCode 为 5。沿用原签名、包名、会话格式和 API 1。

- 计算动作比较原语法树和引擎输出的语法树，忽略排版括号，避免用代数等价性误判约分、化简和变量引用。`autoApprox` 只影响对应输出，精确对象仍保存在 Ans。旧记录由结果插件比较保存的文本，不重新计算。
- 自然输入加入括号双向补全、选区成组、退格拆除外层和空分母回退。多参数函数与矩阵保留独立槽位。参考 [CASIO 的结构化输入与已有表达式复用](https://support.casio.com/global/cn/calc/manual/fx-82CNCW_95CNCW_350CNCW_cn/inputting_expressions_and_values/inputting_an_expression_using_natural_textbook_format.html)、[HP Prime 的录入与编辑键](https://h30434.www3.hp.com/psg/attachments/psg/palm-webossoftware/252120/1/HP_Prime_User_Guide_EN.pdf) 和 [NumWorks 的双向括号补全](https://www.numworks.com/calculator/update/version-20/)。本应用独立定义删除层级和选区边界。
- `codata` 和 `scientific-constants` 分别提供实际 SI 数值与选择器。按指定的五个类别选取 46 项，顺序参考 [CASIO 科学常数目录](https://support.casio.com/global/cn/calc/manual/fx-991CNCWII_999CNCWII_991CNCWIIMAX_999CNCWIIMAX_cn/advanced_calculations/scientific_constants.html)。对照 [NIST 2022 完整表](https://physics.nist.gov/cuu/Constants/Table/allascii.txt) 逐项核验。精确定义的非终止值从定义式计算，测量量取推荐中心值。新增常数需同步维护键、名称、数值与测试。
- `history` 将两套平台绘图包装合并为共享服务，删除 Android 的 `graphs.js` 和网页的 `plots.js`。`web/graph.js` 自身导出视窗和曲线快照，恢复时重新采样。三端默认限 100 条计算、10 组绘图。持久化平台支持直接输入 1–1000 条、1–100 组，触控和方向键分别按 10 和 1 调整。缩容有确认，保存按最新记录保留。旧快照缺少 `limits` 时使用默认值。
- 新增 `science/limits` 桌面端回归和 `retention` 浏览器测试，覆盖两列滚动、快捷编号、选区和持久化。Android 归档新增常数、近似显示检查。平台产物与实测范围见 [Android](../package/android_arm/BUILD_PROCESS.md) 和 [Cloudflare](../package/cloudflare/BUILD_PROCESS.md) 构建记录。

## v0.0.4

### 大屏 APP 布局（同版本）

保留 0.0.4、Android versionCode 4 及原协议。三个入口统一装配 `app-layout`，新文件为 `web/app-layout.js` 与 `web/app-layout.css`。重新生成的同名包以各自 SHA-256 为准。

- `panelLayouts(registry)` 合并原有布局和插件选项。右上角从普通面板进入大屏，返回时恢复本轮上一次使用的完整面板。设置中仍可进入仅屏幕。Android、网页的 `optionsFor` 按同一注册表装配选项并校验保存值。网页自适应插件只向新布局提供可用视口和安全区，跳过原机身测量。
- 新面板独立挂载，使用 `Shell.press`、`templateItems` 和 `templateIcon`。在编辑器中切换四组按键时保留原字段，菜单和绘图按上下文提供导航。侧重触控的按钮不重复显示 F1–F6。折叠通过 CSS 改变显示区高度，`fillTape` 补载历史，图形仍由原有 ResizeObserver 重绘。退出布局清除新面板节点、观察器及状态属性。
- `node tests/browser.mjs` 中的 `appLayout` 检查全部模板、矩阵操作、向导、历史、单行与自然输入、键盘切换和画布。网页目录运行 `node tests/browser.mjs chromium appLayout`，也可替换为 `firefox` 或 `webkit`。测试尺寸、触控命中、栏高、系统输入法和持久化。Android 检查范围见 [打包记录](../package/android_arm/BUILD_PROCESS.md)。

### 引擎预热与统一名称

三个平台统一为「弧光 CAS 计算」，在「帮助 → 关于弧光 CAS 计算」展示「JREion & 青尘工作室联合开发」。应用版本、Node 清单及锁文件同步为 0.0.4。Android versionCode 为 4，包名与签名不变。网页继续使用已有的站点和存储标识。数学算法和插件协议不变。

- 共享 `Shell` 在首次 `draw()` 之后调用 `send("open")`。桌面端 `/api/open` 调用可选的 `Supervisor.warmup()`，在锁内启动或复用进程。导入与注册发生在子进程，预热不创建任务或写入会话。`/api/info` 仍只读版本。
- Android 传输插件先用 `inspect` 绑定本地服务、加载数学库并读取状态。将等待预热的请求与只读预热分开编号，按 EXIT 时停止当前原生调用，避免就绪后再次派发已取消的运算。
- Cloudflare 入口并行准备离线缓存和浏览器存储。界面挂载后创建唯一计算线程，首次安装时给缓存接管页面最多 1.5 秒。首个请求可在加载期间提交，`ready` 后才启动 18 秒运算计时。退出或取消时丢弃旧线程的回调。
- 网页首屏加载样式直接放在 `public/index.html`。加载期间模糊并禁用机身，圆环中心随视口居中，加载文字和署名在下方，支持减少动态效果。前端就绪后立即解锁，数学引擎阶段提示放在顶栏，避免遮挡按键。
- `tests/test_host.py` 核验打开会话后进程已存在且首个任务复用。浏览器检查署名、加载遮罩、四组尺寸的圆心、首个请求、离线恢复与取消。Android 的打包校验、设备复测方法与网页发布步骤分别见 [Android 构建记录](../package/android_arm/BUILD_PROCESS.md) 和 [Cloudflare 构建记录](../package/cloudflare/BUILD_PROCESS.md)。

## v0.0.3

修复混合函数交点只显示条件集、历史列表与详情页分别使用不同显示状态的问题。应用、Python 和 Node 工程统一使用 0.0.3，Android versionCode 为 3。APK 延续「青尘 CAS 计算」名称、原应用标识、证书和存储格式。

- 新增 `arc/real_roots.py` 插件。图形分析优先保留 SymPy 离散解，未能列举时调用 `solver/real-window`。在当前横坐标区间内用 mpmath 二分求根，以导数零点补查相切与同一小区间内的两个根，再做定义域、残差、实数、去重和排序检查。重合区间独立处理，图形页支持 X 和 x。CAS 页的符号求解语义不变。
- `formatter/pair` 提供精确和近似显示值。新增 `coordinates` 动作，按原式及采样序号计算坐标。拖动追踪时先读数值采样，停稳 220 毫秒后才查询表达式，已查询点缓存在当前曲线内。改变视窗重新采样后失效。
- 新增 `web/results.js` 插件统一处理结果和关系符号。顶栏、S⇔D、软键和设置共用 `options.decimal`，不触碰输入树、草稿、图例、函数源码和精确 Ans。历史保存两种结果，临时近似预览只存在当前工作区。历史列表和变量菜单使用动态文本回调。
- Android 在恢复历史前初始化显示服务，读取旧记录时去掉旧的单次近似标志。原生与桌面传输都支持只读坐标请求。归档测试按当前版本选择 APK，避免误测旧包。详细流程见 `package/android_arm/BUILD_PROCESS.md`。
- 回归验证覆盖 `X+2=sin(X)`、自然对数相切、近邻双根、混合精确根、定义域空洞、渐近线和重合曲线。浏览器使用 `resultMode` 与 `intersections` 测试历史切换、原式保持、数值标记和坐标。Android 从 v0.0.2 覆盖安装验证旧历史，另运行完整模拟器测试。

### v0.0.3 网页静态发行

保留应用版本与插件协议。新增目录 `package/cloudflare/`，入口为 `plugins/web/entry.js`。打包时原样读取 `web/`、指定的 `arc/` 模块以及 Android 包中的 Python JSON 会话适配器。网页端不使用原生桥、回环 HTTP 计算服务或云端函数，其他平台的代码、构建入口和运行路径均独立于此目录。

- `build.py` 固定 Pyodide 0.27.7、SymPy 1.14.0、mpmath 1.3.0 及 SHA-256，生成站点、根目录带 `index.html` 的 ZIP、摘要和资源清单。数学归档以内容摘要命名。`wrangler.toml` 用于 Pages，`wrangler.assets.toml` 可独立预检静态资源。部署目标是 `output/site`，避免上传缓存、测试、密钥和清单。
- `BrowserCAS` 将 `transport/cas` 请求交给按需创建的 Web Worker。计算在 Pyodide 的内存文件系统中运行，调用原 `runtime.dispatch`。引擎加载时限 120 秒，运算时限 18 秒。取消、超时或离开页面会终止线程。重建时只恢复已提交的数学快照。`sw.js` 使用按构建版本区分的缓存，首屏只缓存界面，按需缓存计算库。
- `browser-storage` 将界面和计算状态合并为同一个版本化记录，写入同源 IndexedDB，页面关闭时用 localStorage 补记尚未完成的事务，按时间取较新值。`browser-graphs` 复用原绘图页进行重采样。`browser-settings` 提供本机清除和键盘开关。详细接口及路由见 [插件树](PLUGINS.md) 与 [结构索引](TRUCTURE.md)。
- `browser-viewport` 按安全区及面板实际高度计算宽度，触控横屏自动分离。`browser-keyboard` 将普通文本输入法事件交给结构编辑器，聚焦期间锁定布局。`browser-window` 在用户点击后申请画中画或独立小窗，交接期间暂停原页写入。

在 `package/cloudflare/` 运行 `python -B build.py`、`python -B tests/verify.py`。已装 Playwright 及对应浏览器后运行 `node tests/browser.mjs chromium`，另用 `firefox` 与 `webkit`。测试仅访问本机回环静态服务，可用 `CAS_PREVIEW_URL` 指向本机 Wrangler。测试截图位于该目录的 `.work/browser`，不写入共享截图目录。发布前同时核对原项目的版本与文档契约。详细命令及实测范围见 [网页打包文档](../package/cloudflare/BUILD_PROCESS.md)。

## v0.0.2

本版集中调整小屏 CAS 工作区，保留 v0.0.1 的计算和插件协议。版本号同步到 `arc/__init__.py`、`package.json`、锁文件、应用帮助和两种发布包。

- 增加 `template-grid` 渲染器。24 个模板在横屏按 6×4、竖屏按 4×6 排列。矩阵内附加 4 个行列命令。各图标有独立 SVG 图形与中文名称。所有方框均为空心，选中时反转线条颜色。键盘列数读取 CSS 变量，悬停或手指滑动只更新高亮与底栏说明。
- `resolveSlots/resolveTree` 在自然输入提交前简化可省略的参数，定积分上下限同时空缺、高阶导数未填阶数、任意次根未填根指数、带分数未填整数分别转为不定积分、一阶导数、平方根、普通分数。保留草稿、原路径和撤销记录，历史按实际提交结构显示。空槽验证仍拦截单端积分限、未完成嵌套和显式空参数。绘图用编辑版本号检查异步结果。
- CAS 空输入上键进入工作区历史。逐行向前或向后选中输出和输入，EXE 带入，EXIT 或 AC 取消。历史按需向前补载。初始挂载常规 5 条、低功耗 2 条，空间充足时继续补满。切换选择不改写编辑器与 Ans。
- `scroll` 插件在内容层外绘制左右三角和可拖动的细滑块。使用视口尺寸、滚动偏移、尺寸监听与动画帧合并刷新。可滚动结果行仅开放横向滚动，纵向滚动交给工作区。保留 1 CSS 像素容差以免小数布局误差产生伪溢出。缩减顶栏、功能栏留白、输入栏及公式字号，保留软键最小高度。
- 验证 `89×105` 的短结果、历史跨页、空输入上下键、非空算式保护、精确与近似带入、模板省略与必填错误、箭头显隐、触摸滑动与滑块拖动。回归入口为 `templates/history/scrolling/touchPan`，连续触摸滑动使用 Chromium 的触摸事件接口。测试注意区分移动手势和点按。

## v0.0.1

首次发布。应用名为弧光 Arc。程序版本定义在 `arc/__init__.py`，Node 测试工程的 `package.json` 和锁文件使用相同版本。插件与 HTTP 协议均为第 1 版。

### 本版能力与结构

- 建立本机 HTTP 宿主、独立 Python 计算进程、纯 ES 模块界面和归档构建流程。窗口默认使用系统已有浏览器引擎。资源、本地字体回退和 SVG 图形无需联网。`--no-browser` 支持嵌入或调试时独立运行。
- 接入 SymPy 1.14.0 和 mpmath 1.3.0。受限数学语法树调用注册函数，覆盖符号代数、实/复数、常微分方程和 SymPy 支持的一阶偏微分方程、微积分、统计、线性代数和变换。
- 引入可编辑二维数学结构、基于数学轴的排版、方向键和指针定位、动态矩阵、撤销、重做和单行模式。两种模式共享转换层和同一个后端语法入口。
- 主菜单、CAS、图形、设置均在核心显示区完成。按键区为独立组件，支持分离、隐藏和屏内键盘。F1–F6、面板键和系统键盘共享命令分发。
- 图形通过 SymPy 编译实函数，数值采样后由 Canvas 绘制，支持四条曲线、追踪、坐标表、网格和自定义范围。另有基于解析式的零点、驻点、交点、定积分分析。
- 宿主、计算进程、界面三处分别装配插件。RAM 会话可隔离、撤销和释放。前端保留本轮历史与剪贴板。设置、Ans、M、变量、自定义函数和假设均不落盘。函数使用局部形参和定义时的外部变量值，支持代入、求导、方程和绘图。
- 交付源码启动器、包含数学库的跨平台 `.pyz` 以及 Windows x64 便携目录压缩包。构建产物位于 `dist/`，测试和打包中间文件位于 `build/`。

完整文件、接口、元素和事件对应关系见 [TRUCTURE.md](TRUCTURE.md)。插件契约和扩展示例见 [PLUGINS.md](PLUGINS.md)。

## 本地开发

运行端使用 CPython 3.10+。开发验证使用 Windows x64、CPython 3.12.10 与 Node.js 24。源码可在项目根目录直接启动。下方以 PowerShell 为例，类 Unix 环境将 `.venv\Scripts\python.exe` 换成 `.venv/bin/python`。

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py --no-browser --port 8765
```

浏览器访问 [本机开发服务](http://127.0.0.1:8765/)。编辑网页资源后刷新，修改宿主和工作进程后重启服务。使用 `--port 0` 可让系统分配空闲端口。Python 环境没有 pip 时可以执行 `python -m ensurepip` 或在项目根目录用 `uv pip install --python .venv/Scripts/python.exe -r requirements.txt`。

- `--lite` 初始启用低功耗模式，`?lite=0` 或 `?lite=1` 可在 URL 中覆盖默认行为。
- `?layout=split` 与 `?layout=screen` 指定启动布局。`?display=320x240` 与 `?display=240x320` 指定独立显示区，其他合法宽高也可用于适配。
- 桌面默认分配本机临时端口并调用 `arc.desktop.launch`。`--tab` 使用默认浏览器。页面正常发送最后一个关闭事件后等待 4 秒退出，以便刷新时新页面重新登记。浏览器被系统强制终止时，关闭事件可能没有发出，可以在启动器窗口按 Ctrl+C。
- `--no-browser` 默认监听 `127.0.0.1:8765`，不会自动退出。HTTP 页面、脚本、字体和运算服务使用同源地址。

## 测试

```powershell
# 引擎、进程与 HTTP
.\.venv\Scripts\python.exe -X utf8 -m unittest discover -s tests -v

# 编辑模型和转换层，不需要浏览器
node --test tests/*.test.js
# 也可通过 Node 的测试运行器执行
npm test

# 首次准备浏览器开发依赖
npm ci
npx playwright install chromium firefox webkit

# 默认使用 Chromium
npm run test:browser
$env:BROWSER = 'firefox'
npm run test:browser
$env:BROWSER = 'webkit'
npm run test:browser
Remove-Item Env:BROWSER
```

`tests/browser.mjs` 默认启动 `tests/serve.py` 并在用完后关闭服务。可通过 `PYTHON` 指定解释器，`BROWSER_PATH` 指定浏览器可执行文件，`ARC_URL` 指定已运行的本地地址，`ARC_BIN` 指定待测的 `.pyz` 文件或桌面可执行文件，`ONLY` 用逗号分隔需要运行的测试组。截图保存到 `build/browser/<浏览器>/`。测试用例会在当前测试会话内清空变量和历史，均使用新页面的随机会话 ID。

| 验证层 | 重点 |
| --- | --- |
| `test_engine.py` | 精确值、幂和负号、非法输入、矩阵与逐项算术、作用域、积分求导互验、ODE/PDE 解代回、双侧极限、解集定义域、绘图和图形分析 |
| `test_host.py` | 真实子进程、跨会话隔离、内存插件、任务停止、超时恢复、HTTP 输入和静态资源边界 |
| `test_contracts.py` | 使用 Node.js 时比较 2880 组逐键输入与粘贴的解析树，同时检查文件、函数、插件、版本、文档链接和现有发布包校验码 |
| `editor.test.js` | 结构编辑、分子分母互跳、模板缺参、选择替换、矩阵扩缩、模式切换、键入与粘贴的语义一致性 |
| `test_statistics.py`、`sheet.test.js` | 表格数值、回归、图表、引用跟随、原子修改、禁用插件 |
| `browser.mjs` | 真实按钮和浏览器事件、触屏、复杂嵌套、低分辨率、菜单引导、例题计算、图形交互与弹层 |
| `tools/package.py` | 启动发布包，用真实 HTTP 接口检查静态资源、Ans、积分、求导、方程、矩阵与图形 |

### 交付验证范围

在 Windows 主机上使用 Chromium、Firefox 和 WebKit 进行端到端验证。尺寸测试包括完整竖屏计算器、分离面板、320×240、240×320 和额外的 240×180 显示区，以及 DPR 2 的触屏视口。菜单样例检查会逐项转换 82 个示例输入并发给 SymPy，核验任务成功返回非空结果。数学正确性另外由指定算例、残差和精确对象比较覆盖。编辑器另有固定种子的 19000 步随机操作检查。

触屏模拟覆盖事件与布局，不足以证明 Android 各厂商 WebView 的行为。当前没有在 Android、macOS、Linux 或 Pi Zero W 真机验证。跨平台包要求 CPython、进程管道、回环网络、本机浏览器和中文字体。没有 Python 运行环境的裸机微控制器不在该部署路径内。

## 构建和测量

```powershell
# 生成自包含计算库、界面和第三方许可的 Python 归档
.\.venv\Scripts\python.exe -X utf8 tools/package.py

# 另外构建当前操作系统的桌面包
.\.venv\Scripts\python.exe -m pip install pyinstaller==6.16.0
.\.venv\Scripts\python.exe -X utf8 tools/package.py --desktop

# 可选的端到端计时，安装 psutil 后同时输出进程树 RSS
python tools/measure.py
python tools/measure.py .\build\freeze\bin\Arc\Arc.exe
```

- `.pyz` 采用标准 Zip 应用格式，包含应用代码、网页以及 SymPy 与 mpmath 的运行文件。构建时排除上游测试和基准，保留第三方许可。烟雾测试在 `dist` 下用 `python -I -S` 启动归档。
- 桌面包用 PyInstaller 的目录模式构建，需要在目标平台分别打包。Windows 的 `Arc.exe` 通过 `--worker` 重新启动自身作为引擎进程。将整个 `Arc` 目录一起分发。
- 每份包旁边有 `.sha256` 文件。可用 `Get-FileHash -Algorithm SHA256` 核验。构建目录和虚拟环境不参与源码发布。
- `tools/measure.py` 每项执行 9 次，报告中位数。该工具计入本机 HTTP、宿主和计算子进程，不含浏览器渲染。Windows 上的虚拟环境解释器可能有额外转发进程。不同进程 RSS 相加可能重复计算共享页。请在目标设备上重新测量，尤其关注首次启动和复杂符号计算。

## 开发注意事项

1. 所有用户表达式通过 `arc/syntax.py` 进入受限语法树。保持词法全覆盖、括号匹配、参数个数检查、未完整输入提示。禁止将用户字符串交给 Python 求值、SymPy 通用源码解析或未经校验的代码生成器。数值绘图只向 `lambdify` 提供内部构造且检查过的表达式和固定变量。
2. 对绑定变量先建立局部作用域，后求值正文。积分上下界使用外层作用域。DEG 下圆三角函数在求值阶段转换，导数和积分继承这一语义。显示近似值不覆盖 Ans。显式调用 `approx` 或数值求根的结果本身是近似数。
3. 运行时限制包括 4096 字符、解析递归深度 60、矩阵维度 12、方程组 8、求导 30 阶、有限求和区间差 100000、图形每条 32–1800 个区间、单任务 18 秒。另有大整数、阶乘、展开项数、结果树、快照大小与 HTTP 消息限制。支持 `RLIMIT_AS` 的环境会尝试限制计算进程的地址空间。其他平台通过输入约束、超时和独立进程控制风险。
4. 只有成功计算且能格式化的结果才提交到会话。宿主最多保留 8 个活跃计算快照，单个快照最多 512 KiB。当前设计同一时间执行一个 CAS 任务。其他请求会收到忙状态。取消与超时会结束工作进程，下次按需启动，保留已提交快照。
5. 输入区以数学树为唯一编辑来源，`path` 交替记录节点序号和参数槽序号，`pos` 位于叶序列的字符之间。更新模板时同时维护结构、键盘导航、两种输入法转换、渲染和无障碍名称。测试高窄结构、含负数的幂、混合矩阵单元以及历史复用。
6. 含无理函数、分支、隐式假设或不可解析闭式的问题受底层引擎能力限制。当前解集和绘图对常见分母、对数和实根的定义域作保留，但不构成任意表达式的完整定义域证明。曲线为有限数值采样，断点检测是启发式判断。
7. 桌面宿主只保存内存状态。Android 使用应用私有 JSON 文件，独立网页版使用同源浏览器存储。不要在日志、URL、打包文件、剪贴板默认动作或静态资源缓存中保存用户算式。详见 [PLUGINS.md](PLUGINS.md)。
8. 新增功能同步维护中文 README。版本或架构改变时在本文件追加版本记录。新增模块、函数、API、元素或按键映射时更新 `docs/TRUCTURE.md`。新增、替换插件或依赖时同步更新 `docs/PLUGINS.md`。
