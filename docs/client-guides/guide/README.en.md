# Employee guide · Desktop setup

[Web](WEB.md) · [CLI](CLI.md) (in Chinese)

<a id="activate"></a>

## Activate your account and find your workspace

Start in the company console, not on the Claude website. If you just received an invitation, open it within 24 hours, check the username and set a separate console password of at least 12 characters. Ask your administrator if no workspace appears.

![Check the username, choose a console password and activate](images/activate.png)

Open **My services (我的服务)**. Each workspace has its own numbered guide. Use **Next** or select a step. Orange outlines in the screenshots mark the controls to use. `alice` and the addresses are examples. **Use the values from your own workspace.**

![Select your assigned workspace and Client parameters](images/find-workspace.png)

- **Every employee**: follow steps 1–5. Each workspace is an independent CC Tunnel server; the desktop SDK and official Claude Code terminal share the Claude account you authorize in that workspace.

![My workspaces: Client parameters is the primary action above the setup guide](images/workspace.png)

## 1. Install the desktop app

1. Find your workspace ID and check that the service is healthy with no pending changes. Otherwise ask your administrator to resolve the issue and refresh status.
2. Select **Client downloads (客户端下载)**, choose the desktop app for your OS and processor, verify the checksum, and install. Skip this if it is installed. Ask IT for the matching build if it is not published.

![Choose the desktop build for your operating system and processor](images/desktop-download.png)

## 2. Sign in and choose your workspace

1. Open CC Tunnel. Enter the address of the console (**网站地址**, needed only once), then your console email and password, and a code if two-step verification is on. Click **Sign in (登录)**.

![The sign-in form: website address, email and password](images/connect.png)

2. Click your workspace. With **remember this workspace** ticked, the next connection needs no sign-in. Untick it on a shared computer.

![Choose the workspace to connect to](images/choose.png)

Alternatively choose **Connect with a service credential (用服务凭据连接)** and enter the `wss://…/ws` address and the connection credential from **Client parameters (客户端参数)**. Never share the credential.

![Copy the address and obtain the credential separately](images/parameters.png)

3. Your first connection opens **Settings → Account and quota**. If needed, open this page manually from the lower-left settings menu. Verify the workspace ID and connection.

![Workspace setup: the connected workspace and client parameters](images/api-parameters.png)

<a id="browser"></a>

## 3. Start the browser and check the exit IP

1. Install [Google Chrome](https://www.google.com/chrome/) on your own computer. Microsoft Edge is used where Chrome is missing.
2. In CC Tunnel open **Settings → Account and quota** and click **Start browser**. A separate window opens and uses the active workspace proxy and its credentials. There is nothing to fill in, and your everyday browser is not affected.
3. Four pages open: three checks ([ip.net.coffee](https://ip.net.coffee/claude/), [ping0.cc](https://ping0.cc/), [fuck-claude.com](https://fuck-claude.com/zh/)) and the [Claude sign-in page](https://claude.ai/login). Look at the checks first: they must show the proxy’s IP, not that of your own network. Stop and contact IT otherwise.
4. **Keep the window open.** Return to CC Tunnel, check the confirmation box and test workspace connectivity.

![Start the browser and look at the three check pages](images/browser.png)

**Keep CC Tunnel running meanwhile.** When it quits, this window goes offline instead of using your own network. Open and connect CC Tunnel again, then click Start browser once more. Do the same after the workspace proxy changes.

If the browser does not start, the reason is shown beside the button. Ask IT to update rejected proxy credentials. Never connect directly.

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

Return to the **same `cctun` terminal** that generated the link. Paste the code after **`>`** under `Paste code here if prompted` and press **Enter**. Do not start a new terminal or paste it into the console. Skip manual entry if the terminal already reports success.

![Browser → original terminal: paste the code](images/login-paste.png)

> Never share the URL or code. If either expires, restart `/login` and use the new pair.

## 5. Verify and start work

1. After the terminal reports success, return to **Settings → Account and quota** for the same workspace. Click **Check again** on the right and verify **Signed in to Claude** and the expected organization on the left. If still pending, check the original terminal for a code prompt. CLI-only users can run `/status` in Claude Code.
2. Send “Reply only with OK” in the official terminal. This may consume quota. A reply confirms you can start work. The desktop SDK conversation and official terminal share the employee’s Claude account in this workspace.

![Check again and verify the signed-in organization](images/verified.png)

Next time, connect to your existing workspace. If authorization expires, start the browser again and repeat steps 4–5. Share only the workspace ID, time and a redacted error when seeking help.
