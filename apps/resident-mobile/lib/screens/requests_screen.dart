import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../l10n/generated/app_localizations.dart';
import '../services/auth_service.dart';

/// Landing screen after sign-in (brief §2A "view assigned building and unit", "track the
/// request status", "view maintenance history"). Wired to the real Maintenance Requests
/// API in Phase 3 (see docs/operations/sprint-plan.md) — that backend module doesn't
/// exist yet in this Phase 1/2 slice, so this screen intentionally shows its authenticated
/// empty state rather than a stub network call that would only ever 404.
class RequestsScreen extends StatelessWidget {
  const RequestsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final t = AppLocalizations.of(context)!;
    final auth = context.watch<AuthService>();

    return Scaffold(
      appBar: AppBar(
        title: Text(t.myRequests),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () async {
              await auth.logout();
              if (context.mounted) context.go('/login');
            },
          ),
        ],
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.build_outlined, size: 64, color: Colors.grey),
              const SizedBox(height: 16),
              Text(
                'Signed in as ${auth.principal?.userId ?? ''}',
                style: Theme.of(context).textTheme.bodySmall,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              const Text(
                'No maintenance requests yet.',
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/requests/new'),
        icon: const Icon(Icons.add),
        label: Text(t.newRequest),
      ),
    );
  }
}
