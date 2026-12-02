# USB debugging (Expo Go nahi)

Phone cable se Mac se judta hai. App native **dev client** install hoti hai. Debugger Metro + Chrome / VS Code se chalta hai.

Android Studio pehle se installed hai. Phone abhi `adb devices` mein nahi dikha — cable + USB debugging on karna zaroori hai.

---

## 1. Phone (Android)

1. Settings → About phone → **Build number** 7 dafa tap (Developer options)
2. Settings → Developer options:
   - **USB debugging** ON
   - **Install via USB** ON (Xiaomi/Infinix pe yeh bhi)
3. USB cable se Mac se jodo
4. Phone pe popup: **Allow USB debugging** → Allow (Always)

Check:

```bash
adb devices
```

`device` likha hona chahiye, `unauthorized` nahi.

Agar khali list ho: dusra cable (data wala), USB mode **File transfer / MTP**.

---

## 2. API reverse tunnel (USB pe localhost)

NestJS Mac pe `localhost:3000` hai. Phone USB se usi ko dekhe:

**Terminal 1** — API (pehle se)

```bash
cd /path/to/wancom-isp-platform/customer-service
npm run start:dev
```

**Terminal 2** — phone ke connected hone ke baad

```bash
adb reverse tcp:3000 tcp:3000
adb reverse --list
```

Iske baad phone `http://localhost:3000` Mac ki API hit karega. Wi‑Fi IP ki zaroorat nahi.

Cable nikalte hi reverse khatam; dubara `adb reverse` chalao.

---

## 3. Native app phone pe install + Metro

JDK **17** use karo (system pe Java 25/26 hone se CMake fail hota hai). Project mein `android/gradle.properties` pe JDK 17 already set hai.

**Pehli dafa / rebuild:**

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=$HOME/Library/Android/sdk
export PATH="$JAVA_HOME/bin:$PATH"

cd /path/to/wancom-isp-platform/customer-app
adb devices
adb reverse tcp:3000 tcp:3000
npx expo run:android
```

Yeh `android/` folder banata hai, debug APK phone pe lagata hai, Metro start karta hai.

Agli dafa (code change):

```bash
cd /path/to/wancom-isp-platform/customer-app
npx expo start --dev-client
```

Phone pe **customer-app** icon kholo — Expo Go nahi.

---

## 4. Debugger

Metro terminal mein:

| Key | Kaam |
|---|---|
| `j` | Chrome DevTools (breakpoints, `console.log`) |
| `r` | Reload |
| `m` | Dev menu |

Phone: shake → **Open Debugger**

VS Code: extension **React Native Tools** → Attach to packager `8081`.

Logs:

```bash
adb logcat *:S ReactNative:V ReactNativeJS:V
```

---

## 5. Login test

App: sign in with a subscriber created through WANCOM.
API: Terminal 1 mein `localhost:3000` chalni chahiye + `adb reverse` ho chuka ho.

---

## iPhone (optional)

Full **Xcode** App Store se (abhi sirf Command Line Tools hain). Cable, Developer Mode, Apple ID signing, phir:

```bash
cd /path/to/wancom-isp-platform/customer-app
npx expo run:ios --device
```

FYP ke liye Android USB pehle theek hai.

## New connection application

The sign-in screen opens the public WANCOM application in the Android browser.
For the local WANCOM lab, keep the portal, Admin API and Customer API running and
forward the portal and public API as well as the usual Expo and Customer API ports.

```bash
adb reverse tcp:35373 tcp:35373
adb reverse tcp:33301 tcp:33301
```

For a release build set `EXPO_PUBLIC_CONNECTIONS_URL` to the HTTPS WANCOM
application URL, for example `https://your-wancom-domain/apply`.
