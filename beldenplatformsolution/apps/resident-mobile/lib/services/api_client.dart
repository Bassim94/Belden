import 'dart:convert';

import 'package:http/http.dart' as http;

import 'token_storage.dart';

class ApiException implements Exception {
  ApiException(this.statusCode, this.code, this.message);

  final int statusCode;
  final String code;
  final String message;

  @override
  String toString() => 'ApiException($statusCode, $code): $message';
}

/// Thin REST wrapper mirroring packages/api-client's contract on the web side, so the
/// same auth/error-envelope conventions hold across every Belden client (brief §3).
/// Base URL defaults to the Android emulator's host-loopback alias; override via
/// `--dart-define=API_BASE_URL=...` for iOS simulator / device / staging builds.
class ApiClient {
  ApiClient({String? baseUrl})
      : baseUrl = baseUrl ??
            const String.fromEnvironment(
              'API_BASE_URL',
              defaultValue: 'http://10.0.2.2:3000/api/v1',
            );

  final String baseUrl;

  Future<Map<String, String>> _headers({bool authorized = true}) async {
    final headers = {
      'Content-Type': 'application/json',
      'X-Source-App': 'RESIDENT_MOBILE',
    };
    if (authorized) {
      final token = await TokenStorage.instance.accessToken;
      if (token != null) headers['Authorization'] = 'Bearer $token';
    }
    return headers;
  }

  Future<T> get<T>(String path, {bool authorized = true}) async {
    final res = await http.get(Uri.parse('$baseUrl$path'), headers: await _headers(authorized: authorized));
    return _decode<T>(res);
  }

  Future<T> post<T>(String path, {Object? body, bool authorized = true}) async {
    final res = await http.post(
      Uri.parse('$baseUrl$path'),
      headers: await _headers(authorized: authorized),
      body: body != null ? jsonEncode(body) : null,
    );
    return _decode<T>(res);
  }

  T _decode<T>(http.Response res) {
    if (res.statusCode == 204) return null as T;

    final decoded = res.body.isNotEmpty ? jsonDecode(res.body) : null;

    if (res.statusCode >= 200 && res.statusCode < 300) {
      return decoded as T;
    }

    final map = decoded is Map<String, dynamic> ? decoded : <String, dynamic>{};
    throw ApiException(
      res.statusCode,
      map['code'] as String? ?? 'UNKNOWN',
      map['message'] as String? ?? 'Request failed',
    );
  }
}
