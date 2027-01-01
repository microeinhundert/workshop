import AVFoundation
import CoreGraphics
import Foundation
import ScreenCaptureKit

/// Writes a line on standard error, where the person who records reads it.
func say(_ message: String) {
    FileHandle.standardError.write(Data("\(message)\n".utf8))
}

/// Ends the program with 1 and the reason.
func refuse(_ message: String) -> Never {
    say(message)
    exit(1)
}

/// Hears how the recording goes: says when it has begun, tells who waits that the file is whole, and ends the program
/// where the recording breaks off, as where the stage is closed.
final class Recorder: NSObject, SCRecordingOutputDelegate, SCStreamDelegate, @unchecked Sendable {
    let finished: AsyncStream<Void>
    private let finish: AsyncStream<Void>.Continuation
    private let seconds: Int

    init(seconds: Int) {
        (finished, finish) = AsyncStream.makeStream()
        self.seconds = seconds
    }

    func recordingOutputDidStartRecording(_: SCRecordingOutput) {
        say("recording for \(seconds) s: wait three seconds, then start the Show")
    }

    func recordingOutputDidFinishRecording(_: SCRecordingOutput) {
        finish.yield()
    }

    func recordingOutput(_: SCRecordingOutput, didFailWithError error: any Error) {
        refuse("the recording failed: \(error.localizedDescription)")
    }

    func stream(_: SCStream, didStopWithError error: any Error) {
        refuse("the recording was stopped: \(error.localizedDescription)")
    }
}

/// The window the stage plays in: the largest one of the engine that runs. An open editor goes by the same name, so with
/// two of them nothing says which one plays.
func stageWindow() async throws -> SCWindow {
    let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)

    let windows = content.windows.filter { window in
        window.owningApplication?.applicationName.hasPrefix("UnrealEditor") == true
    }

    guard Set(windows.compactMap { $0.owningApplication?.processID }).count < 2 else {
        refuse("more than one engine has a window open: close the editor, or the other stage")
    }

    guard let largest = windows.max(by: { $0.frame.width * $0.frame.height < $1.frame.width * $1.frame.height }) else {
        refuse("no window of the stage is open: start it with unreal:game first")
    }

    return largest
}

/// What is recorded: the window, small since only its brightness is read, as often as the screen shows it, and the sound
/// of its program. The system writes a frame only where the picture changed.
func configuration(of window: SCWindow) -> SCStreamConfiguration {
    let configuration = SCStreamConfiguration()

    configuration.width = 640
    configuration.height = Int(640 * window.frame.height / window.frame.width) / 2 * 2
    configuration.minimumFrameInterval = CMTime(value: 1, timescale: 120)
    configuration.showsCursor = false
    configuration.capturesAudio = true

    return configuration
}

let arguments = CommandLine.arguments.dropFirst()

guard arguments.count == 2, let file = arguments.first, let seconds = Int(arguments[2]) else {
    refuse("usage: RecordStage.swift <recording>.mov <seconds>")
}

// Without a word to the window server first, a program with no window of its own is ended by the capture.
_ = CGMainDisplayID()

guard CGPreflightScreenCaptureAccess() || CGRequestScreenCaptureAccess() else {
    refuse("this terminal may not record the screen: allow it in System Settings, Privacy & Security, Screen & System Audio Recording, then open it again")
}

/// Records the stage's window and its sound into a file for some seconds.
func record(into file: URL, for seconds: Int) async throws {
    let window = try await stageWindow()
    let recorder = Recorder(seconds: seconds)
    let stream = SCStream(filter: SCContentFilter(desktopIndependentWindow: window), configuration: configuration(of: window), delegate: recorder)
    let output = SCRecordingOutputConfiguration()

    output.outputURL = file
    output.outputFileType = .mov

    try stream.addRecordingOutput(SCRecordingOutput(configuration: output, delegate: recorder))
    try await stream.startCapture()
    try await Task.sleep(for: .seconds(seconds))
    try await stream.stopCapture()

    // The file is whole only once its last frame is written.
    for await _ in recorder.finished {
        return
    }
}

do {
    try await record(into: URL(fileURLWithPath: file), for: seconds)
} catch {
    refuse("the stage was not recorded: \(error.localizedDescription)")
}
