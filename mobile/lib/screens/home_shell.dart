import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:srsaathi_mobile/core/theme.dart';
import 'package:srsaathi_mobile/screens/albums_screen.dart';
import 'package:srsaathi_mobile/screens/projects_screen.dart';
import 'package:srsaathi_mobile/widgets/brand_logo.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tabIndex = 0;
  String? _companyName;
  String? _displayName;
  String? _role;

  @override
  void initState() {
    super.initState();
    _loadContext();
  }

  Future<void> _loadContext() async {
    final sb = Supabase.instance.client;
    final user = sb.auth.currentUser;
    if (user == null) return;
    try {
      final profile = await sb
          .from('profiles')
          .select('display_name, role, company_id')
          .eq('id', user.id)
          .maybeSingle();
      if (profile != null) {
        String? compName;
        final cid = profile['company_id'] as String?;
        if (cid != null) {
          final comp = await sb.from('companies').select('name').eq('id', cid).maybeSingle();
          compName = comp?['name'] as String?;
        }
        if (mounted) {
          setState(() {
            _displayName = (profile['display_name'] as String?) ?? user.email?.split('@').first;
            _role = profile['role'] as String?;
            _companyName = compName;
          });
        }
      }
    } catch (_) {
      // Non-fatal header info
    }
  }

  Future<void> _signOut() async {
    await Supabase.instance.client.auth.signOut();
  }

  @override
  Widget build(BuildContext context) {
    final roleLabel = _role == 'client'
        ? 'Client Portal'
        : _role == 'company_admin'
            ? 'Agency View'
            : _role == 'super_admin'
                ? 'Platform View'
                : 'Client Portal';

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        title: BrandHeaderTitle(subtitle: _companyName ?? roleLabel),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1),
        ),
        actions: [
          if (_displayName != null)
            Padding(
              padding: const EdgeInsets.only(right: 4),
              child: Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  decoration: BoxDecoration(
                    color: AppColors.panel,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Text(
                    _displayName!,
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.foreground),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
            ),
          IconButton(
            onPressed: _signOut,
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout_rounded, size: 19, color: AppColors.mutedForeground),
          ),
        ],
      ),
      body: IndexedStack(
        index: _tabIndex,
        children: const [
          ProjectsScreen(),
          AlbumsScreen(),
        ],
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          color: AppColors.brandPrimary,
          border: Border(top: BorderSide(color: AppColors.border)),
        ),
        child: NavigationBar(
          backgroundColor: AppColors.brandPrimary,
          indicatorColor: AppColors.gold.withValues(alpha: 0.24),
          selectedIndex: _tabIndex,
          onDestinationSelected: (i) => setState(() => _tabIndex = i),
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.folder_open_rounded, color: Colors.white70),
              selectedIcon: Icon(Icons.folder_open_rounded, color: AppColors.gold),
              label: 'My Shoots',
            ),
            NavigationDestination(
              icon: Icon(Icons.menu_book_rounded, color: Colors.white70),
              selectedIcon: Icon(Icons.menu_book_rounded, color: AppColors.gold),
              label: 'Final Albums',
            ),
          ],
        ),
      ),
    );
  }
}
