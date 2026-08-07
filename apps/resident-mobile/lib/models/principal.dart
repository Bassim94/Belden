class Principal {
  Principal({
    required this.userId,
    required this.organizationId,
    required this.permissions,
  });

  factory Principal.fromJson(Map<String, dynamic> json) => Principal(
        userId: json['userId'] as String,
        organizationId: json['organizationId'] as String?,
        permissions: (json['permissions'] as List<dynamic>).cast<String>(),
      );

  final String userId;
  final String? organizationId;
  final List<String> permissions;
}
