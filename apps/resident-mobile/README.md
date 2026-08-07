# Belden Resident Mobile App (Flutter)

Implements journey J1 from [docs/architecture/04-roles-and-journeys.md](../../docs/architecture/04-roles-and-journeys.md):
sign in (OTP or password), view/track maintenance requests, create a new request. Full
request creation wiring lands with the Maintenance Requests backend module (Phase 3 —
see [docs/operations/sprint-plan.md](../../docs/operations/sprint-plan.md)); this app
currently ships the authenticated shell, routing, and localization foundation.

## ⚠️ Environment note

This container does not have the Flutter SDK installed, so the code in `lib/` has been
written and reviewed carefully but **could not be run through `flutter analyze` /
`flutter test` / `flutter build`** in this session — unlike every other module in this
repo, which was built and verified against a real toolchain. Run the verification step
below before relying on this app.

## One-time setup (adds native platform folders)

This repo ships the Dart application layer only. Generate the standard `android/`,
`ios/` platform projects once, from a machine with the Flutter SDK installed:

```bash
cd apps/resident-mobile
flutter create --org com.belden --project-name belden_resident --platforms=android,ios .
flutter pub get   # also runs `flutter gen-l10n` (generate: true in pubspec.yaml)
```

`flutter create` will not overwrite `lib/`, `pubspec.yaml`, `l10n.yaml`, or `test/` —
only the platform scaffolding is added.

## Verify

```bash
flutter analyze
flutter test
flutter run   # requires an emulator/simulator or connected device
```

## Configuration

The API base URL defaults to `http://10.0.2.2:3000/api/v1` (Android emulator's alias
for the host machine's localhost). Override for iOS simulator / device / staging:

```bash
flutter run --dart-define=API_BASE_URL=http://localhost:3000/api/v1
```

## Structure

```
lib/
├── main.dart              # entry point, restores session, wires Provider
├── app.dart                # MaterialApp.router + go_router auth-aware redirects
├── models/                 # Principal, etc.
├── services/
│   ├── api_client.dart      # http wrapper — mirrors packages/api-client's contract
│   ├── auth_service.dart     # login/OTP/logout, session state (ChangeNotifier)
│   └── token_storage.dart     # flutter_secure_storage-backed token persistence
├── screens/
│   ├── login_screen.dart      # OTP (primary) + password (secondary) sign-in
│   ├── requests_screen.dart    # authenticated landing / "my requests" (Phase 3 wiring pending)
│   └── new_request_screen.dart  # request-creation form (Phase 3 wiring pending)
└── l10n/                    # ARB source files (ar/en); generated/ is gitignored, built by flutter pub get
```
