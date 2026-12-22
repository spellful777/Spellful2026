# Spellful on Google Play

The Android client bundles the release branch and uses https://spellful.com for account and community services. The package is `com.spellful.app`, version 1.0 (2), targeting Android 16. A new Play listing must use the same package name.

## Build and test

Use Java 21, Android SDK platform 36, Node 22 and Python 3 with Pillow. Run `npm ci`, `npx vite build`, and `npx cap sync android`. In `android`, run `./gradlew :app:bundleRelease :app:assembleDebug`. The release AAB is unsigned. Sign it with the owner's Google Play upload key, then validate its signature before the first upload. Keep that key and its backup in owner-controlled secure storage. The debug APK is for device testing. The GitHub workflow also captures the fully rendered guest home, Academy and tarot on an Android emulator.

## Plus configuration

Create a subscription with product ID `com.spellful.plus.monthly` and one monthly auto-renewing base plan named `monthly`. Confirm pricing and sales regions in Play Console. Enable the Google Play Android Developer API and grant the backend service account app-level access to read purchases and acknowledge subscriptions. Configure the Linux server with `GOOGLE_PLAY_CLIENT_EMAIL` and `GOOGLE_PLAY_PRIVATE_KEY` in private server settings. Do not put them in a client build.

Connect Play real-time developer notifications to a Pub/Sub topic. Configure an authenticated push subscription to `https://spellful.com/api/plus/google-notify`. Set `GOOGLE_PLAY_PUSH_EMAIL` to its push service-account email and `GOOGLE_PLAY_PUSH_AUDIENCE` to its exact OIDC audience. Send a Play test notification and confirm HTTP 204. Set `GOOGLE_PLAY_TEST_USER_IDS` only for dedicated Spellful billing test accounts. Google license testers are configured separately in Play Console.

Deploy the matching backend to Linux before distributing the bundle. Verify a license-test purchase, acknowledgment, restore on a second installation, pending payment, renewal, cancellation, hold, and revocation. Verify sign-in, account deletion, and media on a physical Android device. Use the public listing copy after validating the production features, support at https://spellful.com/about#support, privacy at https://spellful.com/privacy and the web deletion instructions at https://spellful.com/privacy#delete-account. Complete the account access, Data safety, target audience, content rating and social-app child safety declarations using the deployed app and its actual service providers.
