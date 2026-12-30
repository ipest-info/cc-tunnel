# User guide · Desktop

[Web](WEB.md) · [CLI](CLI.md) (in Chinese) · [简体中文](README.md) · [Already connected: start the browser](#browser)

Follow these steps once, from creating an account to the first message. After that, open the desktop app and choose your workspace.

> Orange outlines mark the controls to use. Choose the language at the top right of the website. The screenshots were taken from the running website and client in Chinese, so the website’s labels are given in both languages. Accounts, addresses and prices in the screenshots are examples.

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

![Choose a workspace and check its proxy and status](images/choose.png)

With version 0.3.33.2 or later of the client and the workspace, the list shows each workspace’s proxy and Claude account, and the computers and browsers connected now, updated every 30 seconds. A workspace that does not work is marked in red with the reason. For a self-hosted one, check that the server is running and its port is open.

3. The first connection to a managed workspace opens **Settings → Account and quota**. If it does not, click **Claude signed out** in the title bar.

### Self-hosted: the first connection

A workspace whose connection details are kept on the website connects with one click. Otherwise it asks for its service token once:

![Choose the self-hosted workspace](images/choose-own.png)

1. Click the workspace. The connection page opens with the address filled in.
2. Run `sudo cc-tunnel connection` on the server to see the token, enter it and click **Connect**. For a self-signed certificate, enter its fingerprint too. Leave it empty with a certificate of your own domain.

![Enter the service token and connect](images/connect-own.png)

The token is then kept encrypted on the website by default. Untick this below the list of workspaces, or clear the token later in **My services**.

### Set up two-step verification

Your password opens all of your workspaces, so two-step verification is recommended. Start it below the list of workspaces, or in the website’s **Profile (个人中心)**. Enter your password, scan the code with an authenticator app, keep the recovery code somewhere safe, then enter the 6-digit code and click **Turn on**.

![Scan the code and enter the 6 digits](images/two-step.png)

---

<a id="browser"></a>

## 3. Start the browser and check the exit IP

1. Install [Google Chrome](https://www.google.com/chrome/) on your own computer. Microsoft Edge is used where Chrome is missing.
2. In CC Tunnel open **Settings → Account and quota** and click **Start browser**. A separate window opens and uses the active workspace proxy and its credentials. There is nothing to fill in, and your everyday browser is not affected.
3. Four pages open: three checks ([ip.net.coffee](https://ip.net.coffee/claude/), [ping0.cc](https://ping0.cc/), [fuck-claude.com](https://fuck-claude.com/zh/)) and the [Claude sign-in page](https://claude.ai/login). Look at the checks first: they must show the proxy’s IP, not that of your own network. Otherwise stop, and do not sign in to Claude.
4. **Keep the window open.** Return to CC Tunnel, tick **Exit IP is correct, window still open**, then click **Test connection**. “HTTP 404” is fine: any HTTP response shows that the workspace reaches the network.

![Start the browser, confirm the IP, then test the connection](images/browser.png)

**A self-hosted workspace** shows **Start sign-in browser** instead. The proxy’s address and account are filled in; enter its password and click **Start browser**. For a proxy bought on the website, the password is under **My services → Proxy details (我的服务 → 代理详情)**. A proxy without a password does not show this.

![Self-hosted: enter the proxy password and start the browser](images/browser-own.png)

**Keep CC Tunnel running meanwhile.** When it quits, this window goes offline instead of using your own network. Open and connect CC Tunnel again, then click Start browser once more. Do the same after the workspace proxy changes.

If the browser does not start, the reason is shown beside the button. For rejected credentials, compare them with **My services → Proxy details (我的服务 → 代理详情)**, or ask your proxy provider. Never connect directly.

<a id="authorize"></a>

## 4. Sign in to Claude

Stay in **Settings → Account and quota** and scroll to the card that says you are signed out. Choose one of two ways. Both are done in the desktop app, without a terminal.

![Choose Sign in, or Sign in with a setup token](images/claude-login.png)

### Sign in (recommended)

1. Click **Sign in**, then **Copy link**.

![Copy the link, then paste the code from the authorization page](images/claude-link.png)

2. Paste the link into the address bar of the **browser started in step 3** and press **Enter**. Your everyday browser does not go through the workspace proxy. Client 0.3.33.1 also has a button that opens the authorization page in your everyday browser: do not use it.
3. Sign in to your own Claude account, check the account and organization, and authorize. On the **Authentication code** page, click **Copy code**. Copy the code, not the URL in the address bar.

![Click Copy code in the browser](images/login-code.png)

4. Return to CC Tunnel, paste the code into the second box and click **Finish signing in**.

### Sign in with a setup token

- **Without a token yet**: click **Generate a setup token**, then copy the link, authorize in the browser from step 3 and paste the code as above. The token is saved and used by itself.
- **With a token**: paste the one that starts with `sk-ant-oat` and click **Save and use**.

![Generate a setup token or paste one](images/setup-token.png)

The token stays in your workspace. It may not show account details or the full quota, and has to be replaced once it expires or is revoked.

> Never share the link, the code, the token or an unredacted screenshot. If a link or code expires, cancel and start again with a new pair.

### Check that you are signed in

The card and the title bar show your account, and the workspace setup says that you are signed in, with the organization. If not, click **Check again**.

![Check the account in the title bar and the sign-in state](images/verified.png)

## 5. Add a project and send the first message

1. Go back to the sessions with the icon at the upper left. Click **+** beside **Projects** and choose a folder on your computer.

![Add a project with the plus, then start a session](images/add-project.png)

2. Click **New session** and send “Reply only with OK”. A reply confirms that you can start work. This may use a little quota.

![A reply: the setup is complete](images/first-message.png)

The desktop app, the web version, the phone app and the command line share the Claude account of this workspace, so you sign in once.

## Later on

- **Renewal**: the balance is charged the day before a service expires. Top up in time, or turn automatic renewal off in **My services**. A managed workspace usually keeps running for 3 days after it expires, then stops. Its data is kept, and it starts again after renewal.
- **Changing the proxy**: choose another of your proxies in **My services**, then click **Start browser** again. A self-hosted workspace also needs the new install command, with the option that updates only the proxy.
- **Claude sign-in expired**: start the browser and repeat step 4.

## Connecting without the account

Choose **Connect with a service token** on the sign-in page and enter the `wss://…/ws` address and the token. For a managed workspace both are under **Client details (客户端参数)** in **My services**, after you verify your identity again.

![Copy the address, then get the token](images/parameters.png)

When you ask for help, share only the workspace ID, the time and the error text. Never share passwords, tokens, authorization links or codes.
