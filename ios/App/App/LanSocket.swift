import Darwin
import Foundation

/// Small UDP packets between phones on the same Wi-Fi (or on one phone's hotspot). The same port and packets as the Android app.
///
/// iOS only lets an app send to a whole network at once with a permission Apple grants to paid developer accounts. Without it those
/// packets are refused, so `sweep` finds the other phones instead: it sends one tiny packet to each address on the network. A phone
/// that hears it answers straight to this one, and from then on both talk directly. That only needs the "Local Network" permission.
final class LanSocket {

    enum Failure: Error {
        case notStarted, noWifi, notAllowed, system(Int32)

        var code: String {
            switch self {
            case .notAllowed: return "LOCAL_NETWORK"
            case .noWifi: return "NO_WIFI"
            default: return "FAILED"
            }
        }

        var text: String {
            switch self {
            case .notStarted: return "Not started"
            case .noWifi: return "No Wi-Fi"
            case .notAllowed: return "Local Network is not allowed"
            case .system(let number): return String(cString: strerror(number))
            }
        }
    }

    private struct Network {
        let own: UInt32
        let mask: UInt32
        var broadcast: UInt32 { return own | ~mask }
    }

    private static let port: UInt16 = 47777
    private static let maxPacket = 65535
    private static let addressSize = socklen_t(MemoryLayout<sockaddr_in>.size)

    /// Called with the sender's address and the text.
    var onPacket: ((String, String) -> Void)?

    // Everything below is only used on this queue.
    private let queue = DispatchQueue(label: "rift-nearby")
    private var fd: Int32 = -1
    private var source: DispatchSourceRead?
    private var wanted = false
    private var refused = false
    private var sweeping = false

    // MARK: - Starting and stopping

    func start(_ done: @escaping (Failure?) -> Void) {
        queue.async {
            self.wanted = true
            done(self.openSocket())
        }
    }

    /// iOS takes sockets away from an app in the background, so it is closed there and opened again afterwards.
    func pause() {
        queue.async { self.closeSocket() }
    }

    func resume() {
        queue.async {
            if self.wanted { _ = self.openSocket() }
        }
    }

    private func openSocket() -> Failure? {
        if fd >= 0 { return nil }
        let s = Darwin.socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        if s < 0 { return .system(errno) }
        setOption(s, SO_REUSEADDR, 1)
        setOption(s, SO_BROADCAST, 1)
        setOption(s, SO_NOSIGPIPE, 1)
        // The largest packet iOS sends is 9 KB unless the send buffer is larger; a team battle can need more.
        setOption(s, SO_SNDBUF, Int32(LanSocket.maxPacket))
        _ = fcntl(s, F_SETFL, O_NONBLOCK)

        var here = LanSocket.address(0)
        let bound = withUnsafePointer(to: &here) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                Darwin.bind(s, $0, LanSocket.addressSize)
            }
        }
        if bound != 0 {
            let problem = errno
            Darwin.close(s)
            return .system(problem)
        }

        let reader = DispatchSource.makeReadSource(fileDescriptor: s, queue: queue)
        reader.setEventHandler { [weak self] in self?.readPackets() }
        reader.setCancelHandler { Darwin.close(s) }
        fd = s
        source = reader
        reader.resume()
        return nil
    }

    private func closeSocket() {
        source?.cancel()
        source = nil
        fd = -1
    }

    private func setOption(_ s: Int32, _ name: Int32, _ value: Int32) {
        var value = value
        setsockopt(s, SOL_SOCKET, name, &value, socklen_t(MemoryLayout<Int32>.size))
    }

    // MARK: - Receiving

    private func readPackets() {
        var buffer = [UInt8](repeating: 0, count: LanSocket.maxPacket)
        // A few at a time, so sending gets its turn on a busy network.
        for _ in 0..<64 {
            if fd < 0 { return }
            let s = fd
            var from = sockaddr_in()
            var size = LanSocket.addressSize
            let count = withUnsafeMutablePointer(to: &from) { pointer in
                pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                    recvfrom(s, &buffer, LanSocket.maxPacket, 0, $0, &size)
                }
            }
            if count <= 0 { return }
            let text = String(decoding: buffer[0..<count], as: UTF8.self)
            onPacket?(String(cString: inet_ntoa(from.sin_addr)), text)
        }
    }

    // MARK: - Sending

    /// host "*" is every network this phone is on; anything else is one phone's address.
    func send(_ text: String, to host: String, _ done: @escaping (Failure?) -> Void) {
        queue.async {
            if self.fd < 0 { return done(.notStarted) }
            let data = Array(text.utf8)
            if host != "*" {
                var ip = in_addr()
                if inet_aton(host, &ip) == 0 { return done(.system(EINVAL)) }
                let problem = self.transmit(data, to: UInt32(bigEndian: ip.s_addr))
                return done(problem == 0 ? nil : .system(problem))
            }
            let networks = LanSocket.networks()
            if networks.isEmpty { return done(.noWifi) }
            var sent = false
            for network in networks where self.transmit(data, to: network.broadcast) == 0 { sent = true }
            // Refused is normal without Apple's permission; the sweep does the finding then. It also tells whether the player
            // turned Local Network off, in which case nothing gets out.
            done(!sent && self.refused ? .notAllowed : nil)
        }
    }

    /// One small packet to every address on this phone's networks, a few at a time.
    func sweep(_ text: String) {
        queue.async {
            if self.fd < 0 || self.sweeping { return }
            var targets: [UInt32] = []
            for network in LanSocket.networks() {
                // On a very large network only the 254 addresses around this phone are tried.
                let mask = network.mask | 0xFFFF_FF00
                let last = ~mask
                if last < 2 { continue }
                for number in 1..<last {
                    let ip = (network.own & mask) | number
                    if ip != network.own { targets.append(ip) }
                }
            }
            if targets.isEmpty { return }
            self.sweeping = true
            self.sweepNext(Array(text.utf8), targets, from: 0, blocked: 0)
        }
    }

    private func sweepNext(_ data: [UInt8], _ targets: [UInt32], from start: Int, blocked: Int) {
        var blocked = blocked
        let end = min(start + 32, targets.count)
        for index in start..<end where transmit(data, to: targets[index]) == EHOSTUNREACH { blocked += 1 }
        if end == targets.count || fd < 0 {
            sweeping = false
            // An address nobody has gives another error, or none. "No route" to all of them means iOS is stopping the app.
            if fd >= 0 { refused = blocked == targets.count }
            return
        }
        queue.asyncAfter(deadline: .now() + .milliseconds(30)) {
            self.sweepNext(data, targets, from: end, blocked: blocked)
        }
    }

    /// Returns 0, or the error number.
    private func transmit(_ data: [UInt8], to ip: UInt32) -> Int32 {
        let s = fd
        if s < 0 { return EBADF }
        var target = LanSocket.address(ip)
        let count = withUnsafePointer(to: &target) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                sendto(s, data, data.count, 0, $0, LanSocket.addressSize)
            }
        }
        return count < 0 ? errno : 0
    }

    // MARK: - Addresses (as plain numbers: 192.168.1.5 is 0xC0A80105)

    private static func address(_ ip: UInt32) -> sockaddr_in {
        var a = sockaddr_in()
        a.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        a.sin_family = sa_family_t(AF_INET)
        a.sin_port = port.bigEndian
        a.sin_addr = in_addr(s_addr: ip.bigEndian)
        return a
    }

    /// Wi-Fi ("en…") and this phone's own hotspot ("bridge…"). Mobile data and VPNs are left out.
    private static func networks() -> [Network] {
        var first: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&first) == 0 else { return [] }
        defer { freeifaddrs(first) }
        var list: [Network] = []
        var next = first
        while let entry = next {
            next = entry.pointee.ifa_next
            let flags = Int32(bitPattern: entry.pointee.ifa_flags)
            guard flags & IFF_UP != 0, flags & IFF_RUNNING != 0, flags & IFF_BROADCAST != 0, flags & IFF_LOOPBACK == 0,
                  let own = entry.pointee.ifa_addr, let mask = entry.pointee.ifa_netmask,
                  own.pointee.sa_family == sa_family_t(AF_INET) else { continue }
            let name = String(cString: entry.pointee.ifa_name)
            guard name.hasPrefix("en") || name.hasPrefix("bridge") else { continue }
            list.append(Network(own: number(own), mask: number(mask)))
        }
        return list
    }

    private static func number(_ address: UnsafeMutablePointer<sockaddr>) -> UInt32 {
        return address.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { UInt32(bigEndian: $0.pointee.sin_addr.s_addr) }
    }
}
