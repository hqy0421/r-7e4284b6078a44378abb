# ResourcePriorityPress

ResourcePriorityPress 是一个本地首屏签样实验台。Chromium 在真实排版页里加载不同先后、优先意图、时长和响应方式的样式、稿件脚本、图稿与装饰。工作台把实际 Resource Timing 对照本机交付台账，并可把一次收样保存为独立可打印的稿样。

## Windows 本机启动

需要 Node.js 22 或更新版和本机 Chromium 系浏览器。项目没有需安装或下载的 npm 依赖。从本目录在 PowerShell 执行：

```powershell
npm.cmd run build
npm.cmd start
```

在 Chromium 打开 http://127.0.0.1:4178 。`PRESS_PORT` 可以指定端口。进程只监听 `127.0.0.1`，签样文件保存在本仓 `.runtime/proofs.json`。合成稿、图稿和交付节奏均由同一进程提供。

- 在「试跑配方」选样本、刊物、纸幅和优先意图。展开「交付条件」可调整延迟、并行线路和窗口。
- 「开始试跑」打开真实纸幅预览。「开两轮对照」并排显示参照与候选的实测纸幅、首读和资源结束。
- 「Chromium 时序」列出实际资源完成记录。「交付台账」显示本机入队、首字节和结束。「版面与收样」展示随时间变化的占位和可见内容。
- 使用预览上方的补送、更订或附版操作编辑合成稿。「提前收样」保留截至当前的观测。「存签当前轮」创建交付页，支持打印、保存凭据和重开配方。

## 本机检查

构建脚本校验生产 JavaScript 并整理浏览器运行模块。原生测试覆盖配方、素材、存签和值传递以及回环 HTTP。浏览器测试启动本机 Chrome 或 Edge 的独立浏览器配置，在实际版面记录资源时序并打开签样和复跑配方。

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run test:browser
```

浏览器路径未自动找到时，可先设置 `$env:CHROMIUM_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'`。浏览器自动化使用专属临时配置，正常运行入口使用用户打开的本机浏览器。HEADLESS 固定视窗用于复跑测试，实际操作可选纸幅。

工作台中的资源时序以排版文档的时钟为准，交付台账以本机轮次的时钟为准。浏览器资源优先属性声明意图，HTTP/1.1 实际到达顺序还受 Chromium 和本地线路限制。
