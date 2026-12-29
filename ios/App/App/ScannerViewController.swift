import AVFoundation
import UIKit

/// A full-screen camera that closes by itself when it sees a QR code.
final class ScannerViewController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {

    /// Called once, after the camera has closed: the code's text, or nil when the player pressed Cancel.
    var onDone: ((String?) -> Void)?

    private let session: AVCaptureSession
    private let preview: AVCaptureVideoPreviewLayer
    private let work = DispatchQueue(label: "rift-camera")
    private var finished = false

    /// nil when this device has no camera that can be used.
    static func make() -> ScannerViewController? {
        let session = AVCaptureSession()
        let output = AVCaptureMetadataOutput()
        guard let camera = AVCaptureDevice.default(for: .video),
              let input = try? AVCaptureDeviceInput(device: camera),
              session.canAddInput(input), session.canAddOutput(output) else { return nil }
        session.addInput(input)
        session.addOutput(output)
        guard output.availableMetadataObjectTypes.contains(.qr) else { return nil }
        output.metadataObjectTypes = [.qr]
        let scanner = ScannerViewController(session: session)
        output.setMetadataObjectsDelegate(scanner, queue: .main)
        return scanner
    }

    private init(session: AVCaptureSession) {
        self.session = session
        preview = AVCaptureVideoPreviewLayer(session: session)
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("Made in code only")
    }

    // The picture is not turned with the phone, so the screen stays upright.
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { return .portrait }
    override var preferredStatusBarStyle: UIStatusBarStyle { return .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        preview.videoGravity = .resizeAspectFill
        view.layer.addSublayer(preview)

        let hint = UILabel()
        hint.text = "Point the camera at the team’s QR code"
        hint.textColor = .white
        hint.font = .preferredFont(forTextStyle: .headline)
        hint.textAlignment = .center
        hint.numberOfLines = 0

        let cancel = UIButton(type: .system)
        cancel.setTitle("Cancel", for: .normal)
        cancel.setTitleColor(.white, for: .normal)
        cancel.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        cancel.backgroundColor = UIColor(white: 0, alpha: 0.6)
        cancel.layer.cornerRadius = 12
        cancel.addTarget(self, action: #selector(cancelled), for: .touchUpInside)

        for item in [hint, cancel] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            hint.topAnchor.constraint(equalTo: safe.topAnchor, constant: 24),
            hint.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 24),
            hint.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -24),
            cancel.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -24),
            cancel.centerXAnchor.constraint(equalTo: safe.centerXAnchor),
            cancel.widthAnchor.constraint(equalToConstant: 160),
            cancel.heightAnchor.constraint(equalToConstant: 48)
        ])
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        preview.frame = view.bounds
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        let session = self.session
        work.async { session.startRunning() }
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection) {
        for case let code as AVMetadataMachineReadableCodeObject in objects {
            if let text = code.stringValue { return finish(text) }
        }
    }

    @objc private func cancelled() { finish(nil) }

    private func finish(_ text: String?) {
        if finished { return }
        finished = true
        let session = self.session
        work.async { session.stopRunning() }
        dismiss(animated: true) { self.onDone?(text) }
    }
}
