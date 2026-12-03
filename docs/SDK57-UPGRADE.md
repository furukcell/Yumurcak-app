# Expo SDK 57 upgrade notes

## Current target
- Expo SDK: 57.0.34
- React Native: 0.86.3
- React: 19.2.3
- Android target SDK: 36
- Image picker: 57.0.22

## Compatibility notes
- `expo-dynamic-app-icon@1.2.0` is used for the institution-specific launcher icons configured in `app.json`.
- Expo Doctor's React Native Directory metadata flags this package as unmaintained and untested on the New Architecture. It is excluded from that metadata check only; this does not certify runtime compatibility.
- Keep the dynamic icon feature in the manual test matrix on both Android and iOS. If it fails, replace or remove the module before merging the SDK upgrade.

## Required validation before merge
1. Expo dependency check and Expo Doctor.
2. Android preview APK build.
3. iOS build.
4. Firebase authentication, Realtime Database, Storage and Crashlytics.
5. RevenueCat offerings, purchase, restore and entitlement refresh.
6. Gallery: single image, multiple images, video, cancel, permissions and background/return flow.
7. Dynamic launcher icon switch for each configured institution brand.
8. Video compression and upload on Android and iOS.
9. Test on Xiaomi, Redmi, Vivo and a Samsung device.

No production branch or store release should be changed until these checks pass.
