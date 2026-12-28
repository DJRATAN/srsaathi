import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:srsaathi_mobile/core/theme.dart';
import 'package:srsaathi_mobile/screens/album_viewer_screen.dart';
import 'package:srsaathi_mobile/widgets/brand_logo.dart';

class CompanyOption {
  final String id;
  final String name;
  final String? companyType;
  final String? logoUrl;
  final String? slug;

  CompanyOption({
    required this.id,
    required this.name,
    this.companyType,
    this.logoUrl,
    this.slug,
  });

  factory CompanyOption.fromMap(Map<String, dynamic> m) {
    return CompanyOption(
      id: m['id'] as String,
      name: (m['name'] as String?) ?? 'Studio',
      companyType: m['company_type'] as String?,
      logoUrl: m['logo_url'] as String?,
      slug: m['slug'] as String?,
    );
  }
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  bool _loadingCompanies = true;
  String? _companiesError;
  List<CompanyOption> _companies = [];
  String _search = '';
  CompanyOption? _selectedCompany;

  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  bool _showPassword = false;
  bool _signingIn = false;

  @override
  void initState() {
    super.initState();
    _fetchCompanies();
  }

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _fetchCompanies() async {
    setState(() {
      _loadingCompanies = true;
      _companiesError = null;
    });
    try {
      final rows = await Supabase.instance.client
          .from('companies')
          .select('id, name, company_type, logo_url, slug')
          .order('name', ascending: true);
      if (!mounted) return;
      setState(() {
        _companies = (rows as List)
            .map((e) => CompanyOption.fromMap(Map<String, dynamic>.from(e as Map)))
            .toList();
        _loadingCompanies = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _companiesError = e.toString();
        _loadingCompanies = false;
      });
    }
  }

  Future<void> _signIn() async {
    final email = _emailCtrl.text.trim();
    final password = _passwordCtrl.text;
    if (email.isEmpty || !email.contains('@')) {
      _showToast('Please enter a valid email address.', isError: true);
      return;
    }
    if (password.length < 6) {
      _showToast('Password must be at least 6 characters.', isError: true);
      return;
    }

    setState(() => _signingIn = true);
    try {
      final sb = Supabase.instance.client;
      final res = await sb.auth.signInWithPassword(email: email, password: password);
      final uid = res.user?.id;
      if (uid == null) throw Exception('Sign in failed.');

      final profile = await sb
          .from('profiles')
          .select('role, company_id')
          .eq('id', uid)
          .single();

      final role = profile['role'] as String?;
      final profileCompanyId = profile['company_id'] as String?;

      if (role != 'super_admin') {
        if (_selectedCompany == null) {
          await sb.auth.signOut();
          _showToast('Please select your studio or company first.', isError: true);
          return;
        }
        if (profileCompanyId != _selectedCompany!.id) {
          await sb.auth.signOut();
          _showToast('Access denied — you are not a member of ${_selectedCompany!.name}.', isError: true);
          return;
        }
      }

      if (mounted) {
        _showToast('Welcome back!');
      }
    } catch (e) {
      final msg = e is AuthException ? e.message : e.toString();
      if (mounted) _showToast(msg, isError: true);
    } finally {
      if (mounted) setState(() => _signingIn = false);
    }
  }

  void _openAlbumTokenDialog() {
    final tokenCtrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.panel,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: const BorderSide(color: AppColors.border),
        ),
        title: const Text('Open Shared Album', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Paste the album share link or token from your photography studio to view without logging in.',
              style: TextStyle(fontSize: 12, color: AppColors.mutedForeground),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: tokenCtrl,
              decoration: const InputDecoration(
                hintText: 'https://.../album/... or token UUID',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel', style: TextStyle(color: AppColors.mutedForeground)),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.accent),
            onPressed: () {
              final raw = tokenCtrl.text.trim();
              if (raw.isEmpty) return;
              final match = RegExp(
                r'([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})',
              ).firstMatch(raw);
              final token = match?.group(1) ?? raw;
              Navigator.pop(ctx);
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => AlbumViewerScreen(shareToken: token)),
              );
            },
            child: const Text('Open Album'),
          ),
        ],
      ),
    );
  }

  void _showToast(String msg, {bool isError = false}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: isError ? AppColors.destructive : AppColors.panelElevated,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _companies
        .where((c) => c.name.toLowerCase().contains(_search.toLowerCase()))
        .toList();

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const BrandHeaderTitle(subtitle: 'Client Portal'),
                  const SizedBox(height: 28),
                  if (_selectedCompany == null) ...[
                    Text('Select Studio', style: serifDisplayStyle(fontSize: 38)),
                    const SizedBox(height: 6),
                    const Text(
                      'Choose your photography studio or agency to open your shoots and albums.',
                      style: TextStyle(fontSize: 13, color: AppColors.mutedForeground),
                    ),
                    const SizedBox(height: 18),
                    TextField(
                      onChanged: (v) => setState(() => _search = v),
                      decoration: const InputDecoration(
                        hintText: 'Search studio or company…',
                        prefixIcon: Icon(Icons.search, size: 18, color: AppColors.mutedForeground),
                      ),
                    ),
                    const SizedBox(height: 14),
                    if (_loadingCompanies)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 40),
                        child: Center(child: CircularProgressIndicator(color: AppColors.accent)),
                      )
                    else if (_companiesError != null)
                      Container(
                        padding: const EdgeInsets.all(20),
                        decoration: BoxDecoration(
                          color: AppColors.panel,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: AppColors.destructive.withValues(alpha: 0.4)),
                        ),
                        child: Column(
                          children: [
                            const Text('Failed to load studios', style: TextStyle(fontWeight: FontWeight.w600)),
                            const SizedBox(height: 8),
                            TextButton.icon(
                              onPressed: _fetchCompanies,
                              icon: const Icon(Icons.refresh, size: 16),
                              label: const Text('Retry'),
                            ),
                          ],
                        ),
                      )
                    else if (filtered.isEmpty)
                      Container(
                        padding: const EdgeInsets.all(28),
                        decoration: BoxDecoration(
                          color: AppColors.panel,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: const Text(
                          'No matching studios found.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: AppColors.mutedForeground),
                        ),
                      )
                    else
                      ListView.separated(
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        itemCount: filtered.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (_, idx) {
                          final c = filtered[idx];
                          return InkWell(
                            borderRadius: BorderRadius.circular(14),
                            onTap: () => setState(() => _selectedCompany = c),
                            child: Container(
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                color: AppColors.panel,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: AppColors.border),
                              ),
                              child: Row(
                                children: [
                                  Container(
                                    width: 42,
                                    height: 42,
                                    decoration: BoxDecoration(
                                      color: AppColors.background,
                                      borderRadius: BorderRadius.circular(10),
                                      border: Border.all(color: AppColors.border),
                                    ),
                                    clipBehavior: Clip.antiAlias,
                                    child: c.logoUrl != null && c.logoUrl!.isNotEmpty
                                        ? CachedNetworkImage(imageUrl: c.logoUrl!, fit: BoxFit.cover)
                                        : Center(
                                            child: Text(
                                              c.name[0].toUpperCase(),
                                              style: serifDisplayStyle(
                                                fontSize: 22,
                                                color: AppColors.accent,
                                              ),
                                            ),
                                          ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          c.name,
                                          style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          (c.companyType ?? 'Photography Studio').toUpperCase(),
                                          style: const TextStyle(
                                            fontSize: 10,
                                            letterSpacing: 1.2,
                                            color: AppColors.mutedForeground,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const Icon(Icons.arrow_forward_ios_rounded, size: 14, color: AppColors.mutedForeground),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                  ] else ...[
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton.icon(
                        onPressed: () => setState(() => _selectedCompany = null),
                        icon: const Icon(Icons.arrow_back_rounded, size: 16),
                        label: const Text('CHANGE STUDIO'),
                        style: TextButton.styleFrom(
                          foregroundColor: AppColors.mutedForeground,
                          textStyle: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 1.1),
                        ),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      decoration: BoxDecoration(
                        color: AppColors.accent.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: AppColors.accent.withValues(alpha: 0.3)),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.business_rounded, size: 15, color: AppColors.accent),
                          const SizedBox(width: 8),
                          Flexible(
                            child: Text(
                              _selectedCompany!.name,
                              style: const TextStyle(color: Color(0xFFFDA4AF), fontWeight: FontWeight.w600, fontSize: 13),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 18),
                    Text('Welcome back', style: serifDisplayStyle(fontSize: 34)),
                    const SizedBox(height: 4),
                    Text(
                      'Sign in to view & select photos for ${_selectedCompany!.name}.',
                      style: const TextStyle(fontSize: 13, color: AppColors.mutedForeground),
                    ),
                    const SizedBox(height: 22),
                    const Text(
                      'EMAIL',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, letterSpacing: 1.4, color: AppColors.mutedForeground),
                    ),
                    const SizedBox(height: 6),
                    TextField(
                      controller: _emailCtrl,
                      keyboardType: TextInputType.emailAddress,
                      autocorrect: false,
                      decoration: const InputDecoration(
                        hintText: 'client@example.com',
                        prefixIcon: Icon(Icons.mail_outline_rounded, size: 18, color: AppColors.mutedForeground),
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'PASSWORD',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, letterSpacing: 1.4, color: AppColors.mutedForeground),
                    ),
                    const SizedBox(height: 6),
                    TextField(
                      controller: _passwordCtrl,
                      obscureText: !_showPassword,
                      onSubmitted: (_) => _signIn(),
                      decoration: InputDecoration(
                        hintText: '••••••••',
                        prefixIcon: const Icon(Icons.lock_outline_rounded, size: 18, color: AppColors.mutedForeground),
                        suffixIcon: IconButton(
                          onPressed: () => setState(() => _showPassword = !_showPassword),
                          icon: Icon(
                            _showPassword ? Icons.visibility_off_rounded : Icons.visibility_rounded,
                            size: 18,
                            color: AppColors.mutedForeground,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 22),
                    SizedBox(
                      height: 48,
                      child: FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: AppColors.accent,
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        ),
                        onPressed: _signingIn ? null : _signIn,
                        child: _signingIn
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                              )
                            : const Text('Sign In', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                      ),
                    ),
                  ],
                  const SizedBox(height: 24),
                  const Divider(),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: _openAlbumTokenDialog,
                    icon: const Icon(Icons.menu_book_rounded, size: 16, color: AppColors.gold),
                    label: const Text('Open Final Album Share Link'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.foreground,
                      side: const BorderSide(color: AppColors.border),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
