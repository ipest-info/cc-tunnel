import Foundation
import WebKit

enum LoginError: LocalizedError {
  case keychain, invalidResponse
  case status(Int)
  var errorDescription: String? {
    switch self {
    case .keychain: return "无法访问钥匙串。请检查应用签名和设备解锁状态。凭据不会以明文保存。"
    case .invalidResponse: return "未收到有效的工作空间会话，请核对 HTTPS 地址、访问路径和网关配置。"
    case .status(404): return "请先在桌面端启用 Web 访问，核对访问路径。"
    case .status(429): return "尝试次数过多，请稍后重试。"
    case .status(401), .status(403): return "请检查连接凭据、动态码及工作空间权限。"
    case .status(let code): return "工作空间响应异常（HTTP \(code)），请核对地址。"
    }
  }
}

@MainActor
final class AuthSessionManager: ObservableObject {
  enum Stage { case checking, signIn, choose, setup, unlock2FA, ready }
  @Published private(set) var stage: Stage = .checking
  @Published var serverInput = ""
  @Published var fingerprintInput = ""
  @Published var tokenInput = ""
  @Published var totpCode = ""
  // The account on the website. Only the address and the name are kept between launches.
  @Published var siteInput = UserDefaults.standard.string(forKey: "website") ?? ""
  @Published var accountInput = UserDefaults.standard.string(forKey: "websiteAccount") ?? ""
  @Published var passwordInput = ""
  @Published var otpInput = ""
  @Published private(set) var otpRequired = false
  @Published private(set) var workspaces: [ConsoleWorkspace] = []
  private var console: (site: Console, token: String)?
  @Published private(set) var health: [String: ConsoleHealth] = [:]
  // The website keeps the credential of a server of the user's own, once it is typed in here.
  @Published var keepCredential = true
  private var keeping: ConsoleWorkspace?
  // Two-step verification of the account; nil where the website does not say.
  @Published private(set) var secured: Bool?
  @Published private(set) var setup: ConsoleSetup?
  @Published var isBusy = false
  @Published var errorMessage = ""
  @Published var reloadToken = UUID()
  @Published private(set) var account: Account?
  private(set) var webData = WKWebsiteDataStore.nonPersistent()
  var displayHost: String { account?.workspace.entry.absoluteString ?? "" }
  var totpRequired: Bool { account?.totp ?? false }

  private struct State: Decodable {
    let authenticated: Bool
    let totpEnabled: Bool
  }

  private func cookie(_ account: Account) -> HTTPCookie? {
    guard let header = account.session else { return nil }
    let ws = account.workspace
    return HTTPCookie.cookies(
      withResponseHeaderFields: ["Set-Cookie": header], for: ws.endpoint("login")
    )
    .first(where: ws.accepts)
  }

  private func request(_ account: Account, _ action: String, body: [String: String]? = nil)
    async throws -> (Data, HTTPURLResponse)
  {
    let ws = account.workspace
    let config = URLSessionConfiguration.ephemeral
    config.httpShouldSetCookies = false
    config.httpCookieStorage = nil
    config.timeoutIntervalForResource = 20
    let session = URLSession(
      configuration: config, delegate: CertificateTrustManager(ws), delegateQueue: nil)
    defer { session.finishTasksAndInvalidate() }
    var req = URLRequest(url: ws.endpoint(action))
    req.setValue(ws.origin, forHTTPHeaderField: "Origin")
    req.setValue(ws.entry.absoluteString, forHTTPHeaderField: "Referer")
    if let current = cookie(account) {
      req.setValue("\(current.name)=\(current.value)", forHTTPHeaderField: "Cookie")
    }
    if let body {
      req.httpMethod = "POST"
      req.setValue("application/json", forHTTPHeaderField: "Content-Type")
      req.httpBody = try JSONEncoder().encode(body)
    }
    let (data, response) = try await session.data(for: req)
    guard let http = response as? HTTPURLResponse, http.url == req.url else {
      throw LoginError.invalidResponse
    }
    guard http.statusCode == 200 else { throw LoginError.status(http.statusCode) }
    return (data, http)
  }

  private func state(_ value: Account) async throws -> State {
    let (data, _) = try await request(value, "session")
    return try JSONDecoder().decode(State.self, from: data)
  }

  private func enter(_ value: Account) async throws {
    guard let current = cookie(value) else { throw LoginError.invalidResponse }
    let store = WKWebsiteDataStore.nonPersistent()
    await store.httpCookieStore.setCookie(current)
    try Task.checkCancellation()
    try KeychainStore.write(value)
    account = value
    webData = store
    tokenInput = ""
    totpCode = ""
    errorMessage = ""
    reloadToken = UUID()
    stage = .ready
  }

  func bootstrap() async {
    guard stage == .checking else { return }
    do {
      account = try KeychainStore.read()
      guard var saved = account else {
        stage = .signIn
        return
      }
      if saved.session == nil {
        stage = .unlock2FA
        return
      }
      let info = try await state(saved)
      saved.totp = info.totpEnabled
      if info.authenticated {
        try await enter(saved)
        return
      }
      account = saved
      invalidateSession()
    } catch {
      stage = account == nil ? .signIn : .unlock2FA
      errorMessage = message(error)
    }
  }

  func recheckOnForeground() async {
    guard stage == .ready, let saved = account else { return }
    // A transient network switch is not a logout. Ignore a response for a replaced session.
    guard let info = try? await state(saved), stage == .ready, account?.session == saved.session
    else { return }
    if !info.authenticated {
      account?.totp = info.totpEnabled
      invalidateSession()
    }
  }

  func invalidateSession(revoke: Bool = false) {
    guard !isBusy, let old = account else { return }
    account?.session = nil
    tokenInput = ""
    totpCode = ""
    errorMessage = ""
    webData = .nonPersistent()
    stage = .unlock2FA
    do { try KeychainStore.write(account) } catch { errorMessage = message(error) }
    if revoke && old.session != nil { Task { _ = try? await request(old, "logout", body: [:]) } }
  }

  func openCredentialEditor() {
    guard !isBusy else { return }
    keeping = nil
    if stage == .ready { invalidateSession(revoke: true) }
    serverInput = displayHost
    fingerprintInput = account?.workspace.fingerprint ?? ""
    tokenInput = ""
    totpCode = ""
    stage = .setup
  }

  // Back to the workspaces of the account, or to signing in when that has ended.
  func switchWorkspace() {
    guard !isBusy else { return }
    keeping = nil
    if stage == .ready { invalidateSession(revoke: true) }
    errorMessage = ""
    passwordInput = ""
    otpInput = ""
    otpRequired = false
    stage = console == nil ? .signIn : .choose
  }

  func useAnotherAccount() {
    guard !isBusy else { return }
    console = nil
    workspaces = []
    switchWorkspace()
  }

  func backToUnlock() {
    guard !isBusy, account != nil else { return }
    errorMessage = ""
    stage = .unlock2FA
  }

  func submitSignIn() async {
    guard !isBusy else { return }
    guard let site = Console(address: siteInput) else {
      errorMessage = message(ConsoleError(code: "site"))
      return
    }
    guard !accountInput.isEmpty, !passwordInput.isEmpty else {
      errorMessage = "请填写邮箱和登录密码。"
      return
    }
    isBusy = true
    errorMessage = ""
    defer { isBusy = false }
    do {
      let answer = try await site.signIn(
        account: accountInput, password: passwordInput, otp: otpRequired ? otpInput : "")
      otpInput = ""
      guard let token = answer.token else {
        otpRequired = true
        return
      }
      let list = try await site.workspaces(token: token)
      workspaces = list.workspaces
      secured = list.totp
      setup = nil
      health = [:]
      console = (site, token)
      UserDefaults.standard.set(site.site.origin, forKey: "website")
      UserDefaults.standard.set(accountInput, forKey: "websiteAccount")
      passwordInput = ""
      otpRequired = false
      stage = .choose
    } catch {
      otpInput = ""
      errorMessage = websiteMessage(error)
    }
  }

  func choose(_ workspace: ConsoleWorkspace) async {
    guard !isBusy, let console else { return }
    if workspace.own && workspace.stored != true {
      openCredentialEditor()
      keeping = keepCredential ? workspace : nil
      serverInput = workspace.url ?? ""
      fingerprintInput = ""
      if let saved = account, saved.workspace == Workspace(address: serverInput) {
        stage = .unlock2FA
      }
      return
    }
    keeping = nil
    isBusy = true
    errorMessage = ""
    let candidate: Account
    do {
      let connection = try await console.site.connect(workspace.id, token: console.token)
      guard
        let entry = Workspace(
          address: connection.url, fingerprint: connection.fingerprint ?? "")
      else { throw LoginError.invalidResponse }
      candidate = Account(workspace: entry, token: connection.token, totp: false)
    } catch {
      isBusy = false
      if (error as? ConsoleError)?.code == "expired" { useAnotherAccount() }
      errorMessage = websiteMessage(error)
      return
    }
    isBusy = false
    totpCode = ""
    await login(candidate)
  }

  func checkHealth() async {
    // Who is connected changes, and comes with the list. An answer that fails to come leaves the last one.
    if let asked = console, let list = try? await asked.site.workspaces(token: asked.token),
      console?.token == asked.token
    {
      workspaces = list.workspaces
    }
    let list = workspaces.filter { $0.ready }
    await withTaskGroup(of: (String, ConsoleHealth).self) { group in
      for workspace in list {
        guard let url = workspace.url else { continue }
        group.addTask { (workspace.id, await Console.health(url)) }
      }
      for await (id, state) in group { health[id] = state }
    }
  }

  func beginSecurity(password: String) async {
    await secure { site, token in
      try await site.beginSecurity(password: password, token: token)
    }
  }

  private func secure(_ step: (Console, String) async throws -> ConsoleSetup?) async {
    guard !isBusy, let console else { return }
    isBusy = true
    errorMessage = ""
    defer { isBusy = false }
    do { setup = try await step(console.site, console.token) } catch {
      if (error as? ConsoleError)?.code == "expired" { endSession() }
      errorMessage = websiteMessage(error)
    }
  }

  func confirmSecurity(otp: String) async {
    await secure { site, token in
      let next = try await site.confirmSecurity(otp: otp, token: token)
      self.console = (site, next)
      self.secured = true
      return nil
    }
  }

  func cancelSecurity() {
    setup = nil
    errorMessage = ""
  }

  private func endSession() {
    console = nil
    workspaces = []
    setup = nil
    passwordInput = ""
    otpInput = ""
    otpRequired = false
    stage = .signIn
  }

  private func websiteMessage(_ error: Error) -> String {
    if let urlError = error as? URLError, urlError.code != .cancelled {
      return "连不上这个网站，请检查网站地址和网络。"
    }
    return message(error)
  }

  func forget() {
    guard !isBusy else { return }
    do {
      try KeychainStore.write(nil)
      account = nil
      webData = .nonPersistent()
      console = nil
      workspaces = []
      stage = .signIn
      errorMessage = "已清除本机凭据和会话。"
    } catch { errorMessage = message(error) }
  }

  func submitSetupLogin() async {
    guard let ws = Workspace(address: serverInput, fingerprint: fingerprintInput) else {
      errorMessage = "请填写工作空间的 HTTPS 地址（非 WSS），并检查可选的 SHA-256 指纹。"
      return
    }
    let token = tokenInput.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !token.isEmpty, token.count <= 1024 else {
      errorMessage = "请粘贴完整的工作空间连接凭据。"
      return
    }
    await login(Account(workspace: ws, token: token, totp: false))
  }

  func submitUnlock2FA() async {
    guard let saved = account, stage == .unlock2FA else { return }
    await login(saved)
  }

  private func login(_ candidate: Account) async {
    guard !isBusy else { return }
    isBusy = true
    errorMessage = ""
    defer {
      isBusy = false
      totpCode = ""
    }
    let code = totpCode
    do {
      var value = candidate
      let info = try await state(value)
      if stage == .unlock2FA { account?.totp = info.totpEnabled }
      var body = ["password": value.token]
      if info.totpEnabled {
        guard code.range(of: "^[0-9]{6}$", options: .regularExpression) != nil else {
          if stage == .choose {
            value.totp = true
            account = value
            stage = .unlock2FA
          }
          errorMessage = "此工作空间已开启两步验证，请输入 6 位动态码。"
          return
        }
        body["code"] = code
      }
      let (data, response) = try await request(value, "login", body: body)
      let result = try JSONDecoder().decode(State.self, from: data)
      guard result.authenticated else { throw LoginError.invalidResponse }
      value.session = response.value(forHTTPHeaderField: "Set-Cookie")
      value.totp = result.totpEnabled
      try await enter(value)
      if let kept = keeping, let console,
        Workspace(address: kept.url ?? "")?.origin == value.workspace.origin
      {
        keeping = nil
        // Without it the workspace works all the same, and asks for the credential on another device.
        Task {
          try? await console.site.keep(
            kept.id, workspace: value.workspace, credential: value.token, token: console.token)
        }
      }
    } catch { errorMessage = message(error) }
  }

  private func message(_ error: Error) -> String {
    if error is DecodingError { return LoginError.invalidResponse.localizedDescription }
    if let urlError = error as? URLError {
      switch urlError.code {
      case .serverCertificateUntrusted, .secureConnectionFailed, .cancelled,
        .userCancelledAuthentication:
        return "证书验证未通过，请向管理员核对域名、端口及证书 SHA-256 指纹。"
      default: return "无法连接工作空间，请检查网络、地址和端口。"
      }
    }
    return error.localizedDescription
  }
}
