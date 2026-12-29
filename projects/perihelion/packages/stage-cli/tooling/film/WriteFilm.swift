import AVFoundation
import CoreGraphics
import Foundation
import ImageIO

/// Why no film was written, in words that name the file.
struct FilmRefusal: Error {
    let message: String
}

/// Ends the program with 1 and the reason on standard error, where the command line reads it.
func refuse(_ message: String) -> Never {
    FileHandle.standardError.write(Data("\(message)\n".utf8))
    exit(1)
}

/// The picture of a frame's file.
func picture(_ file: String) throws -> CGImage {
    guard let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: file) as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
        throw FilmRefusal(message: "\(file) could not be read as an image")
    }

    return image
}

/// Draws a picture into a buffer the encoder takes, a pixel to a pixel, in sRGB as the capture wrote it.
func draw(_ image: CGImage, into buffer: CVPixelBuffer) throws {
    CVPixelBufferLockBaseAddress(buffer, [])

    defer {
        CVPixelBufferUnlockBaseAddress(buffer, [])
    }

    let height = CVPixelBufferGetHeight(buffer)

    guard
        let context = CGContext(
            data: CVPixelBufferGetBaseAddress(buffer),
            width: CVPixelBufferGetWidth(buffer),
            height: height,
            bitsPerComponent: 8,
            bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
            space: CGColorSpace(name: CGColorSpace.sRGB)!,
            bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
        )
    else {
        throw FilmRefusal(message: "a frame of the film could not be drawn")
    }

    // Quartz counts rows from the bottom, so an odd picture's last row, which H.264 has no place for, falls below.
    context.interpolationQuality = .none
    context.draw(image, in: CGRect(x: 0, y: height - image.height, width: image.width, height: image.height))
}

/// The settings of the film: H.264 in its high profile, which the Mac's players and every browser play, with a whole
/// picture at least once a second so that a player jumps to any moment at once, and the colours marked as sRGB's.
func filmSettings(width: Int, height: Int, frameRate: Int, bitRate: Int) -> [String: Any] {
    return [
        AVVideoCodecKey: AVVideoCodecType.h264,
        AVVideoWidthKey: width,
        AVVideoHeightKey: height,
        AVVideoColorPropertiesKey: [
            AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
            AVVideoTransferFunctionKey: AVVideoTransferFunction_IEC_sRGB,
            AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
        ],
        AVVideoCompressionPropertiesKey: [
            AVVideoAverageBitRateKey: bitRate,
            AVVideoExpectedSourceFrameRateKey: frameRate,
            AVVideoMaxKeyFrameIntervalKey: frameRate,
            AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        ],
    ]
}

/// Writes the frames into the film one after the other, each shown for one frame of the rate.
func writeFilm(to film: URL, frameRate: Int, bitRate: Int, frames: [String]) throws {
    let first = try picture(frames[0])
    let width = first.width / 2 * 2
    let height = first.height / 2 * 2

    // The index of the film stands before its pictures, so that a browser plays it while it loads.
    let writer = try AVAssetWriter(outputURL: film, fileType: .mp4)
    writer.shouldOptimizeForNetworkUse = true

    let input = AVAssetWriterInput(mediaType: .video, outputSettings: filmSettings(width: width, height: height, frameRate: frameRate, bitRate: bitRate))
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(
        assetWriterInput: input,
        sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: width,
            kCVPixelBufferHeightKey as String: height,
        ]
    )

    writer.add(input)

    guard writer.startWriting() else {
        throw writer.error ?? FilmRefusal(message: "the film could not be started")
    }

    writer.startSession(atSourceTime: .zero)

    for (index, file) in frames.enumerated() {
        try autoreleasepool {
            let image = try picture(file)

            guard image.width == first.width, image.height == first.height else {
                throw FilmRefusal(message: "\(file) is \(image.width) × \(image.height) and \(frames[0]) is \(first.width) × \(first.height): the frames of a film are of one size")
            }

            var made: CVPixelBuffer?

            guard let pool = adaptor.pixelBufferPool, CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made) == kCVReturnSuccess, let buffer = made else {
                throw writer.error ?? FilmRefusal(message: "\(file) found no room in memory")
            }

            try draw(image, into: buffer)

            while !input.isReadyForMoreMediaData, writer.status == .writing {
                Thread.sleep(forTimeInterval: 0.002)
            }

            guard adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(index), timescale: CMTimeScale(frameRate))) else {
                throw writer.error ?? FilmRefusal(message: "\(file) could not be added to the film")
            }
        }
    }

    input.markAsFinished()
    writer.endSession(atSourceTime: CMTime(value: CMTimeValue(frames.count), timescale: CMTimeScale(frameRate)))

    let finished = DispatchSemaphore(value: 0)

    writer.finishWriting {
        finished.signal()
    }

    finished.wait()

    if writer.status != .completed {
        throw writer.error ?? FilmRefusal(message: "the film could not be finished")
    }
}

let arguments = CommandLine.arguments.dropFirst()

guard arguments.count >= 4, let frameRate = Int(arguments[2]), let bitRate = Int(arguments[3]) else {
    refuse("usage: WriteFilm.swift <film>.mp4 <frames a second> <bits a second> <frame>.png …")
}

let film = URL(fileURLWithPath: arguments[1])

guard FileManager.default.fileExists(atPath: film.deletingLastPathComponent().path) else {
    refuse("the folder \(film.deletingLastPathComponent().path) does not exist")
}

do {
    // A film that is not whole would pass for one, so it is written aside, on the same disk, and put in place at the end.
    let aside = try FileManager.default.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: film, create: true)

    defer {
        try? FileManager.default.removeItem(at: aside)
    }

    let whole = aside.appendingPathComponent(film.lastPathComponent)

    try writeFilm(to: whole, frameRate: frameRate, bitRate: bitRate, frames: Array(arguments.dropFirst(3)))
    _ = try FileManager.default.replaceItemAt(film, withItemAt: whole)
} catch let refusal as FilmRefusal {
    refuse(refusal.message)
} catch {
    refuse(error.localizedDescription)
}
