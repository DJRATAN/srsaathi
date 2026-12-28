import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:srsaathi_mobile/core/config.dart';
import 'package:srsaathi_mobile/core/theme.dart';
import 'package:srsaathi_mobile/screens/workspace_screen.dart';

class ClientProject {
  final String id;
  final String name;
  final String? clientName;
  final String? shootDate;
  final String? coverPath;
  final int? targetPhotosNo;
  final int mediaCount;
  final String? coverUrl;

  ClientProject({
    required this.id,
    required this.name,
    this.clientName,
    this.shootDate,
    this.coverPath,
    this.targetPhotosNo,
    required this.mediaCount,
    this.coverUrl,
  });
}

class ProjectsScreen extends StatefulWidget {
  const ProjectsScreen({super.key});

  @override
  State<ProjectsScreen> createState() => _ProjectsScreenState();
}

class _ProjectsScreenState extends State<ProjectsScreen> {
  bool _loading = true;
  String? _error;
  List<ClientProject> _projects = [];

  @override
  void initState() {
    super.initState();
    _loadProjects();
  }

  Future<void> _loadProjects() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final sb = Supabase.instance.client;
      final rows = await sb
          .from('projects')
          .select('id, name, client_name, shoot_date, cover_path, target_photos_no, created_at')
          .order('created_at', ascending: false);

      final list = (rows as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();

      final counts = <String, int>{};
      await Future.wait(
        list.map((p) async {
          final pid = p['id'] as String;
          final res = await sb.from('media_assets').select('id').eq('project_id', pid).count(CountOption.exact);
          counts[pid] = res.count;
        }),
      );

      final coverPaths = list
          .map((p) => p['cover_path'] as String?)
          .where((s) => s != null && s.isNotEmpty)
          .cast<String>()
          .toList();

      final signed = coverPaths.isNotEmpty
          ? await getSignedUrlsChunked(coverPaths).catchError((_) => <String, String>{})
          : <String, String>{};

      if (!mounted) return;
      setState(() {
        _projects = list.map((p) {
          final id = p['id'] as String;
          final cp = p['cover_path'] as String?;
          return ClientProject(
            id: id,
            name: (p['name'] as String?) ?? 'Untitled Shoot',
            clientName: p['client_name'] as String?,
            shootDate: p['shoot_date'] as String?,
            coverPath: cp,
            targetPhotosNo: p['target_photos_no'] as int?,
            mediaCount: counts[id] ?? 0,
            coverUrl: cp != null ? signed[cp] : null,
          );
        }).toList();
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      color: AppColors.accent,
      onRefresh: _loadProjects,
      child: _loading
          ? const Center(child: CircularProgressIndicator(color: AppColors.accent))
          : _error != null
              ? ListView(
                  padding: const EdgeInsets.all(24),
                  children: [
                    Text(_error!, style: const TextStyle(color: AppColors.destructive)),
                    const SizedBox(height: 12),
                    FilledButton(onPressed: _loadProjects, child: const Text('Retry')),
                  ],
                )
              : _projects.isEmpty
                  ? ListView(
                      padding: const EdgeInsets.all(32),
                      children: [
                        const SizedBox(height: 60),
                        Icon(Icons.photo_library_outlined, size: 52, color: AppColors.mutedForeground.withValues(alpha: 0.4)),
                        const SizedBox(height: 16),
                        const Text(
                          'No shoots assigned yet',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Your photography studio hasn\'t assigned any shoots to your profile yet.',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 13, color: AppColors.mutedForeground),
                        ),
                      ],
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: _projects.length + 1,
                      separatorBuilder: (_, _) => const SizedBox(height: 14),
                      itemBuilder: (_, idx) {
                        if (idx == 0) {
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 4),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('My Shoots & Selections', style: serifDisplayStyle(fontSize: 30)),
                                const SizedBox(height: 4),
                                const Text(
                                  'Tap a shoot to browse photos and move selections into folders.',
                                  style: TextStyle(fontSize: 12, color: AppColors.mutedForeground),
                                ),
                              ],
                            ),
                          );
                        }

                        final p = _projects[idx - 1];
                        return InkWell(
                          borderRadius: BorderRadius.circular(16),
                          onTap: () async {
                            await Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => WorkspaceScreen(project: p),
                              ),
                            );
                            _loadProjects();
                          },
                          child: Container(
                            decoration: BoxDecoration(
                              color: AppColors.panel,
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(color: AppColors.border),
                            ),
                            clipBehavior: Clip.antiAlias,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                AspectRatio(
                                  aspectRatio: 16 / 10,
                                  child: p.coverUrl != null
                                      ? CachedNetworkImage(
                                          imageUrl: p.coverUrl!,
                                          memCacheWidth: 640,
                                          fit: BoxFit.cover,
                                          placeholder: (_, _) => Container(color: AppColors.panelElevated),
                                          errorWidget: (_, _, _) => Container(
                                            color: AppColors.panelElevated,
                                            child: const Icon(Icons.broken_image_outlined, color: AppColors.mutedForeground),
                                          ),
                                        )
                                      : Container(
                                          color: AppColors.background,
                                          child: const Icon(Icons.folder_open_rounded, size: 42, color: AppColors.mutedForeground),
                                        ),
                                ),
                                Padding(
                                  padding: const EdgeInsets.all(14),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        p.name,
                                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                      if (p.clientName != null) ...[
                                        const SizedBox(height: 2),
                                        Text(
                                          p.clientName!,
                                          style: const TextStyle(fontSize: 12, color: AppColors.mutedForeground),
                                        ),
                                      ],
                                      const SizedBox(height: 10),
                                      Row(
                                        children: [
                                          const Icon(Icons.image_outlined, size: 14, color: AppColors.mutedForeground),
                                          const SizedBox(width: 4),
                                          Text(
                                            '${p.mediaCount} items',
                                            style: const TextStyle(fontSize: 11, color: AppColors.mutedForeground),
                                          ),
                                          if (p.shootDate != null) ...[
                                            const SizedBox(width: 14),
                                            const Icon(Icons.calendar_today_rounded, size: 13, color: AppColors.mutedForeground),
                                            const SizedBox(width: 4),
                                            Text(
                                              p.shootDate!,
                                              style: const TextStyle(fontSize: 11, color: AppColors.mutedForeground),
                                            ),
                                          ],
                                          const Spacer(),
                                          if (p.targetPhotosNo != null)
                                            Container(
                                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                              decoration: BoxDecoration(
                                                color: AppColors.accent.withValues(alpha: 0.14),
                                                borderRadius: BorderRadius.circular(6),
                                                border: Border.all(color: AppColors.accent.withValues(alpha: 0.3)),
                                              ),
                                              child: Text(
                                                'Target ${p.targetPhotosNo}',
                                                style: const TextStyle(
                                                  fontSize: 10,
                                                  fontWeight: FontWeight.w700,
                                                  color: Color(0xFFFDA4AF),
                                                ),
                                              ),
                                            ),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
    );
  }
}
