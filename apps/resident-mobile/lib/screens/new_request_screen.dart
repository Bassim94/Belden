import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../l10n/generated/app_localizations.dart';
import '../services/api_client.dart';
import '../services/requests_service.dart';

/// Request-creation form matching brief §2A field list (category, description, priority).
/// Wired to POST /requests now that Phase 3's Requests module exists; the unit is resolved
/// automatically from GET /occupancies/me (brief: a resident never supplies their own unit —
/// the server derives it the same way RequestsService.createRequestRecord does for WhatsApp
/// intake). Media attachment picking (brief: photos/video) lands once this form is the one
/// place a request is created from — today's upload UI lives on the admin-web detail page,
/// which already proves the underlying POST /requests/:id/attachments endpoint end-to-end.
class NewRequestScreen extends StatefulWidget {
  const NewRequestScreen({super.key});

  @override
  State<NewRequestScreen> createState() => _NewRequestScreenState();
}

class _NewRequestScreenState extends State<NewRequestScreen> {
  final _formKey = GlobalKey<FormState>();
  final _requestsService = RequestsService();
  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();
  String _priority = 'MEDIUM';
  String? _selectedCategoryId;
  String? _unitId;
  String? _unitLabel;
  String? _loadError;
  bool _loading = true;
  bool _submitting = false;
  List<Map<String, dynamic>> _categories = [];

  @override
  void initState() {
    super.initState();
    _loadLookups();
  }

  Future<void> _loadLookups() async {
    try {
      final results = await Future.wait([
        _requestsService.listServiceCategories(),
        _requestsService.listMyOccupancies(),
      ]);
      final categories = results[0];
      final occupancies = results[1];
      final primary = occupancies.isNotEmpty ? occupancies.first : null;
      final unit = primary?['unit'] as Map<String, dynamic>?;
      final building = (unit?['floor'] as Map<String, dynamic>?)?['building'] as Map<String, dynamic>?;
      setState(() {
        _categories = categories;
        _selectedCategoryId = categories.isNotEmpty ? categories.first['id'] as String : null;
        _unitId = unit?['id'] as String?;
        _unitLabel = unit != null ? '${building?['name'] ?? ''} · ${unit['unitNumber']}' : null;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _loadError = 'Could not load categories/unit: $e';
        _loading = false;
      });
    }
  }

  @override
  void dispose() {
    _titleController.dispose();
    _descriptionController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_unitId == null || _selectedCategoryId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('No active unit or category available — contact support.')),
      );
      return;
    }
    setState(() => _submitting = true);
    try {
      await _requestsService.createRequest(
        unitId: _unitId!,
        serviceCategoryId: _selectedCategoryId!,
        title: _titleController.text.trim(),
        description: _descriptionController.text.trim(),
        priority: _priority,
      );
      if (mounted) context.pop(true);
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = AppLocalizations.of(context)!;

    if (_loading) {
      return Scaffold(
        appBar: AppBar(title: Text(t.newRequest)),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    return Scaffold(
      appBar: AppBar(title: Text(t.newRequest)),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_loadError != null) Text(_loadError!, style: const TextStyle(color: Colors.red)),
            if (_unitLabel != null) Text('Unit: $_unitLabel', style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: 16),
            TextFormField(
              controller: _titleController,
              validator: (v) => (v == null || v.trim().length < 3) ? 'Required (min 3 characters)' : null,
              decoration: const InputDecoration(labelText: 'Title', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 16),
            TextFormField(
              controller: _descriptionController,
              maxLines: 4,
              validator: (v) => (v == null || v.trim().length < 5) ? 'Required (min 5 characters)' : null,
              decoration: InputDecoration(labelText: t.description, border: const OutlineInputBorder()),
            ),
            const SizedBox(height: 16),
            DropdownButtonFormField<String>(
              value: _selectedCategoryId,
              decoration: const InputDecoration(labelText: 'Category', border: OutlineInputBorder()),
              items: _categories
                  .map((c) => DropdownMenuItem(value: c['id'] as String, child: Text(c['nameEn'] as String)))
                  .toList(),
              onChanged: (v) => setState(() => _selectedCategoryId = v),
            ),
            const SizedBox(height: 16),
            DropdownButtonFormField<String>(
              value: _priority,
              decoration: InputDecoration(labelText: t.priority, border: const OutlineInputBorder()),
              items: const [
                DropdownMenuItem(value: 'LOW', child: Text('Low')),
                DropdownMenuItem(value: 'MEDIUM', child: Text('Medium')),
                DropdownMenuItem(value: 'HIGH', child: Text('High')),
                DropdownMenuItem(value: 'URGENT', child: Text('Urgent')),
              ],
              onChanged: (v) => setState(() => _priority = v ?? _priority),
            ),
            const SizedBox(height: 24),
            FilledButton(
              onPressed: _submitting ? null : _submit,
              child: _submitting ? const CircularProgressIndicator() : Text(t.submit),
            ),
          ],
        ),
      ),
    );
  }
}
