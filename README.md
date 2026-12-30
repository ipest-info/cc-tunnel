<div align="center">

<img src="apps/desktop/public/assets/icon-192.png" width="88" alt="CC Tunnel 图标">

# CC Tunnel

**在自己的服务器上运行 Claude Code。换一台电脑、打开浏览器或手机，都能接着同一个会话做。**

[![最新版本](https://img.shields.io/github/v/release/ipest-info/cc-tunnel?label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=2ea44f)](https://github.com/ipest-info/cc-tunnel/releases/latest)
[![下载量](https://img.shields.io/github/downloads/ipest-info/cc-tunnel/total?label=%E4%B8%8B%E8%BD%BD)](https://github.com/ipest-info/cc-tunnel/releases)
[![客户端](https://img.shields.io/badge/%E5%AE%A2%E6%88%B7%E7%AB%AF-Windows%20%7C%20macOS%20%7C%20Linux-0078d4)](#2-安装客户端)
[![服务端](https://img.shields.io/badge/%E6%9C%8D%E5%8A%A1%E7%AB%AF-Linux%20%2B%20Docker-f0883e)](#1-部署服务端)
[![许可](https://img.shields.io/github/license/ipest-info/cc-tunnel?label=%E8%AE%B8%E5%8F%AF)](LICENSE)

**简体中文** · [English](README.en.md)

[📥 下载](https://github.com/ipest-info/cc-tunnel/releases/latest) ·
[快速开始](#快速开始) · [连接托管工作空间](#user) ·
[🖼️ 界面预览](#界面预览) ·
[🔒 安全须知](#安全须知) ·
[📖 文档](#文档) ·
[🩺 常见问题](docs/troubleshooting.md)

</div>

## 💡 这是什么

Claude Code 运行在 Linux 服务器上。你的电脑主动建立加密通道，无需公网 IP 或入站端口。项目和工具链可以留在电脑上，Claude 通过通道读写文件、执行命令。服务器保存该工作空间的会话、记忆和模型凭据。每个工作空间只供一人使用。

| 你的角色 | 从哪里开始 |
| --- | --- |
| 自己部署服务端 | [在多台设备上使用同一个实例](#个人版) → [安装个人版](#快速开始) |
| 在 CCTUN 网站开通了工作空间 | [用账号连接、完成登录](#user) |

> [!WARNING]
> **本项目主要由 AI 编写**，个人维护，没有经过专业安全审计。它让一台服务器能在你的电脑上执行命令，使用前请读完[安全须知](#安全须知)和[账号须知](docs/account.md)，自行评估风险。
>
> 本项目与 Anthropic 没有隶属或合作关系；“Claude”“Claude Code”是 Anthropic 的商标。

<a id="user"></a>

## 用账号连接托管工作空间

工作空间是在 CCTUN 网站开通的，不用自己填写服务地址和凭据：

1. 在网站「我的服务」确认工作空间显示「服务健康」，在「客户端下载」安装同一版本的客户端。
2. 在桌面端或 iOS App 填写网站地址，用网站的邮箱和密码登录，再点击工作空间。列表会显示每个工作空间的代理、Claude 账号、已连接的客户端和异常状态。网页版在网站上点「打开网页版」。`cctun` 仍使用服务地址和凭据。
3. 进入「设置 → 账号与额度」，点「启动浏览器」核对出口 IP，再用自己的 Claude 账号完成登录。

装在自己服务器上的工作空间同样可以这样连接：安装时或第一次连接时，把服务凭据保存到网站即可。

每一步的截图见[桌面版教程](docs/client-guides/guide/README.md)、[网页版教程](docs/client-guides/guide/WEB.md)、[CLI 教程](docs/client-guides/guide/CLI.md)和 [iPhone / iPad](docs/ios.md)。网站的管理后台和用户中心不在本仓库里。

<a id="个人版"></a>

## 个人版 · 一个人在多台设备上工作

- 🧠 **集中在一处**：换一台电脑、打开浏览器或手机，都能接着同一个会话做。
- 🔌 **不需要公网**：电脑主动连出，不开入站端口，不用 VPN 或内网穿透。
- 🤝 **多端共用**：图形客户端、浏览器和手机、终端里的 `cctun`、Codex 等其他 agent，用的是同一批会话。

### 和常见做法有什么不同

个人用的 agent 通常装在代码所在的电脑上，远程和网页端是这台电脑的延伸；要么在云端沙箱里另外克隆一份代码来跑。CC Tunnel 反过来：**agent 常驻在服务器上，你的电脑是它的手。**

| 常见做法 | 麻烦在哪 | 用 CC Tunnel |
| --- | --- | --- |
| 每台电脑各装一份 Claude Code、各登录一次 | 会话和记忆留在各自的电脑上，换一台就接不上；登录凭据散在每台电脑上 | 会话、记忆和账号都在服务端，哪一端都能接着做；电脑上不存 Claude 的凭据 |
| 把项目搬到服务器或云端沙箱里开发 | 工具链要重装；用不到本机的编辑器、模拟器、桌面软件和内网资源 | 项目和工具链留在原地，命令在原地执行；服务器只跑 Claude Code，低配即可 |
| 经 VPN、内网穿透或远程桌面操作内网机器 | 要有公网入口或先组网，端口和密钥都要管；远程桌面延迟高 | 电脑主动连出；一个会话就能按名字操作你所有在线的电脑 |
| 直接用命令行界面 | 多个项目和会话不好管理，过程挤在一屏滚动的文字里 | 按项目分组的会话列表，过程折叠成摘要；想用原版 CLI 时在 `cctun` 里照常用 |

### 适合怎么用

- 🔁 **在几台电脑之间接力**：公司台式机上开的会话，回家在笔记本上、路上在手机上接着做。
- 🗄️ **一站式管理一批内网设备**：NAS、家庭实验室、测试机、树莓派各自运行 `cctun online` 保持在线。一句“看看这几台的磁盘和服务”，Claude 逐台 `ssh device-<名字>` 去查；要改动时先问你，审批卡片写着在哪台机器上执行什么。
- 📱 **离开电脑也能跟进**：长任务在电脑上跑，人在外面用手机看进度、批准、追加指示；被操作的电脑不暴露任何端口。
- 🤖 **和其他 agent 协作**：其他 agent 或脚本用 `cctun -p` 把任务交给 Claude，审批交回调用方；编辑器用 `cctun acp` 接入。反过来，Claude 也能调用你电脑上的 Codex 等命令行 agent。

只有一台电脑、在本机跑 Claude Code 已经很顺手时，直接用本地版更简单，延迟也更低。

<a id="界面预览"></a>

## 🖼️ 个人版界面预览

<table>
  <tr>
    <td width="50%"><img src="docs/images/preview-files.png" alt="文件面板：在同一个面板里切换本机、服务端和其他在线电脑，浏览并预览 build-server 上的脚本"></td>
    <td width="50%"><img src="docs/images/preview-mobile.png" alt="手机浏览器：左边是会话列表与其他设备，右边是一个等待审批的会话"></td>
  </tr>
  <tr>
    <td align="center"><b>📂 文件面板</b><br><sub>本机、服务端和每台在线电脑的文件，一处浏览、多标签查看、互相复制</sub></td>
    <td align="center"><b>📱 浏览器与手机</b><br><sub>可选开启，看进度、批准、追加指示</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/preview-schedule.png" alt="定时任务：每日巡检、周报草稿等任务列表，以及编辑任务的表单"></td>
    <td width="50%"><img src="docs/images/cctun-session.png" alt="终端客户端 cctun：在自己的终端里运行原版 Claude Code，在本机项目里新建并运行一个脚本"></td>
  </tr>
  <tr>
    <td align="center"><b>⏰ 定时任务</b><br><sub>到点向会话发送预设的提示词，也可以让 Claude 帮你设置</sub></td>
    <td align="center"><b>⌨️ 终端客户端 cctun</b><br><sub>原版 Claude Code 的终端界面，与图形客户端共用会话</sub></td>
  </tr>
</table>

## ✨ 个人版功能

| | |
| --- | --- |
| 🖥️ **多台电脑** | 每台电脑的项目和会话集中列出，离线的也在；在另一台在线电脑上新建会话、把会话移过去；一个会话按名字连到你其他在线的电脑；`cctun online` 让没有图形界面的机器保持在线；把电脑上的服务（如开发服务器）转发给服务器上的 Claude 使用；电脑上配置的 MCP 直接给那台电脑上的会话用 |
| 🔁 **后台服务** | Claude 把开发服务器、watch 等长驻进程交给电脑上的客户端持有，断线重连和服务端重启都不中断；侧边面板看日志、停止、重启 |
| 🗂️ **项目与会话** | 项目由服务端登记、各端共用，可改名、移除；新建、搜索、分叉、导出 Markdown；从任意一条自己的消息“编辑重发” |
| 💬 **对话过程** | 流式回复、思考摘要、工具调用的入参与结果；运行中追加消息、随时停止；计划显示为文档，可修改后再执行 |
| 🎛️ **原生控制** | 模型、推理强度、审批模式、上下文占用与主动压缩、Claude Code 常用设置；一键在 `cctun` 里打开当前会话 |
| 📱 **CCTUN 手机端** | iPhone / iPad（iOS 16+），用网站账号或服务凭据登录，见[安装与登录](docs/ios.md)；发布页提供需自行签名的 IPA |
| ⌨️ **终端客户端** | `cctun` 在自己的终端里打开原版 Claude Code，与图形客户端共用会话、上下文和调用统计，终端里开着的会话在任一端都能发消息或接过来；更省 5 小时额度（见[账号须知](docs/account.md)） |
| 🤖 **与其他 agent 协作** | 其他 agent 和脚本经 `cctun -p` 派发、跟进任务并处理审批，编辑器经 `cctun acp` 接入；Claude 也能调用电脑上的命令行 agent |
| 📂 **文件面板** | 浏览本机、服务端和其他在线电脑的文件：多标签查看（行号、语法高亮、查找）、上传下载、在不同位置之间复制粘贴；回复里的文件路径点一下就在这里打开 |
| 📱 **浏览器与手机** | 可选开启：操作在线电脑上的会话，在它们已有的项目里新建会话，或新建在服务端执行的普通会话；手机上可安装为应用；不增加端口或容器 |
| 📊 **账号与用量** | 在客户端里登录、退出服务端的 Claude 账号，标题栏显示当前账号和套餐；查看额度、重置时间和调用统计；额度用尽的任务到重置时间自动继续；提示缓存过期前可自动压缩 |
| ⏰ **定时任务** | 到点由客户端向指定会话或新会话发送预设提示词，也可以直接让 Claude 帮你设置 |
| ⬆️ **升级与备份** | 在客户端里一键升级服务端和 Windows 客户端，不必登录服务器；服务端一条命令备份与还原 |
| 🧩 **省心** | 托盘后台、记住凭据与自动登录、未发送的内容按会话保存 |
| 🌐 **界面语言** | 简体中文与英文，默认跟随系统，可在设置里切换；帮助全文和 `cctun` 同样两种语言 |

## ⚙️ 个人版工作方式

- 服务器和每台电脑之间只有一条 **WSS 加密隧道**，用同一个地址和端口。里面有两类连接：客户端与服务端之间的对话，以及 Claude Code 经 SSH 操作这台电脑的执行通道。
- 电脑**主动连出**，不需要公网 IP 或入站端口。SSH 密钥在客户端每次启动时临时生成，退出即作废，电脑上不装常驻服务。
- 每个会话在它的项目所在的电脑上执行，同时能按名字连到你其他在线的电脑。
- 本项目只是官方 Claude Code 之上的一层胶水：图形客户端经官方 Agent SDK 运行它，`cctun` 直接运行交互式的原版 CLI。不改 CLI 本体，不替换它的工具、审批和上下文管理。

![工作方式：Windows 电脑与 Linux 服务器之间是一条 WSS 加密隧道，里面有两类连接。一类连接桌面客户端与代理服务，传用户消息、Claude 输出和审批请求；另一类是 SSH，连接本机的 OpenSSH 与服务器上的通道转发，传命令、文件和执行结果。Claude Code 的工具调用经通道转发和 SSH 到本机的项目里执行](docs/images/workflow.png)

<p align="center"><sub>连接示意图，以一台 Windows 电脑为例；更多见<a href="docs/architecture.md">架构</a>。</sub></p>

本仓库公开客户端、服务端、网页版和构建、部署脚本的全部源码。托管工作空间用的网站（管理后台和用户中心）是另一个产品，不在本仓库里，自己部署时用不到它。**这不意味着 Claude Code 也被本项目开源**：官方 CLI 与 Agent SDK 由官方渠道安装，仍按 Anthropic 的条款使用；随包的第三方组件各自遵循其许可，见 [NOTICE](NOTICE)。

<a id="快速开始"></a>

## 🚀 个人版快速开始

下列命令从 `main` 安装单用户服务端。硬件建议适用于个人使用。

**需要准备：**

- 🐧 **服务器**：一台有公网 IP 或域名的 Linux 服务器，已装 Docker，推荐 Ubuntu；x86_64，arm64 为实验性支持。编译和测试都在你的电脑上跑，**2 核 1 GB 的入门机型就够**。
- 💻 **电脑**：Windows 10 / 11 x64、macOS 13 及以上（Apple 芯片或 Intel）或 Linux x64。macOS、Linux 的图形客户端和 `cctun` 为实验性支持；没有图形界面的 Linux 用 `cctun`。

### 1. 部署服务端

在服务器上执行：

```sh
sudo bash -c "$(curl -fsSL https://raw.githubusercontent.com/ipest-info/cc-tunnel/main/deploy/install-source.sh)"
```

一路回车即可。装完会打印客户端要填的**服务地址、证书指纹、服务凭据**，以及要在防火墙放行的端口（默认 TCP 8787，只有这一个）。服务端用本仓库的源码在服务器上构建，不跟随发布页升级，客户端里也不会提示升级服务端；要升级时在服务器上运行 `sudo cc-tunnel upgrade`。

<details>
<summary>脚本做了什么 · 日常管理命令</summary>

1. 检查 git、Docker、Docker Compose 等依赖。缺少时只告诉你安装命令，不替你安装系统软件。
2. 把本仓库的 `main` 分支克隆到 `/opt/cc-tunnel`；已经克隆过时获取分支的最新提交。那里原先是 `install.sh` 从发布页装的部署时，接管它：配置和数据保留，原来的程序目录改名留作备份。
3. 询问公网地址、证书方式、端口和数据目录（都有默认值），用这份源码在服务器上构建镜像并启动，首次构建要几分钟。
4. 打印客户端要填的三项信息和要放行的端口。脚本不修改防火墙、nginx 或 SSH 配置。

换分支或标签用 `CC_TUNNEL_REF`，换仓库用 `CC_TUNNEL_REPO=所有者/仓库`，换目录用 `CC_TUNNEL_DIR`，写在 `sudo env` 之后。服务器上已有本仓库的检出时，也可以在检出里运行 `sudo bash deploy/install-source.sh`，直接安装那份源码。

日常管理用 `cc-tunnel` 命令，在任何目录下都能运行：

```sh
sudo cc-tunnel status    # 运行状态
sudo cc-tunnel logs      # 查看日志（Ctrl+C 退出）
sudo cc-tunnel upgrade   # 获取分支的最新提交，重新构建并替换容器；数据、账号和配置保留
sudo cc-tunnel help      # 全部命令：更换凭据、备份恢复、证书等
```

</details>

手动安装、三种证书方式、备份恢复见[部署操作手册](deploy/README.md)；已有 nginx 和域名时见[用 nginx 反代](deploy/nginx.md)。

### 2. 安装客户端

按需选择客户端，客户端与服务端应使用**同一版本**。

| | 适合 | 获取 |
| --- | --- | --- |
| 🖥️ **图形客户端** | 按项目管理各台电脑上的会话，过程折叠成摘要 | [最新发布页](https://github.com/ipest-info/cc-tunnel/releases/latest)开头的表格：Windows `.exe`；macOS Apple 芯片或 Intel 的 `.dmg`、Linux `.deb`（实验性，见 [macOS](docs/macos.md) · [Linux](docs/linux.md)） |
| ⌨️ **终端客户端** | 即 `cctun`：在自己的终端里用原版 Claude Code；也适合没有图形界面的机器 | 图形客户端已自带；只用终端时，单独安装用下面的命令 |

Windows 安装包自带 PowerShell 7、OpenSSH 和 `cctun`，不用另装任何东西；启动后填入上一步的三项信息并连接。

<a id="杀毒软件与-smartscreen"></a>

> [!NOTE]
> Windows 安装包没有代码签名。首次运行出现“Windows 已保护你的电脑”时，点“更多信息 → 仍要运行”；内置组件被隔离、Claude 的命令触发安全软件弹窗、端口转发被拦截时，按[杀毒软件与 SmartScreen](docs/troubleshooting.md#杀毒软件与-smartscreen)核对后只为具体文件放行。macOS 客户端使用临时签名，未经过 Apple 公证。macOS 客户端可在应用内下载、安装更新并重新打开。Linux 用户升级时需下载并安装新版。

单独安装 `cctun`（只为当前用户安装，不需要管理员权限，装好后运行 `cctun login`）：

```powershell
# Windows（PowerShell）
irm https://github.com/ipest-info/cc-tunnel/releases/latest/download/install-cctun.ps1 | iex
```

```sh
# macOS、Linux（实验性）
curl -fsSL https://github.com/ipest-info/cc-tunnel/releases/latest/download/install-cctun.sh | sh
```

脚本安装最新正式版并按 `SHA256SUMS` 校验；服务端不是最新版时，指定与它相同的版本，见[终端客户端](docs/cli.md#安装)。

### 3. 登录 Claude

在客户端“设置 → 账号与额度”登录你的 Claude 账号，添加一个项目文件夹，开始对话。

- **普通登录**：打开官方授权页，把页面给出的代码粘贴回来，与官方 `claude auth login` 相同。
- **Setup token 登录**：由服务端运行官方命令生成，授权后自动保存；已有令牌也可以直接粘贴。令牌只存在服务端，图形客户端与 `cctun` 共用。这种方式通常看不到账号资料和完整额度，见[登录方式差异](docs/native-runtime.md#登录方式)。
- **API key**：粘贴 Claude Console 的 API key，按用量计费，订阅额度不适用。它只存在服务端，可以和上面的订阅登录同时保存，在“当前使用”里切换，不用退出任何一方；切换对之后开始的对话和终端生效。`cctun account` 也能查看、添加、切换和删除。

### 4. 接入更多电脑

- **其他电脑**：装图形客户端或 `cctun`，登录同一个服务端。它们的项目和会话随即出现在每一端的“其他设备”下，会话也能按名字连到它们。没有图形界面的机器运行 `cctun online` 保持在线，开机常驻见[保持在线](docs/cli.md#保持在线)。
- **浏览器与手机**：在桌面客户端“设置 → 浏览器访问”中开启，用服务凭据登录显示的地址，建议开启两步验证。浏览器本身不是执行端：它操作在线电脑上的会话，在它们已有的项目里新建会话，或新建在服务端执行的普通会话。见[浏览器访问](docs/server-web.md)；不用时保持默认关闭。

<a id="安全须知"></a>

## 🔒 安全须知

> [!IMPORTANT]
> **只连接你信任的服务器。团队成员还需信任宿主机管理员。** 连接期间，服务器能以你的用户身份在每台已连接的电脑上执行任意命令。服务器被攻陷，等于这些电脑都被攻陷；接入的电脑越多，影响面越大。

1. 🔑 **服务凭据等同于完全控制权。** 拿到它的人能用你的 Claude 账号，并在你每台已连接的电脑上执行任意命令。用脚本生成的随机凭据，不要改成短口令，不要截图或贴到聊天、issue 里。个人版泄漏后在服务器上运行 `sudo cc-tunnel token` 更换。托管工作空间请联系管理员更换。
2. 🧱 **不是沙箱。** Claude 能访问你的用户在那台电脑上能访问的一切，不只是项目目录，也能连到你其他在线的电脑。审批沿用 Claude Code 自己的机制：服务端告诉自动审批项目在哪，项目内照本地项目的规矩放行，改项目以外的东西要你说过才放行；其他电脑按它对待任何 SSH 主机的规矩判断。这是逐条判断，可能误判，不是隔离。删掉整个盘、主目录这类命令（用 `rm` 删项目目录也算），在服务器上运行时任何审批模式下都先问你；发到你电脑上的，服务端在任何审批模式下都直接拒绝，不能批准，确实要删请你自己在那台电脑上动手。服务器内核支持 Landlock 时，Claude 和插件读不到服务凭据、改不了服务程序，冒充不了你的客户端。
3. 📤 **数据会离开本机。** Claude 读取的文件片段和命令输出经你的服务器发往模型服务；服务器上存着会话记录和 Claude 登录凭据，备份文件同样包含这些秘密。
4. 🔏 **指纹要从可信渠道取得。** 使用自签证书时，证书指纹应来自你自己登录服务器看到的安装汇总，而不是别人转发的消息。

**个人版端口**　服务器只需放行一个 TCP 端口（默认 8787；用 nginx 时是 443），通往你电脑的 SSH 端口和你开启的端口转发都只在容器内部监听，外部无法访问；电脑一侧不需要放行任何入站端口。可以再用云厂商的安全组只允许自己的出口 IP 访问。细节见[部署与安全边界](docs/deployment.md#端口与协议)。

> 请 AI 助手帮你部署时，也让它先读这一节，并提醒你：只放行一个端口、保管好服务凭据、确认服务器可信。

完整的威胁模型、已有防护和漏洞报告方式见 [SECURITY.md](SECURITY.md)。

<a id="账号须知"></a>

## 👤 账号须知

本项目运行的是你服务器上的官方 Claude Code：官方流程登录，不修改 Claude Code，不经手也不改写它与模型服务之间的请求，不伪造地区、设备或客户端身份。这是对结构的说明，**不是对账号安全的保证**：

- 📍 **核对网络出口**　模型请求从工作空间发出。使用代理时，实际出口可能与主机所在地不同。确认使用地点和网络出口符合 [Anthropic 支持的国家和地区](https://www.anthropic.com/supported-countries)要求。
- 📜 **核对使用条款**　订阅登录和 Agent SDK 的使用范围见 Anthropic 的[法律与合规说明](https://code.claude.com/docs/en/legal-and-compliance)。个人版可在「账号与额度」切换到按量计费的 API key。团队请先确认组织授权，再按用户配置访问方式。
- ⏱️ **5 小时额度**：据社区实测（[上游 #136](https://github.com/sun168567/cc-desk-tunnel/issues/136)），经 Agent SDK 运行时计入 5 小时额度的比例约为交互式 CLI 的两倍，每周额度不受影响；额度紧张时在 `cctun` 里做长任务。
- 👤 **每个实例限一人使用**　团队可以共享主机。每人使用自己的工作空间和授权，禁止共享或转售个人账号。

完整说明见[账号须知](docs/account.md)。

<a id="文档"></a>

## 📖 文档

| 文档 | 内容 |
| --- | --- |
| 🙋 [用户教程](docs/client-guides/guide/README.md) | 在 CCTUN 网站注册、选购，登录客户端并连接工作空间 |
| 📱 [iPhone / iPad](docs/ios.md) | 安装、登录、打包与签名 |
| 🚀 [完整操作教程](docs/tutorial.md) | 从部署到日常使用：连接客户端、登录账号、多台电脑接力、浏览器与手机、运维、排查与安全须知 |
| 🩺 [常见问题与排查](docs/troubleshooting.md) | 连接失败、用着用着断开、杀毒软件与 SmartScreen |
| 📦 [部署操作手册](deploy/README.md) | 安装、升级、三种 TLS 入口、备份恢复、日常运维 |
| 🛡️ [部署与安全边界](docs/deployment.md) · [安全说明](SECURITY.md) | 端口、证书、凭据、信任边界；威胁模型、已知不足、漏洞报告 |
| 👤 [账号须知](docs/account.md) | 在 Anthropic 看来这是什么、使用地点、条款、额度、使用边界 |
| ⌨️ [终端客户端 cctun](docs/cli.md) | 安装、登录、命令、保持在线、供其他 agent 使用 |
| 🌐 [浏览器访问](docs/server-web.md) | 可选的 Web 工作台、登录、域名与路径、证书和反向代理 |
| 🍎 [macOS 客户端](docs/macos.md) · 🐧 [Linux 客户端](docs/linux.md) | 实验性：安装、与 Windows 的不同、验证情况 |
| 🏗️ [架构](docs/architecture.md) · [原生运行与会话存储](docs/native-runtime.md) | 组成与连接过程；如何驱动官方 CLI、上下文、审批、保留期 |
| 🧭 [路线与现状](docs/roadmap.md) · [变更记录](CHANGELOG.md) | 已完成、待验证、计划；各版本的变化 |

模块说明：[图形客户端](apps/desktop/README.md) · [服务端](apps/server/README.md) · [消息契约](packages/protocol/README.md)。详细手册以中文为主。

本仓库 fork 自 [sun168567/cc-desk-tunnel](https://github.com/sun168567/cc-desk-tunnel)，并合并原项目的更新；文档里标着“上游”的链接指向原项目的议题和合并请求。

<a id="从源码构建"></a>

## 🛠️ 从源码构建

需要 Git、Node.js 24 与 npm；Windows 上使用 PowerShell 7。

```powershell
npm ci
npm run dev               # 本地模拟服务 + 浏览器界面，不需要任何账号
npm run test:focus         # 查看日常选测分组，例如 npm run test:focus -- input
npm test                  # 全部 Node 测试，界面全套用 npm run test:ui
npm run package:windows   # 生成 Windows 安装包，准备步骤见 apps/desktop/README.md
npm run package:ios       # 在 Mac 上构建 CCTUN 未签名 IPA
npm run package:macos     # 在 Mac 上生成当前芯片的 DMG，输出到 artifacts/macos/
npm run package:server    # 生成服务端程序包，传到服务器后运行其中的 deploy/install-source.sh
```

<details>
<summary>目录结构</summary>

```text
apps/desktop/       图形客户端：界面（React，浏览器访问共用）、Electron 主进程、连接桥与本机执行组件
apps/cli/           终端客户端 cctun
apps/server/        服务端：会话与项目、Claude Code 适配、设备执行通道、文件、调用统计、版本跟踪
packages/protocol/  两端消息契约（Zod）
deploy/             Docker 部署与运维脚本
scripts/            工程检查、开发启动、打包、发布
docs/               跨模块的架构、部署、开发文档
```

</details>

开发规范见[开发约定](docs/development.md)。

## 🤝 社区

认可 [LINUX DO](https://linux.do/) 社区倡导的真诚、友善、团结与专业，也感谢佬友们关于远程开发和开源工具的讨论。欢迎交流使用体验；反馈问题时请先遮盖账号、服务凭据、服务器地址和项目隐私。安全漏洞请走[私下报告入口](SECURITY.md#报告漏洞)。

## ⭐ Star 趋势

[![Star 趋势图](https://api.star-history.com/svg?repos=ipest-info/cc-tunnel&type=Date)](https://star-history.com/#ipest-info/cc-tunnel&Date)

## 📄 许可

[Apache License 2.0](LICENSE)。随包分发的第三方组件及其许可见 [NOTICE](NOTICE)。
