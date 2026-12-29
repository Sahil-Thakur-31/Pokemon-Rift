import AVFoundation
import Capacitor
import UIKit

/// The iPhone's version of NearbyPlugin.java: talking to phones on the same Wi-Fi and saving backup files. It also does two things
/// the web page can do by itself on Android but not on an iPhone: vibrating and reading QR codes.
/// The game (public/js) decides what the packets say.
@objc(NearbyPlugin)
public class NearbyPlugin: CAPPlugin, CAPBridgedPlugin {

    public let identifier = "NearbyPlugin"
    public let jsName = "Nearby"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sweep", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "buzz", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanCode", returnType: CAPPluginReturnPromise)
    ]

    private let lan = LanSocket()
    private var saving: CAPPluginCall?

    override public func load() {
        lan.onPacket = { [weak self] host, text in
            self?.notifyListeners("packet", data: ["host": host, "text": text])
        }
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(wentAway), name: UIApplication.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(cameBack), name: UIApplication.willEnterForegroundNotification, object: nil)
    }

    @objc private func wentAway() { lan.pause() }
    @objc private func cameBack() { lan.resume() }

    // MARK: - Nearby

    @objc func start(_ call: CAPPluginCall) {
        lan.start { problem in
            if let problem = problem {
                call.reject("Nearby play could not start: " + problem.text, problem.code)
            } else {
                call.resolve()
            }
        }
    }

    @objc func send(_ call: CAPPluginCall) {
        lan.send(call.getString("text") ?? "", to: call.getString("host") ?? "") { problem in
            if let problem = problem {
                call.reject("Not connected: " + problem.text, problem.code)
            } else {
                call.resolve()
            }
        }
    }

    @objc func sweep(_ call: CAPPluginCall) {
        lan.sweep(call.getString("text") ?? "")
        call.resolve()
    }

    // MARK: - Backup

    /// Saves a text file where the player chooses. Resolves with saved: false when they step back.
    @objc func saveFile(_ call: CAPPluginCall) {
        guard let text = call.getString("text") else {
            call.reject("Nothing to save")
            return
        }
        let name = ((call.getString("name") ?? "pokemon-rift-backup.json") as NSString).lastPathComponent
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do {
            try text.write(to: file, atomically: true, encoding: .utf8)
        } catch {
            call.reject("The phone has no room for the backup")
            return
        }
        DispatchQueue.main.async {
            guard self.saving == nil, let screen = self.bridge?.viewController else {
                call.reject("The file could not be saved now")
                return
            }
            self.saving = call
            let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
            picker.delegate = self
            screen.present(picker, animated: true)
        }
    }

    private func finishSaving(_ saved: Bool) {
        // The file itself is in the temporary folder, which iOS empties.
        saving?.resolve(["saved": saved])
        saving = nil
    }

    // MARK: - Vibration

    /// The same list as navigator.vibrate: how long to buzz, how long to pause, and so on, in milliseconds.
    @objc func buzz(_ call: CAPPluginCall) {
        let pattern = (call.getArray("pattern") ?? []).prefix(9).compactMap { ($0 as? NSNumber)?.intValue }
        DispatchQueue.main.async {
            var wait = 0
            for (index, length) in pattern.enumerated() {
                let time = min(max(length, 0), 1000)
                if index % 2 == 0 {
                    let style: UIImpactFeedbackGenerator.FeedbackStyle = time >= 60 ? .heavy : time >= 25 ? .medium : .light
                    DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(wait)) {
                        UIImpactFeedbackGenerator(style: style).impactOccurred()
                    }
                }
                wait += time
            }
        }
        call.resolve()
    }

    // MARK: - QR codes

    /// Opens the camera. Resolves with the code's text, or with no text when the player closes it.
    @objc func scanCode(_ call: CAPPluginCall) {
        AVCaptureDevice.requestAccess(for: .video) { allowed in
            DispatchQueue.main.async {
                guard allowed else {
                    call.reject("The camera is not allowed", "DENIED")
                    return
                }
                guard let screen = self.bridge?.viewController, let scanner = ScannerViewController.make() else {
                    call.reject("The camera could not start", "NO_CAMERA")
                    return
                }
                scanner.onDone = { text in
                    if let text = text {
                        call.resolve(["text": text])
                    } else {
                        call.resolve()
                    }
                }
                scanner.modalPresentationStyle = .fullScreen
                screen.present(scanner, animated: true)
            }
        }
    }
}

extension NearbyPlugin: UIDocumentPickerDelegate {

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finishSaving(!urls.isEmpty)
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finishSaving(false)
    }
}
