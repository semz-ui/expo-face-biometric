# Attendance (face check)

React Native (Expo) app for clocking in and out. An employee logs in, and the app checks their face against their attendance photo before it records a clock-in or clock-out with the taxit HR API. The face check runs **on the device**: photos are not uploaded.

## Attendance flow

1. **Log in**: `POST /auth/login` with email and password. The `data.token` from the response is kept in the device keychain (`expo-secure-store`).
2. **Profile**: `GET /auth/profile` gives the employee id (`data.employee._id`), the active company (`data.company_id`) and the attendance photo (`data.attendance_image_url`). Only these fields are read; the response also holds bank details and is never logged or stored.
3. **Reference face**: the attendance photo is downloaded and turned into a face embedding, which is kept in memory only.
4. **Clock in / Clock out**: the live face check (below) must pass, including the blink. There is no manual shutter. The face must match the reference on **two captures in a row** (two blinks). 3 failed tries within 30 minutes lock face checks for that employee for 30 minutes. The count is kept on the device (`src/face/attempts.ts`), so leaving the screen or restarting the app doesn't reset it.
5. **Record**: only on a match, `POST /attendance/clock-employee?company_id=…` with `{ employee_id, type: "clock-in" | "clock-out", latitude, longitude, accuracy }`.

API settings are in `src/api/config.ts`. Field names from the API are mapped in one place, `src/api/types.ts`.

**Limitation:** the face check runs on the phone, and the server accepts any `clock-employee` call with a valid token. Someone with an employee's password could call the API directly and skip the face check. Real enforcement needs server-side face verification.

## How it works

1. **Live guidance**: `react-native-vision-camera` with `react-native-vision-camera-face-detector` (Google ML Kit) watches the front camera. The screen draws the face box and tells you to move closer, centre your face, look straight ahead and so on (`src/face/live/`).
2. **Blink check and auto-capture**: once one face has been steady in the oval for about 0.4 s, you're asked to blink. When the eyes go open → closed → open on the same tracked face, the photo is taken automatically.
3. **Normalize**: `expo-image-manipulator` re-encodes the photo upright, at most 1080px wide.
4. **Detect**: one face and its eye positions are found in the full-resolution photo. iOS uses Apple Vision (`modules/vision-face-detection`); Android uses Google ML Kit (`@react-native-ml-kit/face-detection`).
5. **Align**: the photo is rotated so the eyes are level and cropped from the eye positions to the standard 112×112 face template, so Android and iOS crop the same way (`src/face/preprocess.ts`). If no eyes are found it falls back to the face box.
6. **Embed**: MobileFaceNet (`assets/models/mobilefacenet.tflite`, run with `react-native-fast-tflite`) turns each face into a 192-number vector. Both faces go through in a single batch.
7. **Compare**: the cosine similarity of the two vectors is compared with `MATCH_THRESHOLD` (0.70) in `src/face/compare.ts`. The model's reference code uses 0.6, but a relative passed at that level.

## Run it

Native modules are involved, so **Expo Go won't work**. You need a development build:

```bash
npm install
npx expo run:ios --device      # real iPhone (the simulator has no camera)
npx expo run:android --device  # real Android phone
```

The iOS simulator build fails to link on Apple Silicon Macs: the live face detector uses Google ML Kit, which ships no arm64 simulator slice. It doesn't matter, because the simulator has no camera: use a real phone. The Android emulator's front camera shows a virtual scene, so real testing also needs a phone.

Or build it in the cloud with `npx eas-cli@latest build --profile development`.

## Tuning

Live guidance thresholds (face size, centring, head angles) are in `LIVE_THRESHOLDS` in `src/face/live/quality.ts`; blink thresholds and timeouts are in `BLINK` in `src/face/live/liveness.ts`.


In development builds each face check shows its score under the camera and logs `[attendance] similarity …` to the Metro console. Release builds never show it. Check several employees against their own photo, and other people (including relatives) against someone else's photo, about 5 times each. Then set `MATCH_THRESHOLD` at least 0.05 above the highest score from the second group, as long as employees' own scores stay above it:
- Raise it if other people pass as you.
- Lower it if you're rejected too often.

## Limitations

- **Only a basic liveness check.** The blink check stops a printed photo, but a video of you played on a screen, or a good mask, can still pass. Don't use this as real security without proper anti-spoofing.
- Strong lighting changes, big head turns, sunglasses and masks all lower the score.
- MobileFaceNet is a small model. It can't reliably tell identical twins or very similar siblings apart.
- The check runs only in the app. The server accepts any `clock-employee` call with a valid token.

## Credits

The MobileFaceNet model is from [syaringan357/Android-MobileFaceNet-MTCNN-FaceAntiSpoofing](https://github.com/syaringan357/Android-MobileFaceNet-MTCNN-FaceAntiSpoofing) (MIT).
# expo-face-biometric
