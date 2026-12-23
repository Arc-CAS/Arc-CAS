# 弧光 CAS 计算 · Android ARM64 构建与验证

## 交付内容

[安装 APK](output/Arc-CAS-v0.0.7-arm64-v8a.apk) · [文件校验码](output/Arc-CAS-v0.0.7-arm64-v8a.apk.sha256) · [签名和包信息](output/verification.txt)

| 项目 | 本次构建 |
| --- | --- |
| Android 应用名称 | 弧光 CAS 计算 |
| 包名 | `online.cyandust.cas` |
| 应用版本 | `0.0.7`，versionCode 为 7 |
| APK | `output/Arc-CAS-v0.0.7-arm64-v8a.apk` |
| 包体大小 | 16,410,875 字节，约 15.65 MiB |
| 处理器 | `arm64-v8a`，仅包含 64 位 ARM 本地库 |
| 系统 | minSdk 24，targetSdk 和 compileSdk 35。需支持 ES 模块、容器查询和现代 JavaScript 的 Android System WebView |
| 页面 | 竖屏，系统 WebView，本机应用资源，支持触控、面板与系统输入法 |
| 数学运行时 | Chaquopy 17.2.0、CPython 3.12.15、SymPy 1.14.0、mpmath 1.3.0 |
| 数据 | 应用私有目录，不申请网络或外部存储权限，关闭系统应用备份 |
| 签名 | 使用已有 `../apk.keystore` 中的 `cyandust` 私钥条目。APK Signature Scheme v2、v3 已验证 |
| APK SHA-256 | `9d659f09da7c50711ab852e5fd6630259f4d2f3114fbe6676ce93f8b7a13609b` |
| 签名证书 SHA-256 | `2fb9795fbfd2568fe2c59fd25d75430d81ce964783a08b372a830093e993ebd6` |

将 APK 复制到手机后打开安装。手机不需要自行配置 Python、Termux、服务器或网络连接。该包不适用于只能运行 32 位程序的设备。旧版 Android 请先确认系统 WebView 足够新，系统版本号本身并不保证浏览器特性可用。

本次构建使用 v0.0.7 和 versionCode 7，保留原包名及签名证书。v0.0.2 至 v0.0.6 用户可以直接覆盖安装，保留原有数据，请勿先卸载。构建及测试脚本根据 `arc/__init__.py` 定位当前版本，在同一输出目录保留旧包也不会误选。

![旧版 Android 模拟器截图，依次为历史结果近似显示、数值交点及其在图形中的标记](output/Android-preview.png)

## Android 端的操作

1. **本机记录**。在 CAS 页按 F5 可查看历史，也可在空输入栏按上键浏览。默认保留最近 100 条计算、输入草稿、设置、Ans、M、变量、自定义函数和假设。浏览器端的撤销栈、剪贴板、临时菜单和未提交的运算不会写入存储。
2. **绘图记录**。进入图形页会恢复上一次的曲线和视窗。编辑区右上角的时钟图标或「设置 → 绘图记录」可以打开默认保留的最近 10 组图形。按函数组合、角度单位与数域去重，可同时绘制 4 条曲线。打开历史图形使用已保存的函数、视窗、角度和数域，并用当前变量值重新采样。图像没有固化成截图。
3. **仅屏幕**。选择「设置 → 面板布局 → 仅屏幕」。显示区紧靠状态栏下方，保持宽高比，底部允许空白。仅屏幕布局仍可使用计算器自带的屏内键盘。
4. **系统输入法**。「设置 → 允许弹出系统自带键盘」默认开启，在设置页也可按 F6「键盘」。轻点公式可调出系统输入法，滑动查看公式不会主动调出。输入法覆盖机身下方，不切换计算器布局。关闭该选项后，点输入框或其他控件均不会请求系统输入法。计算器面板和硬件键盘可继续使用。
5. **删除记录**。CAS 历史页可以删除单条或清空历史。绘图记录页可清空列表并保留当前函数。「设置 → 清空本机记录」经确认后删除计算历史、草稿、图形、统计表、变量、函数、假设、Ans 和 M，保留显示与键盘设置。卸载应用或在 Android 系统中清除应用数据会清除全部本机数据。
6. **结果显示**。点顶栏「精确／近似」或面板 S⇔D 即可切换。历史列表 F5、历史详情 F3、坐标表 F3 和图形分析可用时的 F6 使用同一偏好。切换只改变引擎结果的呈现，保留用户输入、图例、函数和 Ans。重启后沿用所选模式。精确结果与输入相同且有不同近似值时，该条固定显示近似值。
7. **求交点**。绘制 `X+2` 和 `sin(X)`，按「F6 分析 → 交点」选择另一条曲线。在弧度制标准视窗下，按 F1 可以标记约 `(−2.55419595284, −0.554195952837)`。多个交点用 F3、F4 逐个查看。数值搜索有范围和分辨率限制，必要时放大感兴趣的区间重试。

8. **大屏 APP**。点右上角或「设置 → 面板布局 → 大屏 APP」进入。显示区自适应 WebView 可用尺寸，轻点右侧键盘图标收起或展开，底栏功能可直接触控。编辑时选择 123、数学模板、ABC、常用，菜单与绘图提供导航键。顶栏再次点击恢复完整面板。布局偏好保存在私有目录，系统键盘仍受原开关控制。

9. **容量与科学常数**。在「设置 → 数据存储容量」调整计算历史（1–1000 条，每次增减 10 条）和绘图历史（1–100 组，每次增减 1 组），数字键可直接输入。缩容涉及删除时需确认。私有快照的 `limits` 保存这两项，旧版缺省按 100 / 10 读取。在「变量与存储 → 科学常数」按 1、3 插入真空光速。

10. **表格统计**。主菜单第 3 项可录入 X、Y 与可选的频数，支持数学模板和单元格引用。点「统计」查看指标，「回归」选择拟合模型，结果页的「图表」显示箱线图、散点或拟合曲线。表格与草稿保存在应用私有目录。

## 目录与边界

Android 专属文件放在 `package/android_arm/`。以下相对路径均以该目录为起点。应用直接读取本项目 `../../web/` 和 `../../arc/` 的文件用于归档。Android 使用独立的 HTML 和启动模块，打包脚本不修改共享源码。父目录中的签名文件仅用于签名和证书核验。版本库保留 Android 源码，输出目录与密钥库不纳入版本管理。

```text
android_arm/
├── AndroidManifest.xml             应用标识、窗口模式、非导出的计算服务
├── build.py                        依赖获取、资源、Java、DEX、归档、对齐、签名和校验
├── BUILD_PROCESS.md                本文件
├── native/
│   ├── CalculatorActivity.java     WebView、本地资源路由、输入法桥和私有文件
│   ├── MathKeyboard.java           Android InputConnection、编辑事件和键盘开关
│   ├── Engine.java                 绑定服务、消息分发、取消、超时和重连
│   └── MathService.java            独立 :cas 进程中的 Chaquopy 入口
├── plugins/
│   ├── python/android_cas.py       注册计算状态存储插件并调用原有 arc.runtime
│   └── web/
│       ├── index.html              Android 页面骨架及本机资源策略
│       ├── entry.js                AndroidRegistry、AndroidShell 与插件装配
│       ├── transport.js            NativeClient 传输插件
│       ├── persistence.js          本机快照、历史、草稿及生命周期
│       ├── keyboard.js             触摸手势、组合输入和编辑命令
│       ├── template-touch.js       仅 Android 使用的模板点击处理
│       ├── settings.js             Android 设置页与本机清空命令
│       └── mobile.css              仅屏幕靠顶与手机布局
├── tests/
│   ├── verify.py                   APK 完整性、库对齐、插件、公式和持久化验证
│   ├── apk_browser.mjs             签名 APK 前端与归档计算桥接测试
│   ├── outside.py                  构建目录外文件的前后对照
│   ├── device.ps1                  隔离模拟器和专用 adb 配置
│   └── on_device.py                专用模拟器安装和交互回归测试
├── output/
│   ├── Arc-CAS-v0.0.7-arm64-v8a.apk
│   ├── Arc-CAS-v0.0.7-arm64-v8a.apk.sha256
│   ├── verification.txt
│   └── Android-preview.png
└── .work/                          按需创建的临时工具、依赖缓存、中间包和测试数据
```

### 插件与进程

`entry.js` 和桌面端共同装配 `web/results.js`。在构造页面之前初始化 `display/results`，以便恢复旧历史时读取同一显示偏好。Android 的 `plugins/python/android_cas.py` 通过 `arc.runtime.build_registry` 加载共享的 `arc/real_roots.py` 与 `plot-analysis`。数值交点使用原式、当前实数定义域与横坐标范围，先查找变号区间与相切候选，再用 mpmath 二分精化并校验残差。

| 插件 | 主要接口与职责 |
| --- | --- |
| `android-storage` | `storage/android`、`storage/session`、`mount/persistence`。恢复历史时移除旧版单次近似标记并保留输入树、精确值与近似值。`persistedCAS` 通过页面的 field 保存当前编辑树 |
| `stat-table` | 共享的 `page/statistics`、`home-entry/statistics` 和 `action/table`。`extensions.statistics` 保存表格，预览使用只读队列。 |
| `android-transport` | `transport/cas` 返回 NativeClient。以请求编号关联 `ArcDevice.run/cancel` 和 `window.arcResponse`。`coordinates` 使用只读队列，避免追踪坐标更新时频繁刷新顶栏 |
| `history` | 共享 `web/history.js` 提供 `command/drawings`、`command/capacity`，`web/graph.js` 直接保存与恢复视窗。`storage/persistent` 提供本地快照及字段恢复函数。 |
| `scientific-constants`、`codata` | `assets/web/constants.js` 负责选单和常数符号。`app.imy` 中的 `arc/constants.py` 注册只读 `phys`，在本机计算 SI 值。 |
| `android-ime` | `mount/android-ime`。公式轻触时调用 `ArcDevice.ime`。系统提交、组合输入、删除、方向键与完成键通过 `window.arcInput` 送交原编辑器 |
| `android-template-touch` | `mount/android-template-touch`。只处理模板图标的触屏与手写笔抬起事件。保留网格直到 WebView 分派 `click`，复用原模板选择、预览和插入逻辑 |
| `android-settings` | `page/settings`、`command/reset`。保留原设置，加入系统键盘、绘图记录和清空本机记录 |
| `android-session` | Python `store/session`。在独立进程内调用 `runtime.build_registry` 和 `runtime.dispatch`，成功后提交计算状态 |

- 主进程只加载系统 WebView 和界面。`https://appassets.androidplatform.net/android/index.html` 是拦截到 APK assets 的本地地址。`LocalAssets` 只允许固定来源、指定目录和受限路径。页面与计算服务不使用 TCP 端口。
- 首屏完成后，`NativeClient.send("open")` 通过 `request` 发送只读 `inspect`，立即绑定不导出的 `:cas` 服务，在后台线程装入 Python、数学插件与保存的会话。首个运算等待同一预热任务，等待时仍可编辑或按 EXIT 取消，不会为预热写入历史、Ans 或 M。取消或超时只结束计算进程，下一次请求重新绑定。冷启动时限 45 秒，已绑定时限 18 秒。首次计算可能需要等待运行库初始化。
- UI 用 `AtomicFile` 把 `calculator-v1.json` 写到应用的 `getNoBackupFilesDir()`，合并短时间内的连续编辑，约 140 毫秒后保存。切到后台、页面隐藏或修改设置时主动刷新。系统在写入完成前突然终止进程可能丢失最后一次未落盘的编辑。
- 数学状态使用同目录的 `math-v1.json`。存储以显式类型和参数记录有理数、浮点数、矩阵、集合、函数等，使用限定的 SymPy 构造器恢复。文件先写临时文件、刷新、同步并原子替换。不会读取外部 Python 代码或反序列化磁盘 pickle。少见且不能可靠序列化的符号对象会显示提示，本次数学对象与已存计算历史仍可查看。
- 窗口采用 `adjustNothing`。Android 11 及以上只将系统栏和刘海安全边距传给布局，不将软键盘高度计入可用显示区。输入法开关同时约束前端触发和原生 InputConnection。页面不用隐藏的 HTML 表单来弹出键盘，避免系统自动把输入框滚到另一个位置。
- 旧版模板在 `pointerup` 时立即关闭，Android WebView 随后合成的点击可能交给同坐标的下层控件。本版在内容区捕获模板按键的触摸与笔输入 `pointerup`，停止其向网格传播，让原有的 `click` 处理器只执行一次插入。不会全局拦截其他点击，也不使用固定时间的防抖。方向键、EXE 和鼠标继续走原有逻辑。
- 公式输入连接使用 `TYPE_CLASS_TEXT | TYPE_TEXT_VARIATION_NORMAL | TYPE_TEXT_FLAG_NO_SUGGESTIONS`，去掉旧版的可见密码类型。应用请求设备当前的普通文字输入法，保留禁用自动建议与个性化学习的标志。部分输入法可能显示隐私模式图标。应用不改动手机的安全键盘开关或系统默认输入法。

## 本次打包流程

### 1. 主机与隔离目录

本次使用 Windows x64、PowerShell 7、Python 3.12.10、Oracle JDK 26.0.1 和 Windows 自带的 `curl.exe`。Android SDK Platform 35 r02 与 Build Tools 35.0.0 在本目录缓存。构建不需要 Android Studio、全局 Android SDK、Gradle 或 NDK。Node.js 和 Pillow 只供验证与截图处理使用。

从项目根目录进入 Android 目录，指定与本机实际安装路径相符的 JDK。构建脚本将工具的临时目录及 Java 用户目录指向 `.work/tmp`。Python 用 `-B` 避免生成项目外的字节码。

```powershell
Set-Location -LiteralPath .\package\android_arm
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-26.0.1'
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
$env:PYTHONDONTWRITEBYTECODE = '1'
New-Item -ItemType Directory -Path .work\tmp -Force | Out-Null
$env:TEMP = (Resolve-Path .work\tmp).Path
$env:TMP = $env:TEMP
$env:TMPDIR = $env:TEMP
$env:ANDROID_USER_HOME = $env:TEMP
```

仅在单独执行打包时，如需复核目录外文件，可先运行 `python -B tests/outside.py --begin`，完成后运行 `python -B tests/outside.py`。基线文件只在首次创建时写入。扫描排除 `.git` 和本构建目录，包含原始签名文件。v0.0.7 同时调整了共享源码与文档，归档校验使用 `tests/verify.py` 比较 APK 和当前源码。

### 2. 依赖准备

`build.py` 中的 `DOWNLOADS` 列出完整 URL 和固定的 SHA-256。Google Android SDK 的两个压缩包还与下载时仓库索引给出的 SHA-1 做过比对。Chaquopy 运行库使用 Maven Central 的 `com.chaquo.python`、`com.chaquo.python.runtime`，包括 Java 桥、JNI 桥、ARM64 目标包、标准库、bootstrap 与配套 CA 资源。许可文件随 APK 放在 `assets/licenses/`。

```powershell
python -B -X utf8 build.py --prepare
```

本次直接读取项目已有 `../../.venv/Lib/site-packages` 中的 SymPy 1.14.0 和 mpmath 1.3.0。若该项目环境缺失，可在保持上述临时目录设置的情况下将运行依赖安装到本目录内。

```powershell
python -B -m pip install --no-compile --disable-pip-version-check --no-cache-dir --target .work\pure -r ..\..\requirements.txt
```

下载缓存可以在本机重复使用。若交付目录没有 `.work`，第一次准备工具需要联网。构建后在手机上运行无需联网。

### 3. 编译与组装

```powershell
python -B -X utf8 build.py --offline --unsigned
```

1. 从 `../../arc/__init__.py` 读取版本、`ENABLE_STATISTICS` 和 `PAGE_FILES`。检查可选模块后，将启用页面名称写入 `assets/android/index.html` 的 `data-pages`。用 `aapt2 compile` 和 `aapt2 link` 编译图标、清单和资源表，设置包名、SDK 及版本信息。
2. 用 `javac --release 8` 和 Android 35 的 `android.jar` 编译 Java 源码。D8 将应用和 Chaquopy Java 桥转换为 `classes.dex`。
3. 原样收录网页和数学核心，另将 Android 专属页面、样式、脚本放在 `assets/android`。只打包运行时需要的 SymPy 和 mpmath 文件，排除测试、基准和开发缓存。
4. 按匹配版本的 `PythonTasks.kt` 和 `AndroidPlatform.java` 组织 `assets/chaquopy`。`app.imy` 保存原始 `arc` 模块和 Android Python 入口，`requirements-common.imy` 保存数学依赖。标准库和引导文件分包，预先分离启动所需的 ARM64 扩展。`build.json` 列出 Python 版本、资产摘要与提取设置。已压缩的 `.imy` 在 APK 外层保持不压缩。
5. 仅收录 `lib/arm64-v8a` 的动态库。设置 `extractNativeLibs=true`，本地库在 APK 中压缩以减小下载体积。使用 `zipalign -P 16 4` 对齐包，另检查 ELF 的实际 LOAD 段对齐值。
6. 生成 `.work/aligned.apk`，供签名步骤使用。不要分发中间包。

### 4. 签名与验证

```powershell
python -B -X utf8 build.py --offline --sign-only
python -B -X utf8 build.py --offline --verify
Get-FileHash -Algorithm SHA256 -LiteralPath .\output\Arc-CAS-v0.0.7-arm64-v8a.apk
```

命令会以无回显方式要求输入签名口令。本次使用用户指定的密钥库与口令，库密码与条目密码相同。脚本通过子进程环境向 `apksigner`、`keytool` 传递口令，命令行、源码、文档和 APK 均不保存该口令。已有密钥库不复制到应用资源中。非交互构建可让受信任的本机凭证管理器临时注入 `ARC_SIGNING_PASSWORD`。

`apksigner verify --verbose --print-certs` 验证 v2 与 v3。`keytool -exportcert` 导出的证书摘要与 APK 签名证书相同。`zipalign -c -P 16 4` 验证对齐。`aapt2 dump badging` 核对名称、包名、版本与 ABI。打包工具打印的 v1 检查项为 false，最低支持 Android API 24，已使用 v2 和 v3 完成验证。后续覆盖安装需沿用相同证书，发布新版本时应递增 versionCode。

确认工具准备好后，也可用 `python -B -X utf8 build.py --offline` 一次完成组装、签名和核验。首次完整构建可去掉 `--offline`。重新构建时文件时间等可能改变 APK 摘要，应使用该次构建的校验文件，证书指纹应保持一致。

## 验证记录

### 包内数学代码

```powershell
python -B -I -S -X utf8 tests/verify.py
```

脚本直接读取最终 APK，验证 SHA-256、ZIP 完整性、Chaquopy 资产哈希、ARM64 ELF 对齐，以及核心和 Android 插件文件的逐字节一致性。脚本从 APK 解出两个 Python 模块归档，再用主机隔离解释器导入。已通过 82 个原应用菜单样例、精确 Ans 和 M、变量和自定义函数、假设、微分方程、图形采样及重载验证。该项与下述 Android 安装验证分开执行。

### v0.0.7 变量假设与旧会话

打包时 `app.imy` 包含共享的 `arc/engine.py` 和 `arc/presentation.py`。加载 `math-v1.json` 时保留原数学对象及假设，使用已存变量、函数、Ans 和 M 时按当前作用域匹配自由符号。没有变更原生消息、数据库或权限，覆盖安装无需清空记录。

本版通过 `python -B -I -S -X utf8 tests/verify.py` 和 `node tests/apk_browser.mjs`。前者在七步算例的每一步之间重建会话，后者用签名 APK 内的页面和数学归档逐键输入。对 `a:=x^2` 添加正数假设前后及清除后，`diff(a,x)` 均为 `2*x`，假设生效时 `a-x^2` 为 `0`。已验证 v2、v3 签名、原证书指纹、版本代码 7、资源一致性、统计、图形和 82 个菜单示例。浏览器使用主机测试桥，本次没有在 Android 真机或模拟器上安装。

### v0.0.6 统计与多端共用界面

默认启用统计，主页按 CAS 计算、图形、统计、设置排列。`assets/web/statistics/` 含页面、样式、模型、结果与图表。`app.imy` 含 `arc/stat_table.py`。调整 `ENABLE_STATISTICS` 后重建 APK，关闭时入口和 `action/table` 均不注册，设置自动排到第 3 位。保存的 `extensions.statistics` 包含三列公式、当前格、频数开关和未提交输入。`ArcDevice.save` 与原有原子写入机制不变。表格统计使用只读计算会话，不改写 Ans。输入法保留 ²、³，向统计页提交的多行制表符数据使用整块粘贴。

`tests/verify.py` 按入口标记替换规则检查 Android HTML，其他打包文件与源码逐字节核对。签名包已通过常数无附加说明、公式引用、加权均值、相关系数、拟合曲线和 Ans 不变检查。还可在已安装项目 Playwright 及 Chromium 的开发机运行下列命令。

```powershell
node tests/apk_browser.mjs
```

此测试直接取当前 APK 的 HTML、脚本、样式与两份数学归档。临时工作区为 `.work/apk-browser`。在 360×752、DPR 2 的触控视口验证主页按键、数学模板、输入法消息、三步退格、表格粘贴、回归图、草稿恢复、容量每次加 10 和重置。主机桥接使用隔离 Python 解释器执行包内计算代码。本次没有在 Android 真机或模拟器安装，原生 Java、实际输入法及系统覆盖安装仍需目标设备检验。下文保留既有版本的设备记录。

### v0.0.5 归档与交互验证

在主机上加载本次签名 APK 的 HTML、JS、CSS 和两份 Python 归档，使用 Chromium 触控视口与测试消息桥检查 `100 → 110 → 90` 的计算容量变化、绘图上限减 1、保存重开、`9/2` 固定显示 `4.5`、光速常数与变量相乘及绘图恢复。归档测试另覆盖 `phys(h)` 和 82 个菜单示例。未在 Android 真机或模拟器安装本次 APK。

### v0.0.4 启动检查

在主菜单打开「帮助 → 关于弧光 CAS 计算」可见「JREion & 青尘工作室联合开发」。安装后首次按键前用 `adb shell pidof online.cyandust.cas:cas` 检查服务进程，`tests/on_device.py` 已加入该断言。当前构建在主机核对签名、版本、应用名、打包代码和数学计算。另以 Node 驱动传输插件，接通从 APK 解出的 Python 归档，验证重复打开仅发送一次 `inspect`，首个请求排队、取消后不补发和精确 Ans 恢复。此项用主机进程代替 Android 的原生消息桥，未在设备或模拟器上复测安装。

### v0.0.4 大屏 APP 构建检查

共享的 `web/app-layout.js` 和 `web/app-layout.css` 进入 `assets/web`，由 Android 入口装配。`optionsFor` 根据注册表恢复布局。使用解出的 APK 页面与实际数学归档在 Chromium 的 360×752、DPR 2 触控环境验证积分、键盘收放、输入法桥事件、布局和草稿恢复、Ans 续算和返回普通面板。桥接由本机测试程序提供，未验证实体 Android 输入法。`tests/on_device.py` 已按按钮名称更新收起和恢复流程。重复构建使用相同文件名，请用本版 SHA-256 区分。

### v0.0.3 模拟器验证记录

此前在独立的 Android 15 Google APIs 模拟器上测试，系统镜像 API 35 r9，720×1600、320 dpi，WebView 124.0.6367.219，Gboard 英文布局。模拟器主架构为 x86_64，使用系统自带的 ARM64 转译。安装后 `dumpsys package` 报告 `primaryCpuAbi=arm64-v8a`，没有在包内加入 x86 库。未在实体手机、其他品牌输入法或所有 Android 版本上逐一测试。

| 检查 | 结果 |
| --- | --- |
| 安装和覆盖升级 | 当时版本名 0.0.3，versionCode 3。使用 `adb install -r` 从 v0.0.2 覆盖安装，保留旧版 `1/3` 历史，能恢复精确显示 |
| 跨页显示 | 在历史列表、详情与工作区切换精确／近似，原式 `sqrt(2)` 保持根式，输出可切换至小数，重用原式后仍得精确根式 |
| 数值交点 | 模拟器内实际绘制并标记 `X+2` 与 `sin(X)` 的交点。`ln(x)` 与 `x−2` 能列举两个交点，横坐标约为 0.158594339563 和 3.14619322062 |
| 模板触控 | 旧 APK 在无历史时点击“不定积分”会误开“解方程”。修复包在同一位置只插入模板。逐个轻触 24 个模板，均进入预期参数或矩阵尺寸选择。验证空白页、已有历史、系统键盘打开时切换模板、嵌套平方根、滑动预览和面板 EXE，积分 `integrate(sqrt(9),x)` 得到 `3*x` |
| 输入类型 | 通过 `dumpsys input_method` 查看当前输入连接，`inputType` 从 `0x80091` 变为 `0x80001`，类型及变体位为普通文本。尚未在小米 MIUI 或 HyperOS 真机上验证 |
| 离线实算 | `sin(x)` 从 0 到 π 的定积分得到 2。另通过归档内数学代码测试代数方程、微分方程和矩阵运算 |
| 键盘覆盖 | 实际点击 Gboard 数字键、字母键、退格和完成键。打开键盘前后，机身可见按键区域像素一致 |
| 键盘开关 | 默认打开。关闭后点击 CAS、图形编辑区均不弹出。强制停止重启仍关闭，重新开启可正常调出 |
| 仅屏幕 | 重启后保持该模式，720 像素宽显示区从顶部系统栏下方开始，底部留白 |
| 持久化 | 保存 `a:=5` 和 `1/7` 后强制停止。重启后历史可见，`Ans×7+a` 计算得到 6 |
| 绘图 | 两条正弦与余弦曲线缩放、平移、强制停止并恢复。绘图区对比的 RGB 平均差均为零。绘图记录可重开 |
| 初版验证的取消与清空 | 取消复杂积分后计算服务可重启，`Ans+a` 得到 11。清空本机记录后重启未恢复历史 |

### 复现模拟器测试

此步骤只用于回归测试，不是构建 APK 的前置步骤。将 Android SDK 的 `emulator`、`platform-tools` 和 `system-images/android-35/google_apis/x86_64` 放到 `.work/sdk/` 对应路径。使用支持 arm64-v8a 转译的镜像。测试主机使用 Windows Hypervisor Platform、Android Emulator 37.2.12 与 Platform Tools 37.0.1。模拟器、虚拟设备、日志和临时文件均在 `.work` 内，测试后可清理。

在独立 PowerShell 窗口启动，等待设备完成启动。启动脚本仅为本进程设置专用的用户目录和 adb 端口。

```powershell
. .\tests\device.ps1
Start-ArcEmulator
Invoke-ArcDevice shell getprop sys.boot_completed
Invoke-ArcDevice shell getprop ro.product.cpu.abilist
```

在另一个窗口中从本目录运行测试。测试依赖 Pillow，使用专用 `Arc35` 模拟器与端口 15037。脚本会重置该模拟器中本应用的测试数据，仅在独立的测试设备上运行。测试脚本对屏幕和键盘坐标有固定要求。

```powershell
python -B -X utf8 tests/on_device.py --reset-test-emulator-data
```

验证结束后回到启动窗口关闭专用模拟器与 adb。

```powershell
Invoke-ArcDevice emu kill
& $adb -P 15037 kill-server
```

完整构建产物位于 `output`。手机只需安装签名 APK。无需把密钥库、临时目录、源码或测试工具复制到手机。
