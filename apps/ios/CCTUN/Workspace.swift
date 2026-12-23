import Foundation

// Match webPathSchema and browserEndpoint, not the desktop WSS or admin endpoint.
struct Workspace: Codable, Equatable {
  let entry: URL
  let fingerprint: String

  init?(address: String, fingerprint: String = "") {
    let text = address.trimmingCharacters(in: .whitespacesAndNewlines)
    guard var parts = URLComponents(string: text), parts.scheme?.lowercased() == "https",
      let host = parts.host, !host.isEmpty, parts.user == nil, parts.password == nil,
      parts.query == nil, parts.fragment == nil, !text.contains("\\"),
      (1...65535).contains(parts.port ?? 443)
    else { return nil }
    let path = parts.percentEncodedPath
    guard
      path.isEmpty
        || path.range(
          of: #"^/(?:[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?/?)?$"#, options: .regularExpression)
          != nil,
      !["ws", "health", "assets", "api", "client"].contains(
        path.replacingOccurrences(of: "/", with: ""))
    else { return nil }
    let pin = fingerprint.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(
      of: ":", with: ""
    ).lowercased()
    guard pin.isEmpty || pin.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil else {
      return nil
    }
    parts.scheme = "https"
    parts.host = host.lowercased()
    if parts.port == 443 { parts.port = nil }
    if !path.hasSuffix("/") { parts.percentEncodedPath += "/" }
    guard let url = parts.url else { return nil }
    entry = url
    self.fingerprint = pin
  }

  var origin: String {
    var parts = URLComponents(url: entry, resolvingAgainstBaseURL: false)!
    parts.path = ""
    return parts.string!
  }
  func endpoint(_ action: String) -> URL {
    entry.appendingPathComponent("api").appendingPathComponent(action)
  }
  func contains(_ url: URL) -> Bool {
    url.scheme?.lowercased() == "https" && url.host?.lowercased() == entry.host?.lowercased()
      && (url.port ?? 443) == (entry.port ?? 443) && url.user == nil && url.password == nil
  }
  func accepts(_ cookie: HTTPCookie) -> Bool {
    cookie.name.hasPrefix("cc_web_") && cookie.isHTTPOnly && cookie.isSecure
      && cookie.domain.lowercased() == entry.host?.lowercased()
      && cookie.path == String(entry.absoluteString.dropFirst(origin.count))
      && !cookie.value.isEmpty && (cookie.expiresDate ?? .distantFuture) > Date()
  }
}
