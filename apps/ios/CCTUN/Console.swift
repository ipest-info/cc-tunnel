import Foundation

// The website where the user has an account. It lists the workspaces of the account and
// hands out the credential of the chosen one. The password is not kept.
struct ConsoleWorkspace: Decodable, Equatable, Identifiable {
  let id: String
  let name: String
  let kind: String
  let url: String?
  let ready: Bool
  // The user keeps the credential of their own server on the website.
  let stored: Bool?
  // The website of an earlier version says neither, and it does not know the account of a user's own server.
  let proxy: ConsoleProxy?
  let claude: ConsoleClaude?
  // Not known of a user's own server either: nothing here asks it.
  let clients: ConsoleClients?
  // A server of the user's own.
  var own: Bool { kind == "own" }
  var hint: String {
    if !ready { return url == nil ? "请先在网站「我的服务」填写服务地址" : "已停用，请先在网站续费或联系管理员" }
    if own { return stored == true ? "自建 · \(url ?? "")" : "自建 · 第一次连接要填写一次服务凭据" }
    return "托管 · \(url ?? "")"
  }
}

// The proxy a workspace goes out through.
struct ConsoleProxy: Decodable, Equatable {
  let address: String?
  let ip: String?
  let country: String?
  var hint: String? {
    let place = country.map { Locale(identifier: "zh-Hans").localizedString(forRegionCode: $0) ?? $0 }
    let host = ip ?? address.flatMap { URLComponents(string: $0)?.host }
    let parts = [host, place].compactMap { $0 }
    return parts.isEmpty ? nil : "代理：" + parts.joined(separator: " · ")
  }
}

// The Claude account a workspace works with.
struct ConsoleClaude: Decodable, Equatable {
  let loggedIn: Bool
  let email: String?
  let plan: String?
  let apiKey: Bool?
  var hint: String? {
    if apiKey == true { return "Claude 账号：使用 API key" }
    if !loggedIn { return nil }
    let parts = [email, plan?.capitalized].compactMap { $0 }
    return "Claude 账号：" + (parts.isEmpty ? "已登录" : parts.joined(separator: " · "))
  }
}

// Who is connected to a workspace now: the user's computers by name, and how many browsers.
struct ConsoleClients: Decodable, Equatable {
  let computers: [String]
  let total: Int?
  let browsers: Int
  var hint: String {
    let more = (total ?? 0) - computers.count
    let parts =
      computers + (more > 0 ? ["另外 \(more) 台电脑"] : [])
      + (browsers > 0 ? ["\(browsers) 个浏览器"] : [])
    return parts.isEmpty ? "目前没有客户端连接" : "已有客户端连接：" + parts.joined(separator: " · ")
  }
}

struct ConsoleError: LocalizedError, Equatable {
  let code: String
  var errorDescription: String? {
    switch code {
    case "site": return "请填写网站地址，例如 cctun.example.com。"
    case "not-console": return "这个地址不是 CCTUN 网站，请核对后重试。"
    case "credentials": return "邮箱、密码或动态码不正确，请核对后重试。"
    case "verification": return "密码或动态码不正确，请核对后重试。"
    case "limited": return "尝试次数过多，请 15 分钟后再试。"
    case "expired": return "登录已过期，请重新登录。"
    case "client-role": return "管理员账号没有自己的工作空间，请用普通用户账号登录。"
    case "ipDenied": return "当前网络不在这个工作空间的 IP 白名单里。"
    case "state", "server": return "这个工作空间暂时不可用，请在网站「我的服务」查看状态。"
    case "busy": return "网站正在处理其他操作，请稍后再试。"
    default: return "没有成功，请稍后再试。"
    }
  }
}

struct ConsoleLogin: Decodable {
  let token: String?
  let otpRequired: Bool?
}
struct ConsoleConnection: Decodable {
  let url: String
  let token: String
  // Of a server with a certificate it signed itself.
  let fingerprint: String?
}
private struct ConsoleEntry: Decodable { let console: Bool }
struct ConsoleList: Decodable {
  let workspaces: [ConsoleWorkspace]
  // Whether the account has two-step verification. An earlier website does not say.
  let totp: Bool?
}
// What an authenticator app needs, and the code that signs in without it once.
struct ConsoleSetup: Decodable, Equatable {
  let seed: String
  let recovery: String
}
private struct ConsoleSecured: Decodable { let token: String }
private struct ConsoleKept: Decodable {}
private struct ConsoleKeep: Encodable {
  struct Connection: Encodable {
    let url: String
    let token: String
    let fingerprint: String
  }
  var kind = "keep-connection"
  let id: String
  let connection: Connection
}
enum ConsoleHealth { case ok, down, unreachable }
private struct ConsoleFailure: Decodable { let error: String? }

struct Console {
  let site: Workspace

  // "cctun.example.com" and a copied page address both name the site.
  init?(address: String) {
    let text = address.trimmingCharacters(in: .whitespacesAndNewlines)
    let full = text.contains("://") ? text : "https://" + text
    guard let page = Workspace(address: full), let site = Workspace(address: page.origin) else {
      return nil
    }
    self.site = site
  }

  static func loginBody(account: String, password: String, otp: String) -> [String: String] {
    let name = account.trimmingCharacters(in: .whitespacesAndNewlines)
    var body = [name.contains("@") ? "email" : "name": name, "password": password]
    let code = otp.trimmingCharacters(in: .whitespacesAndNewlines)
    if !code.isEmpty { body["otp"] = code }
    return body
  }

  static func failure(status: Int, data: Data, signedIn: Bool) -> ConsoleError {
    let code = (try? JSONDecoder().decode(ConsoleFailure.self, from: data))?.error
    if signedIn && (status == 401 || code == "verify") { return ConsoleError(code: "expired") }
    return ConsoleError(code: code ?? "failed")
  }

  private func call<T: Decodable>(
    _ path: String, token: String? = nil, post: Bool = true, body: (any Encodable)? = nil
  ) async throws -> T {
    let config = URLSessionConfiguration.ephemeral
    config.httpShouldSetCookies = false
    config.httpCookieStorage = nil
    config.timeoutIntervalForResource = 20
    // Refuses redirects, which could carry the password elsewhere.
    let session = URLSession(
      configuration: config, delegate: CertificateTrustManager(site), delegateQueue: nil)
    defer { session.finishTasksAndInvalidate() }
    var request = URLRequest(url: site.entry.appendingPathComponent(path))
    request.httpMethod = post ? "POST" : "GET"
    request.setValue(site.origin, forHTTPHeaderField: "Origin")
    if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
    if let body {
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.httpBody = try JSONEncoder().encode(body)
    }
    let (data, response) = try await session.data(for: request)
    guard let status = (response as? HTTPURLResponse)?.statusCode, status == 200 else {
      throw Console.failure(
        status: (response as? HTTPURLResponse)?.statusCode ?? 0, data: data, signedIn: token != nil)
    }
    return try JSONDecoder().decode(T.self, from: data)
  }

  // Without a token in the answer, the account also asks for a code.
  func signIn(account: String, password: String, otp: String) async throws -> ConsoleLogin {
    // Any other website must not be sent a password.
    do {
      let entry: ConsoleEntry = try await call("entry", post: false)
      guard entry.console else { throw ConsoleError(code: "not-console") }
    } catch let error as URLError {
      throw error
    } catch {
      throw ConsoleError(code: "not-console")
    }
    return try await call(
      "login", body: Console.loginBody(account: account, password: password, otp: otp))
  }

  func workspaces(token: String) async throws -> ConsoleList {
    try await call("connections", token: token, post: false)
  }

  func beginSecurity(password: String, token: String) async throws -> ConsoleSetup {
    try await call(
      "security", token: token,
      body: ["kind": "begin", "password": password] as [String: String])
  }

  // Ends the other sessions of the account, and gives this one a new token.
  func confirmSecurity(otp: String, token: String) async throws -> String {
    let answer: ConsoleSecured = try await call(
      "security", token: token, body: ["kind": "confirm", "otp": otp] as [String: String])
    return answer.token
  }

  // "ab12…" as the website writes it: "AB:12:…".
  static func fingerprint(_ text: String) -> String {
    let hex = Array(text.uppercased().filter(\.isHexDigit))
    return stride(from: 0, to: hex.count, by: 2)
      .map { String(hex[$0..<min($0 + 2, hex.count)]) }
      .joined(separator: ":")
  }

  // Has the website keep the credential of the user's own server, so that no client asks for it again.
  func keep(_ id: String, workspace: Workspace, credential: String, token: String) async throws {
    let connection = ConsoleKeep.Connection(
      url: workspace.origin, token: credential,
      fingerprint: Console.fingerprint(workspace.fingerprint))
    let _: ConsoleKept = try await call(
      "orders", token: token, body: ConsoleKeep(id: id, connection: connection))
  }

  // Whether a workspace answers, asked from this device. Its certificate is judged when signing in.
  static func health(_ address: String) async -> ConsoleHealth {
    guard let url = URL(string: address)?.appendingPathComponent("health") else {
      return .unreachable
    }
    let config = URLSessionConfiguration.ephemeral
    config.httpShouldSetCookies = false
    config.timeoutIntervalForRequest = 8
    config.timeoutIntervalForResource = 8
    let session = URLSession(configuration: config)
    defer { session.finishTasksAndInvalidate() }
    do {
      let (_, response) = try await session.data(from: url)
      return ((response as? HTTPURLResponse)?.statusCode ?? 0) >= 500 ? .down : .ok
    } catch let error as URLError {
      switch error.code {
      case .serverCertificateUntrusted, .serverCertificateHasUnknownRoot,
        .serverCertificateHasBadDate, .serverCertificateNotYetValid, .secureConnectionFailed:
        return .ok
      default: return .unreachable
      }
    } catch { return .unreachable }
  }

  func connect(_ id: String, token: String) async throws -> ConsoleConnection {
    var tries = 0
    while true {
      do {
        return try await call("connect/\(id)", token: token)
      } catch let error as ConsoleError where error.code == "busy" && tries < 30 {
        // The console works on one thing at a time, such as opening another workspace.
        tries += 1
        try await Task.sleep(nanoseconds: 2_000_000_000)
      }
    }
  }
}
