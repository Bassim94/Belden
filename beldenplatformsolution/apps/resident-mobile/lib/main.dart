import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'app.dart';
import 'services/auth_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final authService = AuthService();
  await authService.restoreSession();

  runApp(
    ChangeNotifierProvider.value(
      value: authService,
      child: const BeldenResidentApp(),
    ),
  );
}
