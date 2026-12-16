import CoreML
import ExpoModulesCore
import ImageIO
import Vision

public final class VisionFaceDetectionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VisionFaceDetection")

    // Runs on a background queue, so Vision never blocks the JS or UI thread.
    AsyncFunction("detectFaces") { (uri: String) -> [String: Any] in
      let image = try loadImage(uri)
      let request = VNDetectFaceLandmarksRequest()
      useCpuOnSimulator(request)

      let handler = VNImageRequestHandler(cgImage: image.cgImage, orientation: image.orientation, options: [:])
      do {
        try handler.perform([request])
      } catch {
        throw VisionRequestFailedException(error.localizedDescription)
      }

      let size = image.uprightSize
      let faces = (request.results ?? []).map { describe($0, in: size) }
      return ["width": size.width, "height": size.height, "faces": faces]
    }
  }
}

// MARK: - Image loading

private struct LoadedImage {
  let cgImage: CGImage
  let orientation: CGImagePropertyOrientation

  /// Pixel size after the EXIF orientation is applied: the space Vision's coordinates refer to.
  var uprightSize: CGSize {
    let w = CGFloat(cgImage.width)
    let h = CGFloat(cgImage.height)
    switch orientation {
    case .left, .leftMirrored, .right, .rightMirrored: return CGSize(width: h, height: w)
    default: return CGSize(width: w, height: h)
    }
  }
}

private func loadImage(_ uri: String) throws -> LoadedImage {
  let url = URL(string: uri).flatMap { $0.scheme == nil ? nil : $0 } ?? URL(fileURLWithPath: uri)
  guard
    let source = CGImageSourceCreateWithURL(url as CFURL, nil),
    let cgImage = CGImageSourceCreateImageAtIndex(source, 0, nil)
  else {
    throw ImageLoadFailedException(uri)
  }
  let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
  let raw = (props?[kCGImagePropertyOrientation] as? UInt32) ?? 1
  return LoadedImage(cgImage: cgImage, orientation: CGImagePropertyOrientation(rawValue: raw) ?? .up)
}

// MARK: - Result conversion

/// Converts a Vision observation (normalized, origin bottom-left) to pixels with origin top-left.
private func describe(_ face: VNFaceObservation, in size: CGSize) -> [String: Any] {
  let box = face.boundingBox
  var result: [String: Any] = [
    "frame": [
      "left": box.minX * size.width,
      "top": (1 - box.maxY) * size.height,
      "width": box.width * size.width,
      "height": box.height * size.height,
    ],
    "confidence": face.confidence,
  ]

  if let landmarks = face.landmarks {
    let eyes = [
      center(landmarks.leftPupil, fallback: landmarks.leftEye, in: size),
      center(landmarks.rightPupil, fallback: landmarks.rightEye, in: size),
    ].compactMap { $0 }.sorted { $0.x < $1.x }

    if eyes.count == 2 {
      result["leftEye"] = ["x": eyes[0].x, "y": eyes[0].y]
      result["rightEye"] = ["x": eyes[1].x, "y": eyes[1].y]
    }
  }
  return result
}

/// Average of a landmark region's points, in top-left pixel coordinates.
private func center(_ region: VNFaceLandmarkRegion2D?, fallback: VNFaceLandmarkRegion2D?, in size: CGSize) -> CGPoint? {
  guard let region = region ?? fallback, region.pointCount > 0 else { return nil }
  let points = region.pointsInImage(imageSize: size)
  let sum = points.reduce(CGPoint.zero) { CGPoint(x: $0.x + $1.x, y: $0.y + $1.y) }
  let n = CGFloat(points.count)
  return CGPoint(x: sum.x / n, y: size.height - sum.y / n)
}

// MARK: - Simulator

/// The Simulator has no Neural Engine; Vision requests can fail there unless they run on the CPU.
private func useCpuOnSimulator(_ request: VNRequest) {
  #if targetEnvironment(simulator)
  if #available(iOS 17.0, *) {
    let cpu = MLComputeDevice.allComputeDevices.first {
      if case .cpu = $0 { return true }
      return false
    }
    if let cpu, let stages = try? request.supportedComputeStageDevices.keys {
      for stage in stages { request.setComputeDevice(cpu, for: stage) }
    }
  } else {
    request.usesCPUOnly = true
  }
  #endif
}

// MARK: - Exceptions

internal final class ImageLoadFailedException: GenericException<String> {
  override var reason: String {
    "Could not read an image at '\(param)'"
  }
}

internal final class VisionRequestFailedException: GenericException<String> {
  override var reason: String {
    "Face detection failed: \(param)"
  }
}
