import SwiftUI
import UIKit

struct ContentView: View {
  @StateObject private var auth = AuthSessionManager()
  @Environment(\.scenePhase) private var scenePhase
  @State private var showTokenPlain = false
  @State private var pillOffsetY: CGFloat = 140
  @State private var dragDeltaY: CGFloat = 0
  @FocusState private var isTotpFocused: Bool
  @State private var securing = false
  @State private var securityPassword = ""
  @State private var securityCode = ""

  private let bgDark = Color(red: 0.067, green: 0.082, blue: 0.110)
  private let cardDark = Color(red: 0.106, green: 0.129, blue: 0.169)
  private let accentBlue = Color(red: 0.235, green: 0.510, blue: 0.965)

  var body: some View {
    ZStack {
      bgDark.ignoresSafeArea()

      switch auth.stage {
      case .checking:
        checkingView

      case .signIn:
        signInView

      case .choose:
        chooseView

      case .setup:
        setupView

      case .unlock2FA:
        unlock2FAView

      case .ready:
        if let workspace = auth.account?.workspace {
          readyWebContainer(workspace: workspace)
        } else {
          signInView
        }
      }
    }
    .disabled(auth.isBusy)
    .overlay { if scenePhase == .background { bgDark.ignoresSafeArea() } }
    .preferredColorScheme(.dark)
    .task {
      await auth.bootstrap()
    }
    .onChange(of: scenePhase) { newPhase in
      if newPhase == .active {
        Task { await auth.recheckOnForeground() }
      }
    }
  }

  // MARK: - 1. Checking View

  private var checkingView: some View {
    VStack(spacing: 16) {
      ProgressView()
        .scaleEffect(1.25)
        .tint(.white)
      Text("正在连接 CCTUN…")
        .font(.subheadline)
        .foregroundColor(.white.opacity(0.72))
    }
  }

  // MARK: - 2. Account Sign-in, then the Workspaces of the Account

  private func card<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        content()
      }
      .padding(22)
      .background(cardDark)
      .cornerRadius(22)
      .overlay(RoundedRectangle(cornerRadius: 22).stroke(Color.white.opacity(0.08), lineWidth: 1))
      .padding(.horizontal, 16)
      .padding(.vertical, 28)
    }
  }

  private func heading(_ title: String, _ note: String) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(title)
        .font(.system(size: 24, weight: .bold))
        .foregroundColor(.white)
      Text(note)
        .font(.footnote)
        .foregroundColor(.white.opacity(0.65))
    }
  }

  private func labelled<Field: View>(_ label: String, @ViewBuilder _ field: () -> Field)
    -> some View
  {
    VStack(alignment: .leading, spacing: 8) {
      Text(label)
        .font(.footnote.weight(.semibold))
        .foregroundColor(.white.opacity(0.8))
      field()
        .textInputAutocapitalization(.never)
        .autocorrectionDisabled()
        .foregroundColor(.white)
        .padding(13)
        .background(Color.black.opacity(0.28))
        .cornerRadius(12)
        .overlay(
          RoundedRectangle(cornerRadius: 12).stroke(Color.white.opacity(0.12), lineWidth: 1))
    }
  }

  @ViewBuilder private var failure: some View {
    if !auth.errorMessage.isEmpty {
      Text(auth.errorMessage)
        .font(.footnote)
        .foregroundColor(Color(red: 1.0, green: 0.45, blue: 0.45))
        .fixedSize(horizontal: false, vertical: true)
    }
  }

  private func link(_ title: String, action: @escaping () -> Void) -> some View {
    Button(title, action: action)
      .font(.footnote.weight(.semibold))
      .foregroundColor(accentBlue)
  }

  private var signInView: some View {
    card {
      heading("登录 CCTUN", "用你在网站上的账号登录，然后选择工作空间。")
      labelled("网站地址") {
        TextField("例如 cctun.example.com", text: $auth.siteInput)
          .keyboardType(.URL)
      }
      labelled("邮箱或用户 ID") {
        TextField("name@example.com", text: $auth.accountInput)
          .keyboardType(.emailAddress)
          .textContentType(.username)
      }
      labelled("登录密码") {
        SecureField("网站的登录密码", text: $auth.passwordInput)
          .textContentType(.password)
      }
      if auth.otpRequired {
        labelled("二次验证动态码") {
          TextField("6 位动态码或恢复码", text: $auth.otpInput)
            .textContentType(.oneTimeCode)
        }
      }
      failure
      Button {
        Task { await auth.submitSignIn() }
      } label: {
        HStack(spacing: 8) {
          if auth.isBusy { ProgressView().tint(.white) }
          Text(auth.isBusy ? "正在登录…" : "登录")
            .font(.headline)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 14)
        .background(accentBlue)
        .foregroundColor(.white)
        .cornerRadius(14)
      }
      HStack {
        link("用服务凭据连接") { auth.openCredentialEditor() }
        Spacer()
        if auth.account != nil {
          link("返回当前工作空间") { auth.backToUnlock() }
        }
      }
    }
  }

  private var chooseView: some View {
    card {
      heading(
        "选择工作空间",
        auth.workspaces.isEmpty ? "这个账号还没有工作空间，请先在网站「选购服务」购买。" : "选好后直接进入，凭据会存入本机钥匙串。")
      ForEach(auth.workspaces) { workspace in
        Button {
          Task { await auth.choose(workspace) }
        } label: {
          VStack(alignment: .leading, spacing: 4) {
            Text(workspace.name)
              .font(.headline)
              .foregroundColor(.white)
            ForEach(
              [
                workspace.hint, workspace.ready ? workspace.clients?.hint : nil,
                workspace.proxy?.hint, workspace.claude?.hint,
              ].compactMap { $0 },
              id: \.self
            ) { line in
              Text(line)
                .font(.caption)
                .foregroundColor(.white.opacity(0.65))
            }
            if workspace.ready, let trouble = trouble(workspace) {
              Text(trouble)
                .font(.caption.weight(.semibold))
                .foregroundColor(Color(red: 1.0, green: 0.45, blue: 0.45))
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(14)
          .background(Color.white.opacity(0.07))
          .cornerRadius(12)
        }
        .disabled(!workspace.ready)
        .opacity(workspace.ready ? 1 : 0.5)
      }
      if auth.isBusy {
        HStack(spacing: 8) {
          ProgressView().tint(.white)
          Text("正在连接…")
            .font(.footnote)
            .foregroundColor(.white.opacity(0.72))
        }
      }
      if auth.workspaces.contains(where: { $0.own && $0.ready && $0.stored != true }) {
        Toggle("把自建工作空间的服务凭据加密保存到网站，以后登录就能直接连接", isOn: $auth.keepCredential)
          .font(.footnote)
          .foregroundColor(.white.opacity(0.8))
      }
      if let secured = auth.secured { securityView(secured) }
      failure
      HStack {
        link("换一个账号") { auth.useAnotherAccount() }
        Spacer()
        if auth.account != nil {
          link("返回当前工作空间") { auth.backToUnlock() }
        }
      }
    }
    .task {
      while !Task.isCancelled {
        await auth.checkHealth()
        try? await Task.sleep(nanoseconds: 30_000_000_000)
      }
    }
  }

  private func trouble(_ workspace: ConsoleWorkspace) -> String? {
    switch auth.health[workspace.id] {
    case .down: return "状态异常：工作空间没有正常运行，请稍后再试"
    case .unreachable:
      return workspace.own ? "状态异常：连不上你的服务器，请检查服务器和端口" : "状态异常：连不上工作空间，请检查网络"
    default: return nil
    }
  }

  // Two-step verification of the account. The authenticator app is on this device, so it takes the key, not a QR code.
  @ViewBuilder private func securityView(_ secured: Bool) -> some View {
    if secured {
      Text("账号已绑定二次验证")
        .font(.footnote)
        .foregroundColor(.green.opacity(0.9))
    } else if let setup = auth.setup {
      Text("在验证器 App 中手动添加密钥，再填写 6 位动态码。10 分钟内有效。恢复码请单独保存，手机丢失时用它登录。")
        .font(.footnote)
        .foregroundColor(.white.opacity(0.8))
      secret("密钥", setup.seed)
      secret("一次性恢复码", setup.recovery)
      labelled("6 位动态码") {
        TextField("000000", text: $securityCode)
          .keyboardType(.numberPad)
          .textContentType(.oneTimeCode)
      }
      HStack {
        link("取消") {
          auth.cancelSecurity()
          securing = false
        }
        Spacer()
        link("确认绑定") {
          let code = securityCode
          securityCode = ""
          Task { await auth.confirmSecurity(otp: code) }
        }
      }
    } else if securing {
      labelled("先输入登录密码") {
        SecureField("网站的登录密码", text: $securityPassword)
          .textContentType(.password)
      }
      HStack {
        link("取消") {
          securityPassword = ""
          securing = false
        }
        Spacer()
        link("下一步") {
          let password = securityPassword
          securityPassword = ""
          Task { await auth.beginSecurity(password: password) }
        }
      }
    } else {
      HStack {
        Text("账号还没有绑定二次验证")
          .font(.footnote)
          .foregroundColor(.white.opacity(0.65))
        Spacer()
        link("绑定二次验证") { securing = true }
      }
    }
  }

  private func secret(_ label: String, _ value: String) -> some View {
    HStack(alignment: .top) {
      VStack(alignment: .leading, spacing: 4) {
        Text(label)
          .font(.caption)
          .foregroundColor(.white.opacity(0.65))
        Text(value)
          .font(.footnote.monospaced())
          .foregroundColor(.white)
          .textSelection(.enabled)
      }
      Spacer()
      link("复制") { UIPasteboard.general.string = value }
    }
  }

  // MARK: - 2b. Manual Setup View (Persists Server + PROXY_TOKEN in Keychain)

  private var setupView: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        HStack {
          VStack(alignment: .leading, spacing: 4) {
            Text("CCTUN")
              .font(.system(size: 24, weight: .bold))
              .foregroundColor(.white)
            Text("填写工作空间的地址和服务凭据。自建工作空间可以在服务器运行 sudo cc-tunnel summary 查看。验证通过后存入本机钥匙串。")
              .font(.footnote)
              .foregroundColor(.white.opacity(0.65))
          }
          Spacer()
          Button("用账号登录") {
            auth.switchWorkspace()
          }
          .font(.footnote.weight(.semibold))
          .foregroundColor(accentBlue)
        }
        .padding(.bottom, 4)

        // Server Address
        VStack(alignment: .leading, spacing: 8) {
          HStack {
            Text("服务端访问地址")
              .font(.footnote.weight(.semibold))
              .foregroundColor(.white.opacity(0.8))
            Spacer()
            Button("粘贴地址") {
              if let clip = UIPasteboard.general.string?.trimmingCharacters(
                in: .whitespacesAndNewlines), !clip.isEmpty
              {
                auth.serverInput = clip
              }
            }
            .font(.caption.weight(.medium))
            .foregroundColor(accentBlue)
          }

          TextField("https://工作空间域名:端口/", text: $auth.serverInput)
            .keyboardType(.URL)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .padding(13)
            .background(Color.black.opacity(0.28))
            .cornerRadius(12)
            .overlay(
              RoundedRectangle(cornerRadius: 12).stroke(Color.white.opacity(0.12), lineWidth: 1)
            )
            .foregroundColor(.white)
        }

        DisclosureGroup("自签证书 SHA-256 指纹（可选）") {
          TextField("仅填写管理员提供的 64 位十六进制指纹", text: $auth.fingerprintInput)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .font(.footnote.monospaced())
            .padding(.vertical, 8)
        }
        .font(.footnote)

        // Service Token (Persisted in Keychain)
        VStack(alignment: .leading, spacing: 8) {
          HStack {
            Text("服务凭据（不是后台登录密码）")
              .font(.footnote.weight(.semibold))
              .foregroundColor(.white.opacity(0.8))
            Spacer()
            Button("一键粘贴凭据") {
              if let clip = UIPasteboard.general.string?.trimmingCharacters(
                in: .whitespacesAndNewlines), !clip.isEmpty
              {
                auth.tokenInput = clip
              }
            }
            .font(.caption.weight(.medium))
            .foregroundColor(accentBlue)
          }

          HStack(spacing: 8) {
            Group {
              if showTokenPlain {
                TextField("粘贴本工作空间的连接凭据", text: $auth.tokenInput)
              } else {
                SecureField("粘贴本工作空间的连接凭据", text: $auth.tokenInput)
              }
            }
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .foregroundColor(.white)

            Button {
              showTokenPlain.toggle()
            } label: {
              Image(systemName: showTokenPlain ? "eye.slash" : "eye")
                .foregroundColor(.white.opacity(0.6))
            }
          }
          .padding(13)
          .background(Color.black.opacity(0.28))
          .cornerRadius(12)
          .overlay(
            RoundedRectangle(cornerRadius: 12).stroke(Color.white.opacity(0.12), lineWidth: 1))
        }

        // Optional 2FA Code on First Sign-in
        VStack(alignment: .leading, spacing: 8) {
          HStack {
            Text("两步验证动态码 (6 位数字，未开启可留空)")
              .font(.footnote.weight(.semibold))
              .foregroundColor(.white.opacity(0.8))
            Spacer()
            Button("粘贴验证码") {
              pasteTotpFromClipboard(autoSubmit: false)
            }
            .font(.caption.weight(.medium))
            .foregroundColor(accentBlue)
          }

          TextField("000000", text: totpBinding(autoSubmitOnSix: false))
            .keyboardType(.numberPad)
            .textContentType(.oneTimeCode)
            .font(.system(size: 20, weight: .semibold, design: .monospaced))
            .padding(13)
            .background(Color.black.opacity(0.28))
            .cornerRadius(12)
            .overlay(
              RoundedRectangle(cornerRadius: 12).stroke(Color.white.opacity(0.12), lineWidth: 1)
            )
            .foregroundColor(.white)
        }

        if !auth.errorMessage.isEmpty {
          Text(auth.errorMessage)
            .font(.footnote)
            .foregroundColor(Color(red: 1.0, green: 0.45, blue: 0.45))
            .fixedSize(horizontal: false, vertical: true)
        }

        Button {
          Task { await auth.submitSetupLogin() }
        } label: {
          HStack(spacing: 8) {
            if auth.isBusy {
              ProgressView().tint(.white)
            }
            Text(auth.isBusy ? "正在验证并保存…" : "保存凭据并登录")
              .font(.headline)
          }
          .frame(maxWidth: .infinity)
          .padding(.vertical, 14)
          .background(accentBlue)
          .foregroundColor(.white)
          .cornerRadius(14)
        }
        .disabled(auth.isBusy)

        if auth.account != nil {
          Button("清除已存凭据", role: .destructive) { auth.forget() }
            .font(.caption.weight(.medium))
        }

      }
      .padding(22)
      .background(cardDark)
      .cornerRadius(22)
      .overlay(RoundedRectangle(cornerRadius: 22).stroke(Color.white.opacity(0.08), lineWidth: 1))
      .padding(.horizontal, 16)
      .padding(.vertical, 28)
    }
  }

  // MARK: - 3. Subsequent 2FA-Only Fast Unlock View (Zero Token Re-Entry!)

  private var unlock2FAView: some View {
    VStack(spacing: 0) {
      Spacer(minLength: 20)

      VStack(spacing: 20) {
        HStack {
          HStack(spacing: 6) {
            Image(systemName: "lock.shield.fill")
              .foregroundColor(.green)
            Text(auth.displayHost)
              .font(.caption.weight(.semibold))
              .foregroundColor(.white.opacity(0.85))
              .lineLimit(1)
          }
          .padding(.horizontal, 10)
          .padding(.vertical, 6)
          .background(Color.white.opacity(0.07))
          .cornerRadius(999)

          Spacer()

          Button {
            auth.switchWorkspace()
          } label: {
            HStack(spacing: 4) {
              Image(systemName: "arrow.left.arrow.right")
              Text("切换工作空间")
            }
            .font(.caption.weight(.medium))
            .foregroundColor(.white.opacity(0.7))
          }
        }

        VStack(spacing: 6) {
          Text("重新连接工作空间")
            .font(.system(size: 23, weight: .bold))
            .foregroundColor(.white)
          Text(auth.totpRequired ? "凭据已保存，请输入 6 位动态码" : "已从本机钥匙串读取连接凭据")
            .font(.footnote)
            .foregroundColor(.green.opacity(0.9))
            .multilineTextAlignment(.center)
        }

        if auth.totpRequired {
          // 6-digit TOTP box input (auto-submits immediately upon 6th digit)
          ZStack {
            TextField("", text: totpBinding(autoSubmitOnSix: true))
              .keyboardType(.numberPad)
              .textContentType(.oneTimeCode)
              .focused($isTotpFocused)
              .opacity(0.02)
              .frame(height: 58)

            HStack(spacing: 8) {
              ForEach(0..<6, id: \.self) { index in
                let chars = Array(auth.totpCode)
                let ch = index < chars.count ? String(chars[index]) : ""
                let active = index == chars.count
                Text(ch)
                  .font(.system(size: 24, weight: .bold, design: .monospaced))
                  .foregroundColor(.white)
                  .frame(maxWidth: .infinity)
                  .frame(height: 56)
                  .background(Color.black.opacity(0.32))
                  .cornerRadius(12)
                  .overlay(
                    RoundedRectangle(cornerRadius: 12)
                      .stroke(
                        active ? accentBlue : Color.white.opacity(0.14), lineWidth: active ? 2 : 1)
                  )
              }
            }
            .contentShape(Rectangle())
            .onTapGesture {
              isTotpFocused = auth.totpRequired
            }
          }

        }

        if !auth.errorMessage.isEmpty {
          Text(auth.errorMessage)
            .font(.footnote)
            .foregroundColor(Color(red: 1.0, green: 0.45, blue: 0.45))
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
        }

        if auth.totpRequired {
          Button {
            pasteTotpFromClipboard(autoSubmit: true)
          } label: {
            HStack(spacing: 8) {
              Image(systemName: "doc.on.clipboard")
              Text("一键粘贴 6 位动态码并登录")
                .font(.subheadline.weight(.semibold))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 13)
            .background(Color.white.opacity(0.10))
            .foregroundColor(.white)
            .cornerRadius(13)
          }
          .disabled(auth.isBusy)

        }

        Button {
          Task { await auth.submitUnlock2FA() }
        } label: {
          HStack(spacing: 8) {
            if auth.isBusy {
              ProgressView().tint(.white)
            }
            Text(auth.isBusy ? "正在验证…" : (auth.totpRequired ? "解锁进入" : "使用已保存的凭据重连"))
              .font(.headline)
          }
          .frame(maxWidth: .infinity)
          .padding(.vertical, 14)
          .background(accentBlue)
          .foregroundColor(.white)
          .cornerRadius(14)
        }
        .disabled(auth.isBusy)
      }
      .padding(22)
      .background(cardDark)
      .cornerRadius(24)
      .overlay(RoundedRectangle(cornerRadius: 24).stroke(Color.white.opacity(0.09), lineWidth: 1))
      .padding(.horizontal, 16)

      Spacer()
    }
    .onAppear {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
        isTotpFocused = auth.totpRequired
      }
    }
  }

  // MARK: - 4. Full-Screen Mobile-Adapted Web Container + Floating Quick Menu

  private func readyWebContainer(workspace: Workspace) -> some View {
    ZStack(alignment: .topTrailing) {
      MobileWebView(
        workspace: workspace,
        webData: auth.webData,
        reloadToken: auth.reloadToken,
        onFailure: { message in
          auth.invalidateSession()
          auth.errorMessage = message
        },
        onSessionExpired: {
          auth.invalidateSession()
        }
      )
      // Respect top notch / Dynamic Island safe area cleanly; bottom inset handled in CSS
      .ignoresSafeArea(.container, edges: .bottom)

      Menu {
        Button {
          auth.reloadToken = UUID()
        } label: {
          Label("刷新界面", systemImage: "arrow.clockwise")
        }

        Button {
          auth.invalidateSession(revoke: true)
        } label: {
          Label("结束当前会话", systemImage: "lock")
        }

        Divider()

        Button {
          auth.switchWorkspace()
        } label: {
          Label("切换工作空间", systemImage: "arrow.left.arrow.right")
        }

        Button {
          auth.openCredentialEditor()
        } label: {
          Label("服务器与凭据设置", systemImage: "gearshape")
        }
      } label: {
        Image(systemName: "shield.lefthalf.filled")
          .font(.system(size: 16, weight: .semibold))
          .foregroundColor(.white.opacity(0.8))
          .frame(width: 34, height: 34)
          .background(.ultraThinMaterial)
          .clipShape(Circle())
          .overlay(Circle().stroke(Color.white.opacity(0.15), lineWidth: 0.8))
      }
      .padding(.trailing, 8)
      .offset(y: max(56, min(520, pillOffsetY + dragDeltaY)))
      .simultaneousGesture(
        DragGesture(minimumDistance: 8)
          .onChanged { val in
            dragDeltaY = val.translation.height
          }
          .onEnded { val in
            pillOffsetY = max(56, min(520, pillOffsetY + val.translation.height))
            dragDeltaY = 0
          }
      )
    }
  }

  // MARK: - Helpers

  private func totpBinding(autoSubmitOnSix: Bool) -> Binding<String> {
    Binding(
      get: { auth.totpCode },
      set: { newVal in
        let digits = String(newVal.filter(\.isNumber).prefix(6))
        let changed = digits != auth.totpCode
        auth.totpCode = digits
        if autoSubmitOnSix && changed && digits.count == 6 && !auth.isBusy {
          Task { await auth.submitUnlock2FA() }
        }
      }
    )
  }

  private func pasteTotpFromClipboard(autoSubmit: Bool) {
    guard let raw = UIPasteboard.general.string else {
      auth.errorMessage = "剪贴板为空，请先复制 6 位验证码"
      return
    }
    let digits = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    guard digits.range(of: "^[0-9]{6}$", options: .regularExpression) != nil else {
      auth.errorMessage = "剪贴板中未识别到 6 位数字验证码"
      return
    }
    auth.totpCode = digits
    if autoSubmit && !auth.isBusy {
      Task { await auth.submitUnlock2FA() }
    }
  }
}
