# WANCOM Customer App (Expo / React Native)

Customer-facing mobile portal. Branding follows WANCOM (teal/green + navy).
Customers never see internal system names — only package, status, bills, support, etc.

## Stack

- Expo SDK + **expo-dev-client** (USB install; not Expo Go)
- TypeScript
- Zustand (tabs / theme / navigation)
- TanStack Query (API cache)
- Axios → Customer microservice

## Screens / tabs

| Bottom tab | Content |
|---|---|
| Home | Package card, Upgrade, Payment, status |
| Speed | Live speed test |
| Add-ons | OTT / Static IP / VoIP |
| Complaint | Tickets + callback |
| More | Activity, Bill, NAS, ONU, Password, Profile, WhatsApp, theme, Sign out |

Also: splash, login, forgot password, forgot username, reset password.

## Run (USB Android)

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=$HOME/Library/Android/sdk
export PATH="$JAVA_HOME/bin:$PATH"

# API must be running on :3000
adb reverse tcp:3000 tcp:3000

cd ~/Desktop/ISP-Customer-Code/customer-app
npx expo start --dev-client
# First time native install:
# npx expo run:android
```

`.env`:

```
EXPO_PUBLIC_API_URL=http://localhost:3000
```

(`adb reverse` makes `localhost:3000` on the phone reach the Mac API.)

## Accounts

Use a subscriber account created through the WANCOM signup or staff workflow.

## Notes

- Pay Bill shows **0** while status is **Active** (no outstanding stub).
- NAS/ONU Offline until real PPPoE session exists.
- Activity usage stays empty until network accounting is connected.
