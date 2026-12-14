internal import NitroModules

final class HybridQRTools: HybridQRToolsSpec {
  private enum PlatformError: Error { case androidOnly }
  func isMalay() throws -> Bool { false }
  func pick(source: String) throws -> any Promise<[String]> { throw PlatformError.androidOnly }
  func readLibrary() throws -> any Promise<String> { throw PlatformError.androidOnly }
  func writeLibrary(json: String) throws -> any Promise<Bool> { throw PlatformError.androidOnly }
  func renderCode(raw: String, name: String, caption: String, tinted: Bool, large: Bool) throws -> any Promise<ArrayBuffer> { throw PlatformError.androidOnly }
  func exportImage(image: ArrayBuffer, share: Bool) throws -> any Promise<Bool> { throw PlatformError.androidOnly }
  func setSheetBack(active: Bool) throws -> any Promise<Bool> { throw PlatformError.androidOnly }
  func openMAE(raw: String) throws -> any Promise<String> { throw PlatformError.androidOnly }
  func removeCopy() throws -> any Promise<Bool> { throw PlatformError.androidOnly }
}
