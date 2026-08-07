import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'l10n/generated/app_localizations.dart';
import 'screens/login_screen.dart';
import 'screens/new_request_screen.dart';
import 'screens/requests_screen.dart';
import 'services/auth_service.dart';

GoRouter _buildRouter(AuthService auth) {
  return GoRouter(
    initialLocation: '/login',
    refreshListenable: auth,
    redirect: (context, state) {
      final loggingIn = state.matchedLocation == '/login';
      if (!auth.isAuthenticated && !loggingIn) return '/login';
      if (auth.isAuthenticated && loggingIn) return '/requests';
      return null;
    },
    routes: [
      GoRoute(path: '/login', builder: (context, state) => const LoginScreen()),
      GoRoute(path: '/requests', builder: (context, state) => const RequestsScreen()),
      GoRoute(path: '/requests/new', builder: (context, state) => const NewRequestScreen()),
    ],
  );
}

class BeldenResidentApp extends StatelessWidget {
  const BeldenResidentApp({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    final router = _buildRouter(auth);

    return MaterialApp.router(
      title: 'Belden',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(colorSchemeSeed: const Color(0xFF1D5FD6), useMaterial3: true),
      darkTheme: ThemeData(
        colorSchemeSeed: const Color(0xFF1D5FD6),
        brightness: Brightness.dark,
        useMaterial3: true,
      ),
      routerConfig: router,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      // Arabic first signals RTL is a first-class citizen, not an afterthought
      // (brief §3 "Full RTL support for Arabic") — device locale still decides at runtime.
      supportedLocales: AppLocalizations.supportedLocales,
    );
  }
}
