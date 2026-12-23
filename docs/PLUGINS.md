# 弧光 CAS 计算插件树

版本 v0.0.7 · 插件协议 `api = 1` · 对外计算协议 `api = 1`

## 装配关系

缩进表示组件归属，括号中是运行时依赖。桌面版使用回环 HTTP 和私有管道。Android 版通过 WebView 桥和绑定服务使用相同的计算动作。

```text
Arc
├── 本地宿主  app.py / arc.host.build_host
│   ├── ram                     会话快照的有界内存存储，可替换
│   └── worker (ram)            界面就绪后启动、复用、停止和重建计算进程
├── 计算进程  arc.runtime.build_registry
│   ├── syntax                  数学文本 → 受限语法树
│   ├── sympy (syntax)          变量与作用域、自由符号与假设同步、精确算术、初等函数、自定义函数
│   ├── codata (sympy)         46 个 CODATA 2022 科学常数及有限小数输出
│   ├── calculus (sympy)        微分、积分、极限、级数、求和与连乘
│   ├── algebra (calculus)      化简、因式分解、求解、常微分方程
│   ├── linear (sympy)          矩阵、向量、特征值
│   ├── statistics (linear)     数据统计、排列组合
│   ├── advanced (algebra,linear)
│   │                            一阶偏微分方程、多元求导、拉普拉斯变换
│   ├── results (sympy)         精确/近似格式化、Ans、存储器和状态查询
│   ├── plot (sympy)            曲线验证、数值编译、采样和断点
│   ├── real-roots (sympy)      视窗内实根搜索、导数辅助分段和残差检查
│   ├── plot-analysis (plot,results,real-roots)
│   │                            零点、驻点、交点、定积分和按序号求坐标
│   └── stat-table (results)    可选表格求值、单/双变量、加权统计与回归，复用图形采样
└── 前端  web/main.js / Shell
    ├── local                   本机传输、会话内历史与剪贴板、默认显示参数
    ├── result-mode             全局精确／近似显示、临时预览和输出关系符号
    ├── scroll                  自绘溢出提示、分段横移和竖向滚动条
    ├── keypad                  面板、SHIFT/ALPHA、物理键盘、剪贴板事件
    ├── home                    主菜单、设置、使用帮助和三端共用的关于页面
    ├── notation                结构树与计算语法转换、自然书写省略规则和空槽检查
    ├── editor (notation)       编辑模型、可交互排版、结果与输入面板渲染
    ├── template-grid           空心框图标、横竖排网格、触摸预览与底栏名称
    ├── catalog                 中文分组、按函数名排序、示例、引导和模板命令
    ├── editing (catalog,editor)
    │                            编辑命令、符号、变量、M 与重置操作
    ├── cas (editing,result-mode)
    │                            工作区、运算、逐行历史浏览与带入、结果详情
    ├── canvas                  视窗投影、网格、曲线和追踪标记
    ├── graph (editing,canvas,result-mode)
    │                            多曲线编辑、缩放平移、追踪、坐标表
    ├── plot-analysis (graph,result-mode)
    │                            选择分析任务、离散点浏览、标记与结果切换
    ├── compact (editing)       仅屏幕布局下的触摸键盘
    ├── scientific-constants (editing,scroll)
    │                            常数菜单、编号选择和独立原子符号
    ├── history (graph)         会话容量、绘图记录与持久化容量设置
    ├── app-layout (keypad,catalog,template-grid)
    │                            大屏 APP 布局、四组键盘、收起展开与上下文导航
    └── stat-table (editing,result-mode,template-grid,scroll)
        ├── home-entry/statistics、help-topic/statistics    入口图标、说明与帮助
        └── page/statistics      工作表、结果详情、箱线图、散点图、回归图
```

`app-layout` 在三个平台的入口中注册，使用共享编辑器、模板数据和 SVG。注册时只安装布局控制器，进入大屏时才创建键盘。`compact` 的屏内键盘仍专供仅屏幕布局。Android 和网页端沿用各自的存储插件保存布局标识 `app`，键盘页和折叠状态只在当前页面使用。

Android 端在 `package/android_arm/plugins/web/entry.js` 装配同一组数学和结果服务。下列插件补充或替代桌面端的宿主功能。

```text
Android
├── android-storage             私有 JSON、历史与草稿恢复，去除旧历史的临时近似标志
├── android-transport           NativeClient，打开后用 inspect 预热服务、串行提交首个请求、取消和只读坐标查询
├── android-template-touch      模板单次点击与滑动预览
├── android-ime                 原生输入法与结构编辑命令
├── android-settings            显示模式、键盘选项和清空本机记录
└── android-session             Python 侧持久化计算对象，复用 runtime.build_registry
```

Cloudflare 网页包在 [entry.js](../package/cloudflare/plugins/web/entry.js) 组装。前端复用 `result-mode` 到 `compact` 的通用插件，用网页端服务替换 `local`、设置页和重置命令。计算线程复用 `arc.runtime.build_registry` 中的数学插件。网页发行的完整增量如下。

```text
弧光 CAS 计算 · Cloudflare
├── BrowserRegistry / BrowserShell
│   ├── updates.js                     启动时监听构建切换，接入存储和计算状态
│   ├── browser-storage                同源存储、设置恢复、历史、草稿与退出补记
│   ├── browser-cas (browser-storage)   首屏后预热 Pyodide，复用加载中的线程、取消与快照交接
│   ├── browser-viewport (keypad)       自适应整机、触控横屏分离与输入锁定
│   ├── browser-keyboard (browser-viewport,template-grid)
│   │                                  触控输入法、组合输入、模板单次提交
│   ├── browser-settings (browser-storage)
│   │                                  面板布局、系统键盘与清空浏览器记录
│   └── browser-window (browser-viewport)
│                                      用户手势打开小窗，暂停原页并交接记录
├── Web Worker → Pyodide → arc.runtime
│   └── browser-session (results)       安全 JSON 编解码、成功后提交、恢复精确对象
└── Service Worker                    分构建缓存、版本握手和旧页面接管，不读写数学会话
```

`browser-storage` 通过 `storage/browser` 提供 `cache/session/schedule/flush/clear/paused/available`，同时实现 `storage/session`、`mount/browser-storage`。`browser-cas` 提供 `transport/cas` 和 `display/default`。`mount/viewport`、`mount/keyboard` 与 `mount/small-window` 分别安装布局、输入与小窗控制器。`page/settings`、`command/reset` 由网页设置插件提供，`command/drawings` 由共享历史插件提供。`workspace` 装饰 `page/cas`，`page/graph` 直接使用共享图形插件。Python 插件以 `store/session` 注册 JSON 计算会话，普通浏览器无需原生 Android 环境。Service Worker 与数学线程分别运行，无需 Cloudflare Worker 计算服务。

### 共享引擎与网页更新边界

`engine/default` 的 `Context.current_symbol(name)` 与 `Context.rebind(value)` 供解析器、运算和结果服务共同使用。扩展读取已存算式应走 `Context.lookup`，直接访问会话对象的扩展在参与运算前使用 `rebind`。函数调用先保护形参，再处理自由符号和条件。保存原始数学对象时沿用现有 JSON 编解码，避免在恢复时永久写入临时假设。

网页版入口在 Shell 创建前调用 `watchUpdates(service)`，随后将 Shell 交给返回的绑定函数。该适配器通过 `arc:check / arc:build` 与 Service Worker 握手，依赖 `browser-storage` 的 `flush/available/paused` 和计算端 `job`，无需新增服务端接口。相同构建复用缓存。新构建切换只处理静态资源，页面负责保存会话。桌面和 Android 无需加载该模块。

## 可选的统计表

三端默认安装 `stat-table`。统一开关为 [arc/__init__.py](../arc/__init__.py) 的 `ENABLE_STATISTICS`。设为 `False` 并重启本机服务或重建相应发行包即可同时禁用页面和计算动作。若要移除实现，可删除 `arc/stat_table.py` 和 `web/statistics/`，原 CAS 运算菜单里的 `statistics` 插件依旧可用。缺失任一声明的资源时，`page_plugins` 跳过入口。运行时脚本或样式请求失败也不会阻止主界面启动。

`app.py`、Android 和 Cloudflare 构建脚本把可用页面名称填入 `<html data-pages>`。三个装配入口都在 Shell 构造前调用 `Registry.optionalPages()`。网页只打包启用的网页插件资源和对应引擎模块。设置始终放在所有 `home-entry` 后面，编号及快捷键按实际顺序生成。主菜单每行最多四张卡，超过时自动换行。编号采用 `1–9、0、A–Z`，前六项可用 F 键直达。图标、统计计算、结果标签、样式和交互均位于可选模块中。

`storage/persistent` 存在时，统计页通过 `save()` 返回 `{rows,row,col,frequency,draft}`。平台将其保存在 `extensions.statistics`，只保存表达式及选中位置，重新进入页面时按当前变量和角度计算。没有持久化插件时仅使用当前页面对象。`notifyPages("reset")` 清空各页。撤销栈、预览、图表及结果均不写入存储。

## 插件契约

`Shell` 在首屏挂载完毕后发出 `send("open")`。桌面版的 `worker` 插件启动空闲子进程，Android 端用只读动作加载 Python，网页端启动独立计算线程。预热沿用现有传输契约，不创建历史或修改数学状态，前端可立即接收操作。失败时可由实际计算重试。

- 一个插件有唯一 `id`、整数协议号 `api`、先装配的依赖 `needs` 和同步注册回调 `setup(registry)`。每个运行环境各自拥有注册表，前后端可复用同一个逻辑 ID。
- `use(...plugins)` 按声明顺序检查协议、依赖和重复 ID。`add(group,key,value)` 注册服务，同一组内的键唯一。替换实现时，在装配入口换掉原插件，保留其他插件依赖的 ID 和服务键。
- 前端 `get(group,key)` 对没有安装的服务返回 `undefined`，`all(group)` 返回按注册顺序排列的值。Python 的 `get` 对缺失键抛出 `KeyError`，`find` 返回 `None`。
- 前端在 [main.js](../web/main.js) 装配，后端宿主在 [host.py](../arc/host.py) 装配，工作进程在 [runtime.py](../arc/runtime.py) 装配。`arc/plugins.py`、`web/core.js` 负责调度和接口校验。宿主、消息边界和注册表本身是最小运行基础。
- 使用静态声明的本地插件。增加 Python 计算插件时同步更新工作进程装配入口，确保进程重建后能重新加载。生产构建没有远程脚本下载、用户代码求值或自动扫描任意脚本目录。

### 已注册的服务

| 环境 | 注册组与键 | 接口 |
| --- | --- | --- |
| 宿主 | `store/session` | `read(sid) → bytes 或 None`、`write(sid, snapshot)`、`drop(sid)`、可选 `empty()` |
| 宿主 | `executor/default` | 可选 `warmup()`、`run(sid,job,data)`、`cancel(sid,job)`、`drop(sid)`、`close()` |
| 计算 | `converter/expression` | `parse(source) → Node` |
| 计算 | `engine/default` | `Context(registry, session, options)` 构造器 |
| 计算 | `function/<函数名>` | `(允许的参数个数, 可调用对象, 是否接收原始节点)` |
| 计算 | `formatter/display` | `SymPy 对象 → {text,math}` |
| 计算 | `formatter/pair` | `(context,value,numeric=False) → {exact,approx}`。仅数值求得的坐标没有精确形式时，`exact` 为空 |
| 计算 | `solver/real-window` | `(context,x,residual,domain,interval) → 有序实根候选`。只接收已校验的 SymPy 表达式 |
| 计算 | `action/calculate, memory, inspect, plot, investigate, coordinates` | `(context,data) → 可序列化字典` |
| 计算 | `action/table` | `(context,{rows,frequency?,task?,column?,reverse?})` 返回单元格结果、排序索引或统计量及可选图表。无赋值和 Ans 写入。 |
| 前端 | `transport/cas` | 工厂返回带 `send/run/cancel/drop` 的客户端，以及 `state/job` |
| 前端 | `storage/session` | 工厂创建 `{history, drawings, limits, clipboard}` |
| 前端 | `storage/persistent` | Android 与网页提供 `{cache,restore}`，用于恢复图形并启用容量子页。 |
| 前端 | `history/session`、`history/record` | `historySession(cache,valid)` 初始化并校验记录，`recordDrawing(session,entry)` 去重并裁剪。`command/drawings` 供三端使用，`command/capacity` 仅在存在持久化接口时注册。 |
| 前端 | `variable-item/codata`、`atom/phys` | 为「变量与存储」插入菜单项，按大小写敏感的键生成青绿色原子节点，复制与恢复时保留 `phys(id)`。 |
| 计算 | `function/phys`、`literal/phys` | 接受单个未求值的名字节点，使用白名单查表。可精确写成有限小数的单独常数使用十进制文本。 |
| 前端 | `display/default` | `{ratio:'4/3'}`，Shell 传给 CSS 变量，固定屏幕参数可覆盖 |
| 前端 | `display/results` | `createMode(shell)` 在创建页面前返回控制器。`select(pair,axis)` 只选取引擎输出，`summary` 选摘要，`set/toggle/preview` 管理全局模式和单次预览 |
| 前端 | `mount/panel` | `(shell) → void`，装配一次，统一发送 `press(command, modifiers)` |
| 前端 | `layout/app` | `{id:'app',label:'大屏 APP'}`。`panelLayouts(registry)` 在一体、分离、仅屏幕后列出已注册布局，网页版在列表首位保留自动选项。 |
| 前端 | `mount/app-layout` | `mount(shell)` 安装 `shell.panel.active/toggle/sync`。切换到大屏时挂载 `#app-keyboard`，其他布局保持原面板和显示比例。 |
| 前端 | `mount/scroll` | `(shell) → void`，装配自绘滚动层。`shell.scrolling.sync()` 在页面或历史节点变化后重新绑定，`schedule()` 合并滚动和布局刷新 |
| 前端 | `renderer/templates` | `(shell, items)` 打开图标网格，每项含 `key/label/run`，操作回调由 `catalog` 提供 |
| 前端 | `page/home, cas, graph, settings` | `(shell) → Page`，页内工具使用同一 `render/press` 契约 |
| 前端 | `page/statistics`、`home-entry/<id>`、`help-topic/<id>` | 页面工厂、`[route,label,hint,artwork]`、`[标题,帮助内容]`。页面可声明 `paste/save/dataLabel`。 |
| 前端 | `converter/calculator` | `write(tree,draft)`、`read(text)`、`missing(tree,path,requiredOnly)`、`resolve(tree)`，省略规则只在提交时应用 |
| 前端 | `editor/default` | `(mode) → Editor`，从注册表注入转换器 |
| 前端 | `renderer/input, panel, expression, result, plot` | 生成编辑区、带执行按钮的输入行、历史算式、结果或绘制画布 |
| 前端 | `catalog/<中文分类>` | `[名称,标记,说明,运算行数组]` |
| 前端 | `command/<命令>` | 第一个参数是 Shell，其他参数由调用者传入。内置 `catalog guide templates matrix input copy paste vars symbols edit reset compact investigate drawings capacity`，详见 [TRUCTURE.md](TRUCTURE.md) |

### 新增一个 CAS 功能

以下最小示例展示如何接入 SymPy 的素因数计数函数。插件代码由开发者加入项目。示例未启用。

```python
import sympy as s
from arc.engine import register, check_integer
from arc.plugins import Plugin

def install(registry):
    def count_factors(n):
        return s.primeomega(check_integer(n, 1, 1000))
    register(registry, "primeomega", 1, count_factors)

plugin = Plugin("prime-tools", install, ("sympy",))
```

将插件传给 `build_registry`，生产工作进程也要在装配列表包含它。普通函数接收已求值的 SymPy 参数。需要自定义绑定变量时，传入 `raw=True`，通过 `context.symbol`、`context.scope` 和 `context.value` 求值。可参考 `arc/operations.py` 的 `diff`。

前端在目录插件之后、构造 Shell 之前注册相应入口。菜单行的五项分别是函数名、中文任务名、提示、以空格分隔的参数标签和以竖线分隔的输入示例。示例经过正常计算流程。

```js
const primeTools = {
  id: 'prime-tools', api: 1, needs: ['catalog'],
  setup(r) {
    r.add('catalog', '素数工具', [
      '素数工具', 'p', '正整数分解',
      [['primeomega', '素因数个数', '按重数计算', '正整数', '72']]
    ]);
  }
};
```

### 新增页面或输入设备

页面工厂持有本页会话状态。`render()` 返回 `{title,body,keys,caption?,field?,area?,ready?}`，`keys` 是按 F1–F6 排列的 `soft(label,run,accent)` 数组。模板网格通过 `caption` 传递底栏右侧的名称节点。`press` 返回真值表示已经处理，未处理的编辑命令会继续交给 `editing`。可选的 `enter/leave/resize/reset/modeChanged/settingsChanged/edited/edge` 负责页面生命周期。要添加可选页面，在新目录中提供默认导出的插件，注册页面工厂、`home-entry` 和可选帮助条目，声明本地资源清单和开关。扩展设备可提供新的 `mount` 适配器并调用 `shell.press`。

### 保留存储扩展点

桌面版的 `ram` 和 `storage/session` 只保存内存数据。后端快照来自受信任的内部工作进程，只通过匿名管道和 RAM 传递。Android 端独立保存应用私有的 JSON，使用限定的数学对象构造器，避免对外部数据反序列化内部快照。恢复的历史保留原输入和两种输出，切换显示不重放历史算式。存储插件需要明确保留周期、用户选择和清除语义。
