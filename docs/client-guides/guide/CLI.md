# 用户教程 · 命令行 CLI

还没有工作空间的，先按[桌面版教程](README.md#activate)注册并开通。

1. 准备服务地址和凭据。命令行不能用网站账号登录：
   - 托管工作空间：在「我的服务 → 客户端参数」复制 `wss://…/ws` 地址，再点「获取连接凭据」。
   - 自建工作空间：在服务器上运行 `sudo cc-tunnel connection` 查看。
2. 桌面端已自带 `cctun`。只用命令行时，在「客户端下载」选择对应系统和处理器的 CLI，核对校验值并解压。在解压出的文件夹里运行安装脚本，再打开新的终端窗口：Windows 运行 `powershell -ExecutionPolicy Bypass -File install.ps1`，macOS 和 Linux 运行 `./install.sh`。
3. 在本机终端运行 `cctun login`，按提示输入地址和凭据。不要把凭据写进命令或脚本。
4. 进入项目目录，运行 `cctun`。
5. 首次使用要登录 Claude：先在桌面端[启动浏览器并核对出口 IP](README.md#browser)，保持窗口和桌面端打开。命令行不能启动这个浏览器。

## 在 cctun 终端登录 Claude Code

`cctun login` 只连接工作空间。工作空间已经登录过 Claude 的，跳过这一节。首次进入 Claude Code 会提示登录，已进入会话可输入 `/login`。**不要关闭这个终端或桌面端启动的浏览器。**

### 选择登录方式

在 `Select login method` 界面，用方向键选中第 1 项 **Claude account with subscription**（个人、Team 或 Enterprise 订阅），按 **Enter**。不要选按 API 用量计费的 Console。

![选择登录方式](images/login-method.png)

### 终端 → 浏览器：复制本次授权 URL

看到 `Browser didn’t open?` 和 `c to copy` 时，在终端按小写 **`c`** 复制完整 URL。若剪贴板没有更新，手动复制完整链接，包含问号后的所有参数。切到**桌面端启动的浏览器**，将 URL 粘贴到地址栏，按 **Enter**，登录自己的 Claude 账号。即使系统默认浏览器自动弹出，也请在这个窗口完成。不要复制示例图里的地址。

![终端 → 浏览器：复制本次授权 URL](images/login-url.png)

### 浏览器：复制授权码

核对账号和组织，确认授权。看到 **Authentication code** 页面时，点击 **Copy code** 复制整串一次性授权码。此时要复制的是 **code，不是地址栏的 URL**。

![浏览器：复制授权码](images/login-code.png)

### 浏览器 → 原终端：粘贴授权码

切回**发起这次登录的同一个 `cctun` 终端**，在 `Paste code here if prompted` 下方的 **`>`** 后粘贴授权码，按 **Enter**。不要另开终端，也不要粘贴到网站。若终端已自动显示登录成功，跳过手动回填。

![浏览器 → 原终端：粘贴授权码](images/login-paste.png)

> 请勿分享授权 URL、授权码或未脱敏截图。链接或授权码过期时，在原工作空间重新执行 `/login`，使用新的一组链接和授权码。

## 确认登录成功

- **只用 CLI**：等待原终端提示成功，在 Claude Code 内输入 `/status`，核对账号与组织。再发送一条不含敏感信息的测试消息，确认能收到回复。
- **从桌面端打开的终端**：回到同一工作空间的「设置 → 账号与额度」，点击右侧 **重新检查**。左侧应显示 **账号已登录 · 你的组织**。如果仍然显示等待登录，先回原终端检查是否还在等授权码。

![点击右侧重新检查，确认左侧显示账号已登录](images/verified.png)
