import Foundation
import Security

// One atomic item: a changed address can never inherit a previous server's token or cookie.
struct Account: Codable {
  let workspace: Workspace
  let token: String
  var session: String?
  var totp: Bool
}

enum KeychainStore {
  private static let query: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: "info.ipest.cctunnel.login",
    kSecAttrAccount as String: "workspace",
  ]

  static func read() throws -> Account? {
    var request = query
    request[kSecReturnData as String] = true
    var item: CFTypeRef?
    let status = SecItemCopyMatching(request as CFDictionary, &item)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = item as? Data else { throw LoginError.keychain }
    return try JSONDecoder().decode(Account.self, from: data)
  }

  static func write(_ account: Account?) throws {
    guard let account else {
      let status = SecItemDelete(query as CFDictionary)
      guard status == errSecSuccess || status == errSecItemNotFound else {
        throw LoginError.keychain
      }
      return
    }
    let fields: [String: Any] = [
      kSecValueData as String: try JSONEncoder().encode(account),
      kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
    ]
    var status = SecItemUpdate(query as CFDictionary, fields as CFDictionary)
    if status == errSecItemNotFound {
      status = SecItemAdd(query.merging(fields) { _, new in new } as CFDictionary, nil)
    }
    guard status == errSecSuccess else { throw LoginError.keychain }
  }
}
