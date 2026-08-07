import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:belden_resident/l10n/generated/app_localizations.dart';
import 'package:belden_resident/screens/login_screen.dart';
import 'package:belden_resident/services/auth_service.dart';

void main() {
  testWidgets('LoginScreen shows OTP mode by default with mobile number field', (tester) async {
    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => AuthService(),
        child: const MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: LoginScreen(),
        ),
      ),
    );

    final t = await AppLocalizations.delegate.load(const Locale('en'));
    expect(find.text(t.appName), findsOneWidget);
    expect(find.text(t.mobileNumber), findsOneWidget);
    expect(find.text(t.requestOtp), findsOneWidget);
  });

  testWidgets('Switching to password mode shows email/password fields', (tester) async {
    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => AuthService(),
        child: const MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: LoginScreen(),
        ),
      ),
    );

    final t = await AppLocalizations.delegate.load(const Locale('en'));
    await tester.tap(find.text(t.signInWithPassword));
    await tester.pumpAndSettle();

    expect(find.text(t.email), findsOneWidget);
    expect(find.text(t.password), findsOneWidget);
  });
}
