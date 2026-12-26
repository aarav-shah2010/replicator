// Reads handwriting with the text recogniser built into macOS. A picture comes in on stdin, words go out as JSON.
// Nothing leaves the Mac.   Build: npm run helper
import Vision
import AppKit
let data = FileHandle.standardInput.readDataToEndOfFile()
guard let image = NSBitmapImageRep(data: data)?.cgImage else { print("[]"); exit(0) }
let ask = VNRecognizeTextRequest(); ask.recognitionLevel = .accurate; ask.usesLanguageCorrection = true; ask.minimumTextHeight = 0.012
ask.customWords = ["mute", "volume", "seek", "bass", "treble", "tempo", "reset", "minutes", "loop"]
try? VNImageRequestHandler(cgImage: image).perform([ask])
let out = (ask.results ?? []).compactMap { r -> [String: Any]? in guard let t = r.topCandidates(1).first else { return nil }; let b = r.boundingBox
  return ["text": t.string, "sure": t.confidence, "x": b.minX, "y": 1 - b.maxY, "w": b.width, "h": b.height] }
FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: out))
