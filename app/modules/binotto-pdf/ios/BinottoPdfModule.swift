import ExpoModulesCore
import PDFKit
import Photos
import UIKit

private func cached(_ uri: String) throws -> URL {
  let root = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
  guard let url = URL(string: uri), url.isFileURL,
    url.lastPathComponent.hasPrefix("pericia-"),
    url.resolvingSymlinksInPath().deletingLastPathComponent().path == root.resolvingSymlinksInPath().path
  else { throw CocoaError(.fileReadInvalidFileName) }
  return url
}

private final class ExportDelegate: NSObject, UIDocumentPickerDelegate {
  var complete: ((Bool) -> Void)?
  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { complete?(false) }
  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { complete?(!urls.isEmpty) }
}

public class BinottoPdfModule: Module {
  private let pickerDelegate = ExportDelegate()
  public func definition() -> ModuleDefinition {
    Name("BinottoPdf")
    AsyncFunction("pages") { (uri: String) throws -> [String] in
      let file = try cached(uri)
      guard let pdf = PDFDocument(url: file), pdf.pageCount > 0 else { throw CocoaError(.fileReadCorruptFile) }
      return try (0..<pdf.pageCount).map { index in
        try autoreleasepool {
          guard let page = pdf.page(at: index) else { throw CocoaError(.fileReadCorruptFile) }
          let size = page.bounds(for: .mediaBox).size
          let scale = 2048 / max(size.width, size.height) / UIScreen.main.scale
          let image = page.thumbnail(of: CGSize(width: size.width * scale, height: size.height * scale), for: .mediaBox)
          guard let data = image.pngData() else { throw CocoaError(.fileWriteUnknown) }
          let url = file.deletingPathExtension().appendingPathExtension(String(index + 1) + ".png")
          try data.write(to: url, options: .atomic)
          return url.absoluteString
        }
      }
    }
    // Share every rendered page together, only when the technician chooses Image.
    AsyncFunction("shareImages") { (uris: [String], promise: Promise) in
      do {
        let files = try uris.map(cached)
        guard !files.isEmpty, files.allSatisfy({ $0.pathExtension.lowercased() == "png" && FileManager.default.isReadableFile(atPath: $0.path) }) else {
          throw CocoaError(.fileReadInvalidFileName)
        }
        DispatchQueue.main.async {
          guard var presenter = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene })
            .first(where: { $0.activationState == .foregroundActive })?.windows.first(where: { $0.isKeyWindow })?.rootViewController
          else { promise.reject("SHARE", "Tela indisponível."); return }
          while let next = presenter.presentedViewController { presenter = next }
          let share = UIActivityViewController(activityItems: files, applicationActivities: nil)
          if let popover = share.popoverPresentationController {
            popover.sourceView = presenter.view
            popover.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
          }
          share.completionWithItemsHandler = { _, _, _, error in
            if let error = error { promise.reject("SHARE", error.localizedDescription) }
            else { promise.resolve(nil) }
          }
          presenter.present(share, animated: true)
        }
      } catch { promise.reject("PDF_FILE", error.localizedDescription) }
    }
    AsyncFunction("save") { (uris: [String], photos: Bool, promise: Promise) in
      do {
        let files = try uris.map(cached)
        guard let first = files.first else { throw CocoaError(.fileReadUnknown) }
        if photos {
          PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
              promise.reject("PHOTO_ACCESS", "Permita adicionar fotos na galeria.")
              return
            }
            PHPhotoLibrary.shared().performChanges({
              for file in files {
                PHAssetCreationRequest.forAsset().addResource(with: .photo, fileURL: file, options: nil)
              }
            }) { success, _ in
              if success { promise.resolve(true) } else { promise.reject("PHOTO_SAVE", "Falha ao salvar imagens.") }
            }
          }
        } else {
          DispatchQueue.main.async {
            guard var presenter = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene })
              .first(where: { $0.activationState == .foregroundActive })?.windows.first(where: { $0.isKeyWindow })?.rootViewController
            else { promise.reject("PICKER", "Tela indisponível."); return }
            while let next = presenter.presentedViewController { presenter = next }
            let picker = UIDocumentPickerViewController(forExporting: [first], asCopy: true)
            self.pickerDelegate.complete = { saved in
              self.pickerDelegate.complete = nil
              promise.resolve(saved)
            }
            picker.delegate = self.pickerDelegate
            presenter.present(picker, animated: true)
          }
        }
      } catch { promise.reject("PDF_FILE", error.localizedDescription) }
    }
  }
}
