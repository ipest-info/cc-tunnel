import SwiftUI
import UIKit
import WebKit

struct MobileWebView: UIViewRepresentable {
  let workspace: Workspace
  let webData: WKWebsiteDataStore
  let reloadToken: UUID
  let onFailure: (String) -> Void
  let onSessionExpired: () -> Void

  func makeCoordinator() -> Coordinator {
    Coordinator(workspace: workspace, onFailure: onFailure, onSessionExpired: onSessionExpired)
  }

  func makeUIView(context: Context) -> WKWebView {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = webData
    config.allowsInlineMediaPlayback = true

    let contentController = WKUserContentController()
    contentController.add(context.coordinator, name: "cctunBridge")
    contentController.addUserScript(
      WKUserScript(
        source: Self.mobileAdaptationScript, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
    )
    config.userContentController = contentController

    let webView = WKWebView(frame: .zero, configuration: config)
    webView.navigationDelegate = context.coordinator
    webView.uiDelegate = context.coordinator
    webView.isOpaque = false
    webView.backgroundColor = UIColor(red: 0.07, green: 0.09, blue: 0.12, alpha: 1.0)
    webView.scrollView.backgroundColor = webView.backgroundColor
    webView.scrollView.contentInsetAdjustmentBehavior = .never
    webView.allowsBackForwardNavigationGestures = false

    context.coordinator.loadedToken = reloadToken
    webView.load(URLRequest(url: workspace.entry))
    return webView
  }

  func updateUIView(_ webView: WKWebView, context: Context) {
    if context.coordinator.loadedToken != reloadToken {
      context.coordinator.loadedToken = reloadToken
      webView.load(URLRequest(url: workspace.entry))
    }
  }

  static func dismantleUIView(_ webView: WKWebView, coordinator: Coordinator) {
    webView.configuration.userContentController.removeScriptMessageHandler(forName: "cctunBridge")
    webView.navigationDelegate = nil
    webView.uiDelegate = nil
    webView.stopLoading()
  }

  // MARK: - Injected iPhone Adaptation & Session Expiration Bridge

  private static let mobileAdaptationScript = #"""
    (function() {
      // 1. Lock viewport to prevent iOS input-tap auto-zoom & cover safe areas
      var meta = document.querySelector('meta[name="viewport"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'viewport';
        document.head.appendChild(meta);
      }
      meta.content = 'width=device-width, initial-scale=1.0, viewport-fit=cover';

      // 2. Inject mobile-optimized CSS for iPhone screens, safe areas, keyboard & touch ergonomics
      if (!document.getElementById('cctun-ios-mobile-style')) {
        var style = document.createElement('style');
        style.id = 'cctun-ios-mobile-style';
        style.textContent = `
          :root {
            --ios-safe-bottom: env(safe-area-inset-bottom, 0px);
          }
          html, body, #root {
            width: 100% !important;
            max-width: 100vw !important;
            overflow-x: hidden !important;
            -webkit-tap-highlight-color: transparent;
            -webkit-text-size-adjust: 100%;
          }
          /* Prevent iOS WebKit auto-zoom on focus (requires >= 16px) */
          input, textarea, select, .message-input {
            font-size: 16px !important;
          }
          /* Hide web login form flash on all screen sizes while native Keychain+2FA sheet takes over */
          .web-login form {
            opacity: 0 !important;
            pointer-events: none !important;
          }
          @media (max-width: 960px) {
            .shell {
              height: 100dvh !important;
              max-width: 100vw !important;
            }
            .composer-area {
              padding: 6px 10px calc(8px + var(--ios-safe-bottom)) !important;
            }
            .composer {
              border-radius: 16px !important;
            }
            .message-input {
              min-height: 44px !important;
              max-height: 34dvh !important;
              padding: 11px 14px 4px !important;
              line-height: 1.5 !important;
            }
            .composer-toolbar {
              flex-wrap: wrap !important;
              gap: 4px !important;
              min-height: 42px !important;
              padding: 4px 8px 6px !important;
            }
            .composer-controls {
              flex-wrap: wrap !important;
              gap: 4px !important;
            }
            /* Prevent wide code blocks or tables from breaking bubble width */
            pre, .help-code pre {
              max-width: calc(100vw - 44px) !important;
              overflow-x: auto !important;
              -webkit-overflow-scrolling: touch !important;
            }
            /* Comfortable thumb tap targets on mobile */
            button, .side-action {
              touch-action: manipulation;
            }
          }
        `;
        document.head.appendChild(style);
      }

      // 3. Detect if web session expired (WebGate login form rendered) and hand over to Native 2FA Unlock Sheet
      var notified = false;
      function checkLoginScreen() {
        var loginEl = document.querySelector('.web-login form input[autocomplete="current-password"]');
        if (loginEl && !notified) {
          notified = true;
          if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.cctunBridge) {
            window.webkit.messageHandlers.cctunBridge.postMessage({ type: 'sessionExpired' });
          }
          setTimeout(function() { notified = false; }, 3000);
        }
      }
      var obs = new MutationObserver(checkLoginScreen);
      obs.observe(document.documentElement, { childList: true, subtree: true });
      setTimeout(checkLoginScreen, 300);
    })();
    """#

  // MARK: - Coordinator

  final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    let trust: CertificateTrustManager
    let onSessionExpired: () -> Void
    let onFailure: (String) -> Void
    var loadedToken: UUID?

    init(
      workspace: Workspace, onFailure: @escaping (String) -> Void,
      onSessionExpired: @escaping () -> Void
    ) {
      trust = CertificateTrustManager(workspace)
      self.onFailure = onFailure
      self.onSessionExpired = onSessionExpired
    }

    func webView(
      _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
      decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
      guard let url = action.request.url else {
        decisionHandler(.cancel)
        return
      }
      if action.targetFrame != nil && trust.workspace.contains(url) {
        decisionHandler(.allow)
      } else {
        decisionHandler(.cancel)
        if action.navigationType == .linkActivated && url.scheme == "https" {
          UIApplication.shared.open(url)
        }
      }
    }

    func webView(
      _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
      withError error: Error
    ) {
      if (error as NSError).code != NSURLErrorCancelled {
        onFailure("无法打开工作空间，请检查网络与证书后再连接。")
      }
    }

    func userContentController(
      _ userContentController: WKUserContentController, didReceive message: WKScriptMessage
    ) {
      guard message.name == "cctunBridge", message.frameInfo.isMainFrame,
        let source = message.frameInfo.request.url, trust.workspace.contains(source),
        let body = message.body as? [String: Any],
        let type = body["type"] as? String,
        type == "sessionExpired"
      else { return }
      DispatchQueue.main.async { [weak self] in
        self?.onSessionExpired()
      }
    }

    func webView(
      _ webView: WKWebView,
      didReceive challenge: URLAuthenticationChallenge,
      completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
    ) {
      trust.evaluate(challenge, completionHandler: completionHandler)
    }

    func webView(
      _ webView: WKWebView,
      runJavaScriptAlertPanelWithMessage message: String,
      initiatedByFrame frame: WKFrameInfo,
      completionHandler: @escaping () -> Void
    ) {
      presentAlert(
        title: nil, message: message,
        actions: [
          UIAlertAction(title: "好", style: .default) { _ in completionHandler() }
        ], fallback: completionHandler)
    }

    func webView(
      _ webView: WKWebView,
      runJavaScriptConfirmPanelWithMessage message: String,
      initiatedByFrame frame: WKFrameInfo,
      completionHandler: @escaping (Bool) -> Void
    ) {
      presentAlert(
        title: nil, message: message,
        actions: [
          UIAlertAction(title: "取消", style: .cancel) { _ in completionHandler(false) },
          UIAlertAction(title: "确认", style: .default) { _ in completionHandler(true) },
        ], fallback: { completionHandler(false) })
    }

    private func presentAlert(
      title: String?, message: String, actions: [UIAlertAction], fallback: @escaping () -> Void
    ) {
      guard let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
        let root = scene.windows.first(where: \.isKeyWindow)?.rootViewController
      else {
        fallback()
        return
      }
      var top = root
      while let presented = top.presentedViewController {
        top = presented
      }
      let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
      actions.forEach { alert.addAction($0) }
      top.present(alert, animated: true)
    }
  }
}
