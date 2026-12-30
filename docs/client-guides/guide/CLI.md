# 用户教程 · 命令行 CLI

还没有工作空间的，先按[桌面版教程](README.md#activate)注册并开通。

1. 准备服务地址和凭据。命令行不能用网站账号登录：
   - 托管工作空间：在「我的服务 → 客户端参数」复制 `wss://…/ws` 地址，再点「获取连接凭据」。
   - 自建工作空间：在服务器上运行 `sudo cc-tunnel connection` 查看。
2. 桌面端已自带 `cctun`。只用命令行时，在「客户端下载」选择对应系统和处理器的 CLI，核对校验值并解压。在解压出的文件夹里运行安装脚本，再打开新的终端窗口：Windows 运行 `powershell -ExecutionPolicy Bypass -File install.ps1`，macOS 和 Linux 运行 `./install.sh`。
3. 在本机终端运行 `cctun login`，然后：
   - 列出已在桌面端登录过的地址时，用方向键选择。第一次使用时选「输入其他地址…」，按 **Enter**。
   - 粘贴 `wss://…/ws` 地址，按 **Enter**。
   - 粘贴服务凭据，按 **Enter**。输入时不显示内容。不要把凭据写进命令或脚本。
   - 自建工作空间用了自签名证书时，还会要求粘贴证书指纹。

看到「已登录」和服务端版本，就连接成功了。

![输入地址和凭据，显示已登录](images/cli-login.png)

## 开始使用

1. 进入项目目录，运行 `cctun`。它会接着这个项目最近的会话，没有就新建。
2. 出现 `Trust this folder?` 时，默认选中的是 `No, exit`。确认是自己的项目后，按 **↓** 选 `Yes, I trust this folder`，再按 **Enter**。

![用方向键选 Yes，再按 Enter](images/cli-trust.png)

3. 发送「请只回复 OK」，确认能收到回复。输入 `/exit` 退出，对话会保留。

![在终端里收到回复](images/cli-session.png)

| 命令 | 用途 |
| --- | --- |
| `cctun` | 接着当前项目最近的会话 |
| `cctun -r` | 从这个项目的会话里选一个 |
| `cctun usage` | 查看订阅额度 |
| `cctun online` | 不开终端，让这台电脑保持在线 |
| `cctun --help` | 查看全部命令 |

## 登录 Claude

`cctun login` 只连接工作空间，不登录 Claude。**建议先在桌面端用[普通登录或 Setup token 登录](README.md#authorize)登录 Claude**，之后命令行直接能用，这一节可以跳过。

只能在终端登录时，也要先在桌面端[启动浏览器并核对出口 IP](README.md#browser)，保持窗口和桌面端打开。命令行不能启动这个浏览器。

1. 运行 `cctun`。第一次使用会让你选终端的文字样式，按 **Enter** 即可。已进入会话的，输入 `/login`。

![选择文字样式，按 Enter](images/login-theme.png)

2. 在 `Select login method` 界面，选第 1 项 **Claude account with subscription**，按 **Enter**。不要选按 API 用量计费的 Console。

![选择登录方式](images/login-method.png)

3. 看到 `c to copy` 时，按小写 **`c`** 复制完整的链接。没有复制成功时，手动选中整个链接，包含问号后的所有参数。

![按 c 复制链接，稍后在 > 后粘贴代码](images/login-url.png)

4. 切到**桌面端启动的浏览器**，粘贴链接，登录并授权。看到 **Authentication code** 页面时，点 **Copy code**。

![在浏览器点 Copy code](images/login-code.png)

5. 切回**同一个终端**，在 `Paste code here if prompted` 下方的 **`>`** 后粘贴代码，按 **Enter**。
6. 输入 `/status`，核对账号与组织。

> 请勿分享授权链接、代码或未脱敏的截图。过期时重新执行 `/login`，使用新的一组链接和代码。
