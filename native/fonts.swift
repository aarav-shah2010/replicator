// Test material only: draws characters in handwriting fonts that come with macOS, as raw bitmaps on stdout.
//   swift native/fonts.swift "ABC123" > glyphs.json
import AppKit
let fonts = ["BradleyHandITCTT-Bold", "ChalkboardSE-Regular", "Chalkduster", "Noteworthy-Light", "MarkerFelt-Thin", "ComicSansMS", "Chalkboard"], n = 96
var out: [[String: Any]] = []
for name in fonts { guard let font = NSFont(name: name, size: 60) else { FileHandle.standardError.write("missing \(name)\n".data(using: .utf8)!); continue }
  for ch in CommandLine.arguments[1] {
    var px = [UInt8](repeating: 255, count: n * n)
    let ctx = CGContext(data: &px, width: n, height: n, bitsPerComponent: 8, bytesPerRow: n, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
    NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
    NSAttributedString(string: String(ch), attributes: [.font: font, .foregroundColor: NSColor.black]).draw(at: NSPoint(x: 18, y: 12))
    out.append(["font": name, "char": String(ch), "w": n, "bits": Data(px.map { $0 < 128 ? 1 : 0 }).base64EncodedString()])
  } }
FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: out))
