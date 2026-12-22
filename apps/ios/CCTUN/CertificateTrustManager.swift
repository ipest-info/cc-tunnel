import CryptoKit
import Foundation
import Security

// System trust by default. A private installation can provide its leaf SHA-256 out of band.
final class CertificateTrustManager: NSObject, URLSessionTaskDelegate {
  let workspace: Workspace
  init(_ workspace: Workspace) { self.workspace = workspace }

  func evaluate(
    _ challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    let space = challenge.protectionSpace
    guard space.authenticationMethod == NSURLAuthenticationMethodServerTrust,
      space.host.lowercased() == workspace.entry.host?.lowercased(),
      space.port == (workspace.entry.port ?? 443), let trust = space.serverTrust
    else {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    if workspace.fingerprint.isEmpty {
      completionHandler(.performDefaultHandling, nil)
      return
    }
    guard let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
      let leaf = chain.first,
      SHA256.hash(data: SecCertificateCopyData(leaf) as Data).map({ String(format: "%02x", $0) })
        .joined() == workspace.fingerprint
    else {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    completionHandler(.useCredential, URLCredential(trust: trust))
  }

  func urlSession(
    _ session: URLSession, didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    evaluate(challenge, completionHandler: completionHandler)
  }

  // Never forward a login body or a session cookie through a 307/308 redirect.
  func urlSession(
    _ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void
  ) {
    completionHandler(nil)
  }
}
