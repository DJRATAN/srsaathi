import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:srsaathi_mobile/core/config.dart';
import 'package:srsaathi_mobile/core/theme.dart';

class AlbumPageModel {
  final String id;
  final String fileName;
  final String storagePath;
  final int pageOrder;
  String? url;

  AlbumPageModel({
    required this.id,
    required this.fileName,
    required this.storagePath,
    required this.pageOrder,
    this.url,
  });
}

class AlbumViewerScreen extends StatefulWidget {
  final String shareToken;
  const AlbumViewerScreen({super.key, required this.shareToken});

  @override
  State<AlbumViewerScreen> createState() => _AlbumViewerScreenState();
}

class _AlbumViewerScreenState extends State<AlbumViewerScreen> {
  bool _loading = true;
  String? _error;

  String _title = 'Final Design Album';
  String? _clientName;
  String _mode = 'tap'; // 'tap' | 'scroll'
  List<AlbumPageModel> _pages = [];
  int _pageIdx = 0;
  late PageController _pageController;

  @override
  void initState() {
    super.initState();
    _pageController = PageController();
    _loadAlbum();
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  Future<void> _loadAlbum() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final sb = Supabase.instance.client;
      final albumRes = await sb.rpc('get_public_album', params: {'_token': widget.shareToken});
      final albumRow = albumRes is List ? (albumRes.isNotEmpty ? albumRes.first : null) : albumRes;
      if (albumRow == null) {
        throw Exception('Album link not found or disabled.');
      }

      final pagesRes = await sb.rpc('list_public_album_pages', params: {'_token': widget.shareToken});
      final rawPages = (pagesRes as List)
          .map((p) => AlbumPageModel(
                id: p['id'] as String,
                fileName: (p['file_name'] as String?) ?? 'page',
                storagePath: p['storage_path'] as String,
                pageOrder: (p['page_order'] as num?)?.toInt() ?? 0,
              ))
          .toList();

      final signed = await getSignedUrlsChunked(rawPages.map((p) => p.storagePath).toList());
      for (final p in rawPages) {
        p.url = signed[p.storagePath];
      }

      if (!mounted) return;
      setState(() {
        _title = (albumRow['title'] as String?) ?? 'Final Design Album';
        _clientName = albumRow['client_name'] as String?;
        _mode = (albumRow['view_mode'] as String?) == 'scroll' ? 'scroll' : 'tap';
        _pages = rawPages;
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

  void _goToPage(int idx) {
    final target = idx.clamp(0, _pages.length - 1);
    setState(() => _pageIdx = target);
    if (_pageController.hasClients) {
      _pageController.animateToPage(
        target,
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeOut,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.ivoryBackground,
      appBar: AppBar(
        backgroundColor: AppColors.ivoryCard,
        foregroundColor: AppColors.brandDark,
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: AppColors.ivoryBorder),
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              _title,
              style: serifDisplayStyle(fontSize: 21, color: AppColors.brandDark),
              overflow: TextOverflow.ellipsis,
            ),
            Text(
              _clientName != null ? '$_clientName · ${_pages.length} pages' : '${_pages.length} pages',
              style: const TextStyle(fontSize: 10, color: Color(0xFF64748B)),
            ),
          ],
        ),
        actions: [
          SegmentedButton<String>(
            showSelectedIcon: false,
            style: SegmentedButton.styleFrom(
              backgroundColor: AppColors.ivoryBackground,
              selectedBackgroundColor: AppColors.gold,
              selectedForegroundColor: AppColors.brandDark,
              foregroundColor: AppColors.brandDark,
              textStyle: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
              visualDensity: VisualDensity.compact,
            ),
            segments: const [
              ButtonSegment(value: 'tap', label: Text('Tap')),
              ButtonSegment(value: 'scroll', label: Text('Scroll')),
            ],
            selected: {_mode},
            onSelectionChanged: (s) => setState(() => _mode = s.first),
          ),
          IconButton(
            onPressed: () {
              Clipboard.setData(ClipboardData(text: widget.shareToken));
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Album share token copied!')),
              );
            },
            tooltip: 'Copy share token',
            icon: const Icon(Icons.share_rounded, size: 19, color: AppColors.gold),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: AppColors.gold))
          : _error != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.brandDark)),
                  ),
                )
              : _pages.isEmpty
                  ? const Center(child: Text('No pages uploaded yet.', style: TextStyle(color: Color(0xFF64748B))))
                  : _mode == 'tap'
                      ? _buildTapFlipbook()
                      : _buildScrollLookbook(),
    );
  }

  Widget _buildTapFlipbook() {
    return Column(
      children: [
        Expanded(
          child: Stack(
            children: [
              PageView.builder(
                controller: _pageController,
                itemCount: _pages.length,
                onPageChanged: (i) => setState(() => _pageIdx = i),
                itemBuilder: (_, idx) {
                  final page = _pages[idx];
                  if (page.url == null) {
                    return const Center(child: CircularProgressIndicator(color: AppColors.accent));
                  }
                  return InteractiveViewer(
                    minScale: 1,
                    maxScale: 4,
                    child: Center(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: CachedNetworkImage(
                          imageUrl: page.url!,
                          fit: BoxFit.contain,
                          placeholder: (_, _) => const Center(child: CircularProgressIndicator(color: AppColors.accent)),
                        ),
                      ),
                    ),
                  );
                },
              ),
              if (_pageIdx > 0)
                Positioned(
                  left: 8,
                  top: 0,
                  bottom: 0,
                  child: Center(
                    child: IconButton.filled(
                      style: IconButton.styleFrom(backgroundColor: AppColors.panel.withValues(alpha: 0.78)),
                      onPressed: () => _goToPage(_pageIdx - 1),
                      icon: const Icon(Icons.chevron_left_rounded),
                    ),
                  ),
                ),
              if (_pageIdx < _pages.length - 1)
                Positioned(
                  right: 8,
                  top: 0,
                  bottom: 0,
                  child: Center(
                    child: IconButton.filled(
                      style: IconButton.styleFrom(backgroundColor: AppColors.panel.withValues(alpha: 0.78)),
                      onPressed: () => _goToPage(_pageIdx + 1),
                      icon: const Icon(Icons.chevron_right_rounded),
                    ),
                  ),
                ),
            ],
          ),
        ),
        Container(
          decoration: const BoxDecoration(
            color: AppColors.ivoryCard,
            border: Border(top: BorderSide(color: AppColors.ivoryBorder)),
          ),
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
          child: SafeArea(
            top: false,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Text(
                        _pages[_pageIdx].fileName,
                        style: monoStyle(fontSize: 10, color: const Color(0xFF64748B)),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Text(
                      'Page ${_pageIdx + 1} / ${_pages.length}',
                      style: monoStyle(fontSize: 11, color: AppColors.brandDark),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                SizedBox(
                  height: 50,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _pages.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (_, idx) {
                      final p = _pages[idx];
                      final active = idx == _pageIdx;
                      return GestureDetector(
                        onTap: () => _goToPage(idx),
                        child: Container(
                          width: 78,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(
                              color: active ? AppColors.gold : AppColors.ivoryBorder,
                              width: active ? 2 : 1,
                            ),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: p.url != null
                              ? CachedNetworkImage(imageUrl: p.url!, memCacheWidth: 220, fit: BoxFit.cover)
                              : Container(color: AppColors.ivoryBackground),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildScrollLookbook() {
    return ListView.separated(
      padding: const EdgeInsets.all(14),
      itemCount: _pages.length,
      separatorBuilder: (_, _) => const SizedBox(height: 16),
      itemBuilder: (_, idx) {
        final p = _pages[idx];
        return Container(
          decoration: BoxDecoration(
            color: AppColors.ivoryCard,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.gold.withValues(alpha: 0.35)),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'PAGE ${(idx + 1).toString().padLeft(2, '0')}',
                      style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, letterSpacing: 1.4, color: AppColors.brandPrimary),
                    ),
                    Text(p.fileName, style: monoStyle(fontSize: 10, color: const Color(0xFF64748B))),
                  ],
                ),
              ),
              if (p.url != null)
                InteractiveViewer(
                  minScale: 1,
                  maxScale: 3.5,
                  child: CachedNetworkImage(
                    imageUrl: p.url!,
                    memCacheWidth: 1080,
                    fit: BoxFit.fitWidth,
                    placeholder: (_, _) => const SizedBox(
                      height: 220,
                      child: Center(child: CircularProgressIndicator(color: AppColors.gold)),
                    ),
                  ),
                )
              else
                const SizedBox(height: 200),
            ],
          ),
        );
      },
    );
  }
}
