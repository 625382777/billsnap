import Foundation
import StoreKit
import Capacitor
import UIKit
import Photos

@objc(StoreKitPlugin)
public class StoreKitPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StoreKitPlugin"
    public let jsName = "StoreKit"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProduct", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getEntitlements", returnType: CAPPluginReturnPromise)
    ]

    private var updatesTask: Task<Void, Never>?

    override public func load() {
        updatesTask = Task.detached(priority: .background) { [weak self] in
            for await result in Transaction.updates {
                if case .verified(let transaction) = result {
                    await transaction.finish()
                    let ids = await Self.collectEntitlements()
                    await MainActor.run { [weak self] in
                        self?.notifyListeners("entitlementUpdated", data: [
                            "entitledProductIds": ids
                        ])
                    }
                }
            }
        }
    }

    deinit {
        updatesTask?.cancel()
    }

    private static func collectEntitlements() async -> [String] {
        var ids = Set<String>()
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result, transaction.revocationDate == nil {
                ids.insert(transaction.productID)
            }
        }
        return Array(ids).sorted()
    }

    @objc func getProduct(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.reject("Missing productId")
            return
        }
        Task {
            do {
                let products = try await Product.products(for: [productId])
                if let product = products.first {
                    call.resolve([
                        "available": true,
                        "id": product.id,
                        "displayName": product.displayName,
                        "description": product.description,
                        "displayPrice": product.displayPrice
                    ])
                } else {
                    call.resolve([
                        "available": false,
                        "id": productId
                    ])
                }
            } catch {
                call.reject("Failed to load product: \(error.localizedDescription)")
            }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.reject("Missing productId")
            return
        }
        Task { @MainActor in
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.reject("Product is not currently available from the App Store.")
                    return
                }
                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    switch verification {
                    case .verified(let transaction):
                        await transaction.finish()
                        call.resolve([
                            "status": "purchased",
                            "productId": transaction.productID,
                            "transactionId": String(transaction.id)
                        ])
                    case .unverified(_, let error):
                        call.reject("Transaction verification failed: \(error.localizedDescription)")
                    }
                case .userCancelled:
                    call.resolve(["status": "cancelled"])
                case .pending:
                    call.resolve(["status": "pending"])
                @unknown default:
                    call.resolve(["status": "cancelled"])
                }
            } catch {
                call.reject("Purchase failed: \(error.localizedDescription)")
            }
        }
    }

    @objc func restorePurchases(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                let ids = await Self.collectEntitlements()
                call.resolve(["entitledProductIds": ids])
            } catch {
                call.reject("Restore failed: \(error.localizedDescription)")
            }
        }
    }

    @objc func getEntitlements(_ call: CAPPluginCall) {
        Task {
            let ids = await Self.collectEntitlements()
            call.resolve(["entitledProductIds": ids])
        }
    }
}

@objc(BillFilePlugin)
public class BillFilePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BillFilePlugin"
    public let jsName = "BillFile"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "shareFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveImageToPhotos", returnType: CAPPluginReturnPromise)
    ]

    private static func decodeBase64Data(_ rawBase64: String) -> Data? {
        var clean = rawBase64
        if let comma = clean.firstIndex(of: ",") {
            clean = String(clean[clean.index(after: comma)...])
        }
        clean = clean.trimmingCharacters(in: .whitespacesAndNewlines)
        return Data(base64Encoded: clean, options: .ignoreUnknownCharacters)
    }

    @objc func shareFile(_ call: CAPPluginCall) {
        guard let rawB64 = call.getString("fileBase64"), !rawB64.isEmpty,
              let data = Self.decodeBase64Data(rawB64) else {
            call.reject("Missing or invalid fileBase64")
            return
        }
        let rawName = call.getString("fileName") ?? "BillSnap_Invoice.pdf"
        let safeName = URL(fileURLWithPath: rawName).lastPathComponent
        let cleanName = safeName.isEmpty ? "BillSnap_Invoice.pdf" : safeName
        let tempUrl = FileManager.default.temporaryDirectory.appendingPathComponent(cleanName)
        do {
            try data.write(to: tempUrl, options: .atomic)
        } catch {
            call.reject("Failed to prepare export file: \(error.localizedDescription)")
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let vc = self?.bridge?.viewController else {
                call.resolve(["shared": false, "error": "no_view_controller"])
                return
            }
            let activityVC = UIActivityViewController(activityItems: [tempUrl], applicationActivities: nil)
            if let pop = activityVC.popoverPresentationController {
                pop.sourceView = vc.view
                pop.sourceRect = CGRect(x: vc.view.bounds.midX, y: vc.view.bounds.midY, width: 1, height: 1)
                pop.permittedArrowDirections = []
            }
            vc.present(activityVC, animated: true) {
                call.resolve(["shared": true])
            }
        }
    }

    @objc func saveImageToPhotos(_ call: CAPPluginCall) {
        guard let rawB64 = call.getString("imageBase64"), !rawB64.isEmpty,
              let data = Self.decodeBase64Data(rawB64),
              let img = UIImage(data: data) else {
            call.resolve(["saved": false, "error": "Invalid image data"])
            return
        }

        Task {
            let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
            guard status == .authorized || status == .limited else {
                call.resolve(["saved": false, "error": "Photo Library permission denied"])
                return
            }
            do {
                try await PHPhotoLibrary.shared().performChanges {
                    PHAssetChangeRequest.creationRequestForAsset(from: img)
                }
                call.resolve(["saved": true])
            } catch {
                call.resolve(["saved": false, "error": error.localizedDescription])
            }
        }
    }
}
