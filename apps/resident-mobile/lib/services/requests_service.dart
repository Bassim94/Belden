import 'api_client.dart';

/// Thin wrapper over the Phase 3 Requests API (apps/api/src/modules/requests) plus the two
/// small lookups the new-request form needs: the resident's own unit (GET /occupancies/me)
/// and the category picker (GET /service-categories). No ChangeNotifier — screens own their
/// own loading/error state and call these as plain one-shot futures.
class RequestsService {
  RequestsService({ApiClient? apiClient}) : _api = apiClient ?? ApiClient();

  final ApiClient _api;

  Future<List<Map<String, dynamic>>> listMyRequests() async {
    final json = await _api.get<Map<String, dynamic>>('/requests?pageSize=50');
    return (json['items'] as List).cast<Map<String, dynamic>>();
  }

  Future<List<Map<String, dynamic>>> listServiceCategories() async {
    final json = await _api.get<List<dynamic>>('/service-categories');
    return json.cast<Map<String, dynamic>>();
  }

  Future<List<Map<String, dynamic>>> listMyOccupancies() async {
    final json = await _api.get<List<dynamic>>('/occupancies/me');
    return json.cast<Map<String, dynamic>>();
  }

  Future<Map<String, dynamic>> createRequest({
    required String unitId,
    required String serviceCategoryId,
    required String title,
    required String description,
    required String priority,
  }) {
    return _api.post<Map<String, dynamic>>(
      '/requests',
      body: {
        'unitId': unitId,
        'serviceCategoryId': serviceCategoryId,
        'title': title,
        'description': description,
        'priority': priority,
      },
    );
  }
}
