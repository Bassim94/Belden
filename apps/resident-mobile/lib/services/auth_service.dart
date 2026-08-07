import 'package:flutter/foundation.dart';

import '../models/principal.dart';
import 'api_client.dart';
import 'token_storage.dart';

/// Owns the resident's session state. Mirrors the API contract in
/// apps/api/src/modules/auth: password login for email accounts, OTP request/verify as
/// the primary mobile path (brief §2A "sign in using mobile number, OTP, email, or
/// password").
class AuthService extends ChangeNotifier {
  AuthService({ApiClient? apiClient}) : _api = apiClient ?? ApiClient();

  final ApiClient _api;
  Principal? _principal;

  Principal? get principal => _principal;
  bool get isAuthenticated => _principal != null;

  Future<void> restoreSession() async {
    final token = await TokenStorage.instance.accessToken;
    if (token == null) return;
    try {
      final json = await _api.get<Map<String, dynamic>>('/auth/me');
      _principal = Principal.fromJson(json);
      notifyListeners();
    } catch (_) {
      await TokenStorage.instance.clear();
    }
  }

  Future<void> loginWithPassword({required String email, required String password}) async {
    final json = await _api.post<Map<String, dynamic>>(
      '/auth/login/password',
      body: {'email': email, 'password': password},
      authorized: false,
    );
    await _storeTokensAndLoadPrincipal(json);
  }

  Future<void> requestOtp(String identifier) {
    return _api.post('/auth/otp/request', body: {'identifier': identifier}, authorized: false);
  }

  Future<void> verifyOtp({required String identifier, required String code}) async {
    final json = await _api.post<Map<String, dynamic>>(
      '/auth/otp/verify',
      body: {'identifier': identifier, 'code': code},
      authorized: false,
    );
    await _storeTokensAndLoadPrincipal(json);
  }

  Future<void> _storeTokensAndLoadPrincipal(Map<String, dynamic> tokenResponse) async {
    await TokenStorage.instance.saveTokens(
      accessToken: tokenResponse['accessToken'] as String,
      refreshToken: tokenResponse['refreshToken'] as String,
    );
    final json = await _api.get<Map<String, dynamic>>('/auth/me');
    _principal = Principal.fromJson(json);
    notifyListeners();
  }

  Future<void> logout() async {
    final refreshToken = await TokenStorage.instance.refreshToken;
    if (refreshToken != null) {
      try {
        await _api.post('/auth/logout', body: {'refreshToken': refreshToken}, authorized: false);
      } catch (_) {
        // Best-effort server-side revocation; local session is cleared regardless.
      }
    }
    await TokenStorage.instance.clear();
    _principal = null;
    notifyListeners();
  }
}
