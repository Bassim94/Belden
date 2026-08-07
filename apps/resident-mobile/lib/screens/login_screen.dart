import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../l10n/generated/app_localizations.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';

enum _LoginMode { otp, password }

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  _LoginMode _mode = _LoginMode.otp;
  bool _otpSent = false;
  bool _submitting = false;
  String? _error;

  final _identifierController = TextEditingController();
  final _otpController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  @override
  void dispose() {
    _identifierController.dispose();
    _otpController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _requestOtp() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await context.read<AuthService>().requestOtp(_identifierController.text.trim());
      setState(() => _otpSent = true);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      setState(() => _submitting = false);
    }
  }

  Future<void> _verifyOtp() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await context.read<AuthService>().verifyOtp(
            identifier: _identifierController.text.trim(),
            code: _otpController.text.trim(),
          );
      if (mounted) context.go('/requests');
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _loginWithPassword() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await context.read<AuthService>().loginWithPassword(
            email: _emailController.text.trim(),
            password: _passwordController.text,
          );
      if (mounted) context.go('/requests');
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = AppLocalizations.of(context)!;

    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(t.appName, style: Theme.of(context).textTheme.headlineMedium, textAlign: TextAlign.center),
              const SizedBox(height: 32),
              SegmentedButton<_LoginMode>(
                segments: [
                  ButtonSegment(value: _LoginMode.otp, label: Text(t.signInWithOtp)),
                  ButtonSegment(value: _LoginMode.password, label: Text(t.signInWithPassword)),
                ],
                selected: {_mode},
                onSelectionChanged: (s) => setState(() {
                  _mode = s.first;
                  _error = null;
                }),
              ),
              const SizedBox(height: 24),
              if (_mode == _LoginMode.otp) ..._buildOtpForm(t) else ..._buildPasswordForm(t),
              if (_error != null) ...[
                const SizedBox(height: 16),
                Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
              ],
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _buildOtpForm(AppLocalizations t) => [
        TextField(
          controller: _identifierController,
          enabled: !_otpSent,
          keyboardType: TextInputType.phone,
          decoration: InputDecoration(labelText: t.mobileNumber, border: const OutlineInputBorder()),
        ),
        if (_otpSent) ...[
          const SizedBox(height: 16),
          TextField(
            controller: _otpController,
            keyboardType: TextInputType.number,
            maxLength: 6,
            decoration: InputDecoration(labelText: t.otpCode, border: const OutlineInputBorder()),
          ),
        ],
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _submitting ? null : (_otpSent ? _verifyOtp : _requestOtp),
          child: Text(_otpSent ? t.signIn : t.requestOtp),
        ),
      ];

  List<Widget> _buildPasswordForm(AppLocalizations t) => [
        TextField(
          controller: _emailController,
          keyboardType: TextInputType.emailAddress,
          decoration: InputDecoration(labelText: t.email, border: const OutlineInputBorder()),
        ),
        const SizedBox(height: 16),
        TextField(
          controller: _passwordController,
          obscureText: true,
          decoration: InputDecoration(labelText: t.password, border: const OutlineInputBorder()),
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _submitting ? null : _loginWithPassword,
          child: Text(t.signIn),
        ),
      ];
}
