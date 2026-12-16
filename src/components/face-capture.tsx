import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Camera, useCameraDevice, useCameraPermission, usePhotoOutput, type CameraRef } from 'react-native-vision-camera';

import { Button, Centered, palette, ui } from '@/components/ui-kit';
import type { Hint } from '@/face/live/quality';
import type { Rect } from '@/face/live/types';
import { useLiveFace, type LivePhase } from '@/face/live/useLiveFace';

const HINTS: Record<Hint, string> = {
  ok: 'Hold still…',
  noFace: 'Put your face inside the oval',
  multipleFaces: 'Only one person, please',
  tooFar: 'Move closer',
  tooClose: 'Move back a little',
  offCentre: 'Centre your face in the oval',
  turned: 'Look straight at the camera',
  tilted: 'Keep your head level',
};

function hintText(phase: LivePhase, hint: Hint) {
  if (phase === 'blink') return 'Now blink once';
  if (phase === 'capture') return 'Hold still…';
  return HINTS[hint];
}

function logLiveError(error: Error) {
  console.warn('[face-live]', error);
}

/** The oval guide, in preview coordinates: 62% of the width, 18% from the top. */
function guideFor(width: number, height: number): Rect {
  const w = width * 0.62;
  const h = w / 0.78;
  return { x: (width - w) / 2, y: height * 0.18, width: w, height: h };
}

type Props = {
  /** Run the camera and live detection. Turn off while showing results. */
  active: boolean;
  /**
   * Called with a file:// URI once one face passed the blink check and was photographed.
   * The camera pauses until this resolves, then guidance restarts.
   */
  onCaptured: (uri: string) => Promise<void>;
  /** Shown in the hint pill while onCaptured runs. */
  busyText?: string;
};

/** Front camera with live guidance, a blink check, and auto-capture. There is no manual shutter. */
export function FaceCapture({ active, onCaptured, busyText = 'Checking…' }: Props) {
  const permission = useCameraPermission();
  const device = useCameraDevice('front');
  const photoOutput = usePhotoOutput({ quality: 0.9 });
  const camera = useRef<CameraRef | null>(null);
  const guideRef = useRef<Rect | null>(null);
  const [guide, setGuide] = useState<Rect | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const capturing = useRef(false);

  const cameraActive = active && !busy;
  const { output, phase, hint, faceRect, restart } = useLiveFace({
    cameraRef: camera,
    guideRef,
    enabled: cameraActive,
    onError: logLiveError,
    onBlinkPassed: () => capture(),
  });

  const onCameraLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    guideRef.current = guideFor(width, height);
    setGuide(guideRef.current);
  }, []);

  async function capture() {
    if (capturing.current || busy || !active) return;
    capturing.current = true;
    setError(null);
    try {
      // Keep the camera running until the photo is taken: `busy` switches it off.
      const photo = await photoOutput.capturePhotoToFile({}, {});
      setBusy(true);
      const uri = photo.filePath.startsWith('file://') ? photo.filePath : `file://${photo.filePath}`;
      await onCaptured(uri);
    } catch (e) {
      console.error(e);
      setError('Could not take the photo. Try again.');
    } finally {
      capturing.current = false;
      restart();
      setBusy(false);
    }
  }

  if (!permission.hasPermission) {
    return (
      <Centered>
        <Text style={ui.body}>
          {permission.canRequestPermission
            ? 'The app needs the camera to check your face.'
            : 'Camera access is off. Turn it on for this app in Settings.'}
        </Text>
        {permission.canRequestPermission && <Button label="Allow camera" onPress={permission.requestPermission} />}
      </Centered>
    );
  }

  if (!device) {
    return (
      <View style={styles.cameraWrap}>
        <ActivityIndicator style={StyleSheet.absoluteFill} color="#fff" />
      </View>
    );
  }

  return (
    <>
      <View style={styles.cameraWrap} onLayout={onCameraLayout}>
        <Camera
          ref={camera}
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={cameraActive}
          outputs={[photoOutput, output]}
          resizeMode="cover"
        />
        {guide && (
          <View
            pointerEvents="none"
            style={[
              styles.faceGuide,
              { left: guide.x, top: guide.y, width: guide.width, height: guide.height },
              (hint === 'ok' || phase !== 'align') && styles.faceGuideOk,
            ]}
          />
        )}
        {faceRect && !busy && (
          <View
            pointerEvents="none"
            style={[styles.faceBox, { left: faceRect.x, top: faceRect.y, width: faceRect.width, height: faceRect.height }]}
          />
        )}
        <View pointerEvents="none" style={styles.hintPill}>
          {busy && <ActivityIndicator color="#fff" />}
          <Text style={styles.hintText}>{busy ? busyText : hintText(phase, hint)}</Text>
        </View>
      </View>
      {error && <Text style={ui.error}>{error}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  cameraWrap: { flex: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: '#000' },
  faceGuide: { position: 'absolute', borderRadius: 999, borderWidth: 3, borderColor: 'rgba(255,255,255,0.7)' },
  faceGuideOk: { borderColor: palette.success },
  faceBox: { position: 'absolute', borderWidth: 2, borderColor: '#fbbf24', borderRadius: 8 },
  hintPill: {
    position: 'absolute',
    bottom: 16,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  hintText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
