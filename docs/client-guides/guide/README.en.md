# User guide · Desktop

[Web](WEB.md) · [CLI](CLI.md) (in Chinese) · [简体中文](README.md) · [Already connected: start the browser](#browser)

Follow these steps once, from creating an account to the first message. After that, open the desktop app and choose your workspace.

> Orange outlines mark the controls to use. Choose the language at the top right of the website. The screenshots show it in Chinese, so labels are given in both languages. Accounts, addresses and prices in the screenshots are examples.

<a id="activate"></a>

## Before you start: get an account and a workspace

### Register

Open the website and choose to sign up (免费注册). Enter your email and a password of at least 12 characters, then the code sent to your email.

![Enter the code from the email to finish registering](images/register.png)

If you received an invitation link, open it within 24 hours, set a password and activate the account (激活账号). Ask for a new link if it has expired or was used.

### Choose a service

Open **Shop (选购服务)** and choose a workspace:

| Service | For | How it starts |
| --- | --- | --- |
| Managed workspace (托管工作空间) | You do not want to run a server | Starts by itself once paid |
| Self-hosted workspace (自建工作空间) | You have a Linux server | After payment, run an install command on the server |

![Choose a workspace in the shop](images/shop.png)

Choose the network proxy in the same order. The workspace reaches Claude through it. Buy one by region and bandwidth, or enter your own HTTP or HTTPS proxy.

![Choose the proxy’s region and bandwidth and check the total](images/order.png)

Payments come from your US dollar balance in **My wallet (我的钱包)**. If it is short, you only top up the difference. Where the website accepts USDT, you can also transfer USDT, submit the transaction hash and wait for it to be checked. The page then follows the progress by itself. It takes longer when the proxy has to be purchased first.

If a reseller buys the service for you, you do not order or pay on the website. Go on with the next section.

### Self-hosted: install on your server

1. Prepare a Linux server with Docker, preferably Ubuntu. Servers in mainland China cannot be used; the installer checks and stops there.
2. In **My services (我的服务)**, choose **Get install command (获取安装命令)** and run it on the server. It is valid for 24 hours and can be run again after a failure.
3. Enter the domain and port when asked. A proxy chosen on the website is filled in. The installer tests the proxy before it installs anything.
4. When asked whether to keep the connection details on the website, the default is yes. Signing in to the client then connects without a token. Answer `n` to keep them off the website.

![Copy the install command and run it on your own server](images/install.png)

> The command may contain proxy credentials. Keep it as private as a password.

### Check that it is ready

In **My services**, the workspace is ready when it shows **Healthy (服务健康)**. Click its row to unfold the first steps. The row also shows its proxy, the Claude account and the connected clients.

![My services: check the status and click the row for the steps](images/services.png)

## 1. Install the desktop app

Open **Downloads (客户端下载)**, choose the build for your system and processor, verify the checksum and install it. If it is already installed, keep it, and update only when the client says that the versions do not work together.

![Choose the build for your operating system and processor](images/desktop-download.png)

## 2. Sign in and choose your workspace

1. Open CC Tunnel. Enter the website’s address (needed only once), your email and password, and a code if two-step verification is on. Click **Sign in**.

![The sign-in form: website address, email and password](images/connect.png)

2. Click your workspace. With **remember this workspace** ticked, the next connection needs no sign-in. Untick it on a shared computer.

![Choose a workspace and check its proxy, Claude account and status](images/choose.png)

With version 0.3.33.2 or later of the client and the workspace, the list shows each workspace’s proxy and Claude account, and the computers and browsers connected now, updated every 30 seconds. A workspace that does not work is marked in red with the reason. For a self-hosted one, check that the server is running and its port is open.

> **A self-hosted workspace whose details were not kept** asks for its service token the first time. Run `sudo cc-tunnel connection` on the server to see it. Once connected, the token is kept on the website by default. You can untick this, or clear the token later in **My services**.

3. The first connection opens **Settings → Account and quota**. If it does not, open it from the settings menu at the lower left.

### Set up two-step verification

Your password opens all of your workspaces, so two-step verification is recommended. Start it below the list of workspaces, or in the website’s **Profile (个人中心)**. Enter your password, scan the code with an authenticator app, keep the recovery code somewhere safe, and enter the 6-digit code.

---

<a id="browser"></a>

## 3. Start the browser and check the exit IP

1. Install [Google Chrome](https://www.google.com/chrome/) on your own computer. Microsoft Edge is used where Chrome is missing.
2. In CC Tunnel open **Settings → Account and quota** and click **Start browser**. A separate window opens and uses the active workspace proxy and its credentials. There is nothing to fill in, and your everyday browser is not affected.
3. Four pages open: three checks ([ip.net.coffee](https://ip.net.coffee/claude/), [ping0.cc](https://ping0.cc/), [fuck-claude.com](https://fuck-claude.com/zh/)) and the [Claude sign-in page](https://claude.ai/login). Look at the checks first: they must show the proxy’s IP, not that of your own network. Otherwise stop, and do not sign in to Claude.
4. **Keep the window open.** Return to CC Tunnel, check the confirmation box and test workspace connectivity.

![Start the browser and look at the three check pages](images/browser.png)

**Keep CC Tunnel running meanwhile.** When it quits, this window goes offline instead of using your own network. Open and connect CC Tunnel again, then click Start browser once more. Do the same after the workspace proxy changes.

If the browser does not start, the reason is shown beside the button. For rejected credentials, compare them with **My services → Proxy details (我的服务 → 代理详情)**, or ask your proxy provider. Never connect directly.

<a id="authorize"></a>

## 4. Authorize from CC Tunnel

Click **Open official terminal**. Follow the first sign-in prompt or enter `/login` inside Claude Code. Keep this `cctun` terminal and the browser from step 3 open.

![Open the official terminal after checking the exit IP](images/terminal.png)

### Select the login method

At `Select login method`, use the arrow keys to highlight **1. Claude account with subscription** (Individual, Team or Enterprise) and press **Enter**. Do not select Console API billing for a subscription.

![Select the login method](images/login-method.png)

### Terminal → browser: copy the authorization URL

At `c to copy`, press lowercase **`c`** in the terminal. If the clipboard did not update, copy the complete URL manually, including all query parameters. Paste it into the address bar of the **browser started in step 3**, press **Enter** and sign in to your own Claude account, even if another browser opened automatically. Do not use the redacted example URL.

![Terminal → browser: copy the authorization URL](images/login-url.png)

### Browser: copy the authentication code

Check your account and organization, then authorize. On the **Authentication code** page, click **Copy code** to copy the entire one-time code, not the URL in the address bar.

![Browser: copy the authentication code](images/login-code.png)

### Browser → original terminal: paste the code

Return to the **same `cctun` terminal** that generated the link. Paste the code after **`>`** under `Paste code here if prompted` and press **Enter**. Do not start a new terminal or paste it into the website. Skip manual entry if the terminal already reports success.

![Browser → original terminal: paste the code](images/login-paste.png)

> Never share the URL or code. If either expires, restart `/login` and use the new pair.

## 5. Verify and start work

1. After the terminal reports success, return to **Settings → Account and quota** and click **Check again** on the right. The left side must show that you are signed in, with the expected organization. If it is still pending, check the original terminal for a code prompt.

![Check again and verify the signed-in organization](images/verified.png)

2. Start a session in your project folder and send “Reply only with OK”. A reply confirms that you can start work. This may use a little quota.

The desktop app, the official terminal, the web version and the phone app share the Claude account of this workspace, so you authorize it once. The title bar then always shows the account and plan in use.

## Later on

- **Renewal**: the balance is charged the day before a service expires. Top up in time, or turn automatic renewal off in **My services**. A managed workspace usually keeps running for 3 days after it expires, then stops. Its data is kept, and it starts again after renewal.
- **Changing the proxy**: choose another of your proxies in **My services**, then click **Start browser** again. A self-hosted workspace also needs the new install command, with the option that updates only the proxy.
- **Claude sign-in expired**: start the browser and repeat steps 4 and 5.

## Connecting without the account

Choose **Connect with a service token** on the sign-in page and enter the `wss://…/ws` address and the token. For a managed workspace both are under **Client details (客户端参数)** in **My services**, after you verify your identity again.

![Copy the address, then get the token](images/parameters.png)

When you ask for help, share only the workspace ID, the time and the error text. Never share passwords, tokens, authorization links or codes.
