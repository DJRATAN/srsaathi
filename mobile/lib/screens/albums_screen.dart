import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:srsaathi_mobile/core/config.dart';
import 'package:srsaathi_mobile/core/theme.dart';
import 'package:srsaathi_mobile/screens/album_viewer_screen.dart';

class AlbumSummary {
  final String id;
  final String title;
  final String? clientName;
  final String? shootDate;
  final String viewMode;
  final String shareToken;
  final int pageCount;
  final String? coverUrl;

  AlbumSummary({
    required this.id,
    required this.title,
    this.clientName,
    this.shootDate,
    required this.viewMode,
    required this.shareToken,
    required this.pageCount,
    this.coverUrl,
  });
}

class AlbumsScreen extends StatefulWidget {
  const AlbumsScreen({super.key});

  @override
  State<AlbumsScreen> createState() => _AlbumsScreenState();
}

class _AlbumsScreenState extends State<AlbumsScreen> {
  bool _loading = true;
  String? _error;
  List<AlbumSummary> _albums = [];

  @override
  void initState() {
    super.initState();
    _loadAlbums();
  }

  Future<void> _loadAlbums() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final sb = Supabase.instance.client;
      final rows = await sb
          .from('final_albums')
          .select('id, title, client_name, shoot_date, view_mode, share_token, created_at')
          .order('created_at', ascending: false);

      final list = (rows as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      if (list.isEmpty) {
        if (mounted) {
          setState(() {
            _albums = [];
            _loading = false;
          });
        }
        return;
      }

      final albumIds = list.map((a) => a['id'] as String).toList();
      final pageRows = await sb
          .from('final_album_pages')
          .select('album_id, storage_path, page_order')
          .inFilter('album_id', albumIds)
          .order('page_order', ascending: true);

      final counts = <String, int>{};
      final firstPaths = <String, String>{};
      for (final p in (pageRows as List)) {
        final aid = p['album_id'] as String;
        counts[aid] = (counts[aid] ?? 0) + 1;
        firstPaths.putIfAbsent(aid, () => p['storage_path'] as String);
      }

      final signed = firstPaths.isNotEmpty
          ? await getSignedUrlsChunked(firstPaths.values.toList()).catchError((_) => <String, String>{})
          : <String, String>{};

      if (!mounted) return;
      setState(() {
        _albums = list.map((a) {
          final id = a['id'] as String;
          final cp = firstPaths[id];
          return AlbumSummary(
            id: id,
            title: (a['title'] as String?) ?? 'Final Album',
            clientName: a['client_name'] as String?,
            shootDate: a['shoot_date'] as String?,
            viewMode: (a['view_mode'] as String?) ?? 'tap',
            shareToken: a['share_token'] as String,
            pageCount: counts[id] ?? 0,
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
      onRefresh: _loadAlbums,
      child: _loading
          ? const Center(child: CircularProgressIndicator(color: AppColors.accent))
          : _error != null
              ? ListView(
                  padding: const EdgeInsets.all(24),
                  children: [
                    Text(_error!, style: const TextStyle(color: AppColors.mutedForeground, fontSize: 13)),
                    const SizedBox(height: 12),
                    FilledButton(onPressed: _loadAlbums, child: const Text('Retry')),
                  ],
                )
              : _albums.isEmpty
                  ? ListView(
                      padding: const EdgeInsets.all(32),
                      children: [
                        const SizedBox(height: 60),
                        Icon(Icons.menu_book_rounded, size: 52, color: AppColors.mutedForeground.withValues(alpha: 0.4)),
                        const SizedBox(height: 16),
                        const Text(
                          'No final albums yet',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'When your studio publishes your final designed album spreads, they will appear here.',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 13, color: AppColors.mutedForeground),
                        ),
                      ],
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: _albums.length + 1,
                      separatorBuilder: (_, _) => const SizedBox(height: 14),
                      itemBuilder: (_, idx) {
                        if (idx == 0) {
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 4),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('Final Design Albums', style: serifDisplayStyle(fontSize: 30)),
                                const SizedBox(height: 4),
                                const Text(
                                  'Tap to view in Tap Flipbook or Scroll Lookbook mode, or share the link.',
                                  style: TextStyle(fontSize: 12, color: AppColors.mutedForeground),
                                ),
                              ],
                            ),
                          );
                        }

                        final album = _albums[idx - 1];
                        return InkWell(
                          borderRadius: BorderRadius.circular(16),
                          onTap: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => AlbumViewerScreen(shareToken: album.shareToken),
                            ),
                          ),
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
                                  child: Stack(
                                    fit: StackFit.expand,
                                    children: [
                                      if (album.coverUrl != null)
                                        CachedNetworkImage(
                                          imageUrl: album.coverUrl!,
                                          memCacheWidth: 640,
                                          fit: BoxFit.cover,
                                        )
                                      else
                                        Container(
                                          color: AppColors.background,
                                          child: const Icon(Icons.menu_book_rounded, size: 42, color: AppColors.mutedForeground),
                                        ),
                                      Positioned(
                                        bottom: 10,
                                        left: 10,
                                        child: Container(
                                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                          decoration: BoxDecoration(
                                            color: Colors.black.withValues(alpha: 0.72),
                                            borderRadius: BorderRadius.circular(6),
                                            border: Border.all(color: Colors.white12),
                                          ),
                                          child: Row(
                                            mainAxisSize: MainAxisSize.min,
                                            children: [
                                              Icon(
                                                album.viewMode == 'scroll' ? Icons.view_day_rounded : Icons.touch_app_rounded,
                                                size: 13,
                                                color: AppColors.accent,
                                              ),
                                              const SizedBox(width: 5),
                                              Text(
                                                album.viewMode == 'scroll' ? 'SCROLLABLE' : 'TAP / FLIP',
                                                style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Colors.white),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                Padding(
                                  padding: const EdgeInsets.all(14),
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              album.title,
                                              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                            ),
                                            const SizedBox(height: 3),
                                            Text(
                                              '${album.pageCount} spreads${album.clientName != null ? ' · ${album.clientName}' : ''}',
                                              style: const TextStyle(fontSize: 11, color: AppColors.mutedForeground),
                                            ),
                                          ],
                                        ),
                                      ),
                                      IconButton(
                                        onPressed: () {
                                          Clipboard.setData(ClipboardData(text: album.shareToken));
                                          ScaffoldMessenger.of(context).showSnackBar(
                                            const SnackBar(content: Text('Album share token copied!')),
                                          );
                                        },
                                        tooltip: 'Copy share token',
                                        icon: const Icon(Icons.share_rounded, color: AppColors.accent, size: 20),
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
