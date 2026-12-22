# CCTUN · iPhone / iPad

CCTUN 通过工作空间的 Web 入口使用已有会话，不在手机上部署 Claude Code 或 RoxyBrowser。支持 iOS / iPadOS 16 及以上。Android 不使用 IPA。

## 员工：安装与连接

1. 先用桌面端完成 Claude 登录。在「设置 → Web 访问」确认已开启，建议启用工作空间两步验证。记录完整 HTTPS 地址，包括端口和自定义路径。
2. 向管理员领取已签名的 CCTUN。后台「客户端下载」和 GitHub Release 的 `CCTUN-版本-ios-arm64.ipa` 是**未签名**的真机包，不能直接点开安装。没有签名条件时先用 Safari 打开工作空间。
3. 在「我的工作空间 → 客户端参数」复制手机端地址和连接凭据。如果设置过自定义路径，使用第 1 步的完整地址。不要填后台网址、WSS 地址、代理账密或 Claude 密码。
4. 打开 CCTUN，输入地址和凭据。默认使用 iOS 系统信任；自签证书请通过管理员核对该 HTTPS 入口的 SHA-256 证书指纹后填写，不能凭错误提示自行信任。证书轮换后重新核对。推荐使用受系统信任的域名证书。
5. 如开启了工作空间两步验证，输入该工作空间的 6 位动态码（与管理后台登录动态码不同）。点「保存凭据并登录」。仅验证成功后保存到本机钥匙串，动态码不会保存。
6. 会话过期后重新连接。悬浮盾牌可刷新、结束会话或修改设置。换工作空间需重新输入凭据；交还设备前先结束会话、清除已存凭据，在桌面端撤销旧会话。404 请检查 Web 开关及路径；钥匙串错误请检查签名及设备状态。

## 管理员：打包与签名

- macOS 安装含 iOS 平台的 Xcode 和 Node.js 24。运行 `npm run package:ios`。脚本校验固定版本 XcodeGen，执行 Swift 测试，生成工程，检查包标识、版本、arm64、真机平台和资源，再生成 `artifacts/ios/*.ipa` 和同名 `.sha256`。在该目录执行 `shasum -a 256 -c *.sha256`。
- 需要签名时执行 `npm run package:ios -- --project-only`，用 Xcode 打开 `apps/ios/CCTUN.xcodeproj`，选择 CCTUN → Signing & Capabilities，选择授权开发团队和团队可用的唯一 Bundle ID，在已注册设备上运行，或通过 Product → Archive 按团队授权方式导出和分发。升级时保持相同的签名团队和标识。不要提交证书、密码或描述文件。
- GitHub Actions 的 **iOS · CCTUN** 可单独构建；**package** 同样构建 `ios-arm64`，正式发布将 IPA 纳入 `release.json` 和 `SHA256SUMS`。签名会改变文件，内部分发时应另行提供已签名文件的校验值。

## 来源

改编自 [Dgkncn/ccdt-roxy-claude-guide 的 iOS 代码与图标](https://github.com/Dgkncn/ccdt-roxy-claude-guide/tree/ba6be3cb6f221feb9287baf6595d143bda1c5952/ios)，[MIT 许可](../apps/ios/CCTUN/LICENSE.txt)随应用分发。未引入伪签名、明文凭据回退或自动接受未知证书。
