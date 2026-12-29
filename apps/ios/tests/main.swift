import Foundation

let workspace = Workspace(address: " https://Team.Example:18001/my-entry ")!
precondition(workspace.origin == "https://team.example:18001")
precondition(workspace.entry.absoluteString == "https://team.example:18001/my-entry/")
precondition(
  workspace.endpoint("login").absoluteString == "https://team.example:18001/my-entry/api/login")
precondition(Workspace(address: "https://team.example:443")!.origin == "https://team.example")
precondition(
  Workspace(address: "https://team.example/")!.entry.absoluteString == "https://team.example/")
for address in [
  "http://team.example", "https://a:b@team.example", "https://team.example/?token=x",
  "https://team.example/#x", "wss://team.example/ws", "https://team.example/ws",
  "https://team.example/a/b", "https://team.example:0/", "https://team.example/%2e%2e",
  "https://team.example/api",
] {
  precondition(Workspace(address: address) == nil, address)
}
precondition(!workspace.contains(URL(string: "https://team.example:18002/my-entry/")!))
precondition(!workspace.contains(URL(string: "https://team.example.evil:18001/")!))
precondition(workspace.contains(workspace.endpoint("session")))
precondition(Workspace(address: workspace.origin, fingerprint: "bad") == nil)
let pin = [String](repeating: "AF", count: 32).joined(separator: ":")
precondition(
  Workspace(address: workspace.origin, fingerprint: pin)?.fingerprint
    == String(repeating: "af", count: 32))
let header =
  "cc_web_123_abc=secret; Path=/my-entry/; HttpOnly; SameSite=Strict; Max-Age=120; Secure"
func accepts(_ value: String) -> Bool {
  HTTPCookie.cookies(
    withResponseHeaderFields: ["Set-Cookie": value], for: workspace.endpoint("login")
  ).contains(where: workspace.accepts)
}
precondition(accepts(header))
for part in ["Secure", "HttpOnly", "cc_web_", "my-entry/"] {
  precondition(!accepts(header.replacingOccurrences(of: part, with: "")))
}
precondition(!accepts(header + "; Domain=.example"))
for address in ["Team.example", " https://team.example/?tab=wallet", "https://team.example/"] {
  let site = Console(address: address)
  precondition(
    (site?.site.origin ?? "none") == (address.contains("?") ? "none" : "https://team.example"),
    address)
}
precondition(Console(address: "http://team.example") == nil && Console(address: "") == nil)
precondition(
  Console.loginBody(account: " a@example.com ", password: "secret", otp: "")
    == ["email": "a@example.com", "password": "secret"])
precondition(
  Console.loginBody(account: "u48213907", password: "secret", otp: " 123456 ")
    == ["name": "u48213907", "password": "secret", "otp": "123456"])
func refusal(_ status: Int, _ body: String, _ signedIn: Bool) -> String {
  Console.failure(status: status, data: Data(body.utf8), signedIn: signedIn).code
}
precondition(refusal(401, #"{"error":"credentials"}"#, false) == "credentials")
precondition(refusal(401, "{}", true) == "expired")
precondition(refusal(403, #"{"error":"verify"}"#, true) == "expired")
precondition(refusal(502, "<html>", true) == "failed")
let listed = try JSONDecoder().decode(
  [ConsoleWorkspace].self,
  from: Data(
    #"[{"id":"alice","name":"A","kind":"hosted","url":"https://team.example:18001","ready":true,"proxy":{"address":"http://p.example:80","ip":"203.0.113.7","country":"JP"},"claude":{"loggedIn":true,"email":"a@example.com","plan":"max","apiKey":false}},{"id":"o1","name":"B","kind":"own","url":null,"ready":false},{"id":"2","name":"C","kind":"own","url":"https://own.example:8787","ready":true,"stored":true}]"#
      .utf8))
precondition(!listed[0].own && listed[1].own && listed[1].hint.contains("填写服务地址"))
precondition(listed[0].proxy?.hint == "代理：203.0.113.7 · 日本" && listed[1].proxy == nil)
precondition(listed[0].claude?.hint == "Claude 账号：a@example.com · Max")
precondition(listed[2].hint == "自建 · https://own.example:8787")
precondition(Console.fingerprint("ab12:CD") == "AB:12:CD" && Console.fingerprint("") == "")
precondition(
  ConsoleClients(computers: ["办公室", "家里"], total: 3, browsers: 1).hint
    == "已有客户端连接：办公室 · 家里 · 另外 1 台电脑 · 1 个浏览器")
precondition(ConsoleClients(computers: [], total: nil, browsers: 0).hint == "目前没有客户端连接")
print("iOS workspace URLs, origin isolation, pins and Web session cookie checks passed.")
