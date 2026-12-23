import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../l10n/generated/app_localizations.dart';
import '../services/auth_service.dart';
import '../services/requests_service.dart';

/// Landing screen after sign-in (brief §2A "view assigned building and unit", "track the
/// request status", "view maintenance history"). Wired to the real Maintenance Requests API
/// (apps/api/src/modules/requests) now that Phase 3 has shipped it.
class RequestsScreen extends StatefulWidget {
  const RequestsScreen({super.key});

  @override
  State<RequestsScreen> createState() => _RequestsScreenState();
}

class _RequestsScreenState extends State<RequestsScreen> {
  final _requestsService = RequestsService();
  late Future<List<Map<String, dynamic>>> _future;

  @override
  void initState() {
    super.initState();
    _future = _requestsService.listMyRequests();
  }

  Future<void> _refresh() async {
    final next = _requestsService.listMyRequests();
    setState(() => _future = next);
    await next;
  }

  Color _priorityColor(String priority) {
    switch (priority) {
      case 'URGENT':
        return Colors.red;
      case 'HIGH':
        return Colors.orange;
      case 'MEDIUM':
        return Colors.blue;
      default:
        return Colors.grey;
    }
  }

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
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError) {
              return ListView(
                children: [
                  Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text('Could not load requests: ${snapshot.error}'),
                  ),
                ],
              );
            }
            final items = snapshot.data ?? [];
            if (items.isEmpty) {
              return ListView(
                children: const [
                  Padding(
                    padding: EdgeInsets.all(24),
                    child: Center(child: Text('No maintenance requests yet.')),
                  ),
                ],
              );
            }
            return ListView.separated(
              itemCount: items.length,
              separatorBuilder: (_, __) => const Divider(height: 1),
              itemBuilder: (context, index) {
                final r = items[index];
                return ListTile(
                  leading: CircleAvatar(
                    backgroundColor: _priorityColor(r['priority'] as String),
                    radius: 6,
                  ),
                  title: Text(r['title'] as String),
                  subtitle: Text('${r['requestNumber']} · ${r['status']}'),
                  trailing: Text(r['serviceCategory']?['nameEn'] as String? ?? ''),
                );
              },
            );
          },
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () async {
          final created = await context.push<bool>('/requests/new');
          if (created == true) _refresh();
        },
        icon: const Icon(Icons.add),
        label: Text(t.newRequest),
      ),
    );
  }
}
