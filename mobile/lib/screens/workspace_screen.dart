import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:srsaathi_mobile/core/config.dart';
import 'package:srsaathi_mobile/core/theme.dart';
import 'package:srsaathi_mobile/screens/projects_screen.dart';
import 'package:url_launcher/url_launcher.dart';

class MediaAssetItem {
  final String id;
  final String fileName;
  final String storagePath;
  final String? mimeType;
  final int? sizeBytes;
  String? category;
  String? folderId;
  String? url;

  MediaAssetItem({
    required this.id,
    required this.fileName,
    required this.storagePath,
    this.mimeType,
    this.sizeBytes,
    this.category,
    this.folderId,
    this.url,
  });

  bool get isVideo => mimeType?.startsWith('video/') ?? false;
  bool get isSorted => category != null || folderId != null;
}

class CustomProjectFolder {
  final String id;
  final String name;
  final String color;

  CustomProjectFolder({required this.id, required this.name, required this.color});
}

class WorkspaceScreen extends StatefulWidget {
  final ClientProject project;
  const WorkspaceScreen({super.key, required this.project});

  @override
  State<WorkspaceScreen> createState() => _WorkspaceScreenState();
}

class _WorkspaceScreenState extends State<WorkspaceScreen> {
  bool _loading = true;
  String? _error;

  List<MediaAssetItem> _assets = [];
  List<CustomProjectFolder> _customFolders = [];
  Map<String, String> _folderLabels = {};

  String _filter = 'all'; // 'all', 'unsorted', 'sorted', cat.key, or 'folder:<id>'
  String _mediaType = 'all'; // 'all', 'image', 'video'
  String _search = '';
  bool _showSearch = false;
  bool _showSideRail = true;
  bool _isGridView = false;
  int _currentIndex = 0;

  bool _multiSelect = false;
  final Set<String> _selectedIds = {};
  bool _busyBulk = false;

  late PageController _pageController;

  @override
  void initState() {
    super.initState();
    _pageController = PageController();
    _loadWorkspace();
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  Future<void> _loadWorkspace() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final sb = Supabase.instance.client;
    try {
      try {
        final projMeta = await sb
            .from('projects')
            .select('folder_labels')
            .eq('id', widget.project.id)
            .maybeSingle();
        if (projMeta != null && projMeta['folder_labels'] is Map) {
          _folderLabels = Map<String, String>.from(
            (projMeta['folder_labels'] as Map).map((k, v) => MapEntry(k.toString(), v.toString())),
          );
        }
      } catch (_) {}

      try {
        final cfRows = await sb
            .from('project_folders')
            .select('id, name, color, sort_order')
            .eq('project_id', widget.project.id)
            .order('sort_order', ascending: true);
        _customFolders = (cfRows as List)
            .map((e) => CustomProjectFolder(
                  id: e['id'] as String,
                  name: (e['name'] as String?) ?? 'Folder',
                  color: (e['color'] as String?) ?? 'sky',
                ))
            .toList();
      } catch (_) {}

      final loaded = <MediaAssetItem>[];
      const pageSize = 1000;
      var offset = 0;
      while (true) {
        final batch = await sb
            .from('media_assets')
            .select('id, file_name, storage_path, mime_type, size_bytes, category, created_at')
            .eq('project_id', widget.project.id)
            .order('created_at', ascending: true)
            .range(offset, offset + pageSize - 1);
        final rows = batch as List;
        for (final raw in rows) {
          final r = Map<String, dynamic>.from(raw as Map);
          loaded.add(
            MediaAssetItem(
              id: r['id'] as String,
              fileName: (r['file_name'] as String?) ?? 'file',
              storagePath: r['storage_path'] as String,
              mimeType: r['mime_type'] as String?,
              sizeBytes: (r['size_bytes'] as num?)?.toInt(),
              category: r['category'] as String?,
            ),
          );
        }
        if (rows.length < pageSize) break;
        offset += pageSize;
      }

      try {
        var fOffset = 0;
        final folderMap = <String, String?>{};
        while (true) {
          final fBatch = await sb
              .from('media_assets')
              .select('id, folder_id')
              .eq('project_id', widget.project.id)
              .range(fOffset, fOffset + pageSize - 1);
          final fRows = fBatch as List;
          for (final raw in fRows) {
            folderMap[raw['id'] as String] = raw['folder_id'] as String?;
          }
          if (fRows.length < pageSize) break;
          fOffset += pageSize;
        }
        for (final item in loaded) {
          item.folderId = folderMap[item.id];
        }
      } catch (_) {}

      final paths = loaded.map((a) => a.storagePath).toList();
      final signed = await getSignedUrlsChunked(paths);
      for (final item in loaded) {
        item.url = signed[item.storagePath];
      }

      if (!mounted) return;
      setState(() {
        _assets = loaded;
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

  String _categoryLabel(MediaCategory c) {
    final custom = _folderLabels[c.key]?.trim();
    return (custom != null && custom.isNotEmpty) ? custom : c.defaultLabel;
  }

  List<MediaAssetItem> get _filteredAssets {
    final q = _search.trim().toLowerCase();
    return _assets.where((a) {
      if (_filter == 'unsorted' && a.isSorted) return false;
      if (_filter == 'sorted' && !a.isSorted) return false;
      if (_filter.startsWith('folder:')) {
        if (a.folderId != _filter.substring(7)) return false;
      } else if (_filter != 'all' && _filter != 'unsorted' && _filter != 'sorted' && a.category != _filter) {
        return false;
      }
      if (_mediaType == 'video' && !a.isVideo) return false;
      if (_mediaType == 'image' && a.isVideo) return false;
      if (q.isNotEmpty && !a.fileName.toLowerCase().contains(q)) return false;
      return true;
    }).toList();
  }

  int get _unsortedCount => _assets.where((a) => !a.isSorted).length;
  int get _sortedCount => _assets.where((a) => a.isSorted).length;
  int get _finalCount => _assets.where((a) => a.category == MediaCategory.finalSelect.key).length;

  void _selectFilter(String nextFilter) {
    setState(() {
      _filter = nextFilter;
      _currentIndex = 0;
    });
    if (!_isGridView && _pageController.hasClients) {
      _pageController.jumpToPage(0);
    }
  }

  void _goToPage(int targetIdx, int total) {
    if (total == 0) return;
    final clamped = targetIdx.clamp(0, total - 1);
    setState(() => _currentIndex = clamped);
    if (_pageController.hasClients) {
      _pageController.animateToPage(
        clamped,
        duration: const Duration(milliseconds: 180),
        curve: Curves.easeOut,
      );
    }
  }

  Future<void> _moveSingleCategory(MediaAssetItem item, String? catKey) async {
    final prevCat = item.category;
    final prevFolder = item.folderId;
    final prevLen = _filteredAssets.length;

    setState(() {
      item.category = catKey;
      if (catKey == null) item.folderId = null;
    });

    final visible = _filteredAssets;
    if (visible.isEmpty) {
      setState(() => _currentIndex = 0);
    } else if (visible.length < prevLen) {
      final clamped = _currentIndex.clamp(0, visible.length - 1);
      setState(() => _currentIndex = clamped);
      if (_pageController.hasClients) {
        _pageController.jumpToPage(clamped);
      }
    } else if (_currentIndex < visible.length - 1 && _pageController.hasClients) {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 180),
        curve: Curves.easeOut,
      );
    }

    try {
      final patch = <String, dynamic>{'category': catKey};
      if (catKey == null) patch['folder_id'] = null;
      await Supabase.instance.client.from('media_assets').update(patch).eq('id', item.id);
    } catch (e) {
      if (catKey == null && e.toString().contains('folder_id')) {
        await Supabase.instance.client.from('media_assets').update({'category': null}).eq('id', item.id);
        return;
      }
      if (mounted) {
        setState(() {
          item.category = prevCat;
          item.folderId = prevFolder;
        });
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to move: $e'), backgroundColor: AppColors.destructive),
        );
      }
    }
  }

  Future<void> _moveSingleCustomFolder(MediaAssetItem item, String folderId) async {
    final prevFolder = item.folderId;
    final nextFolder = prevFolder == folderId ? null : folderId;
    final prevLen = _filteredAssets.length;

    setState(() => item.folderId = nextFolder);

    final visible = _filteredAssets;
    if (visible.isEmpty) {
      setState(() => _currentIndex = 0);
    } else if (visible.length < prevLen) {
      final clamped = _currentIndex.clamp(0, visible.length - 1);
      setState(() => _currentIndex = clamped);
      if (_pageController.hasClients) {
        _pageController.jumpToPage(clamped);
      }
    } else if (nextFolder != null && _currentIndex < visible.length - 1 && _pageController.hasClients) {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 180),
        curve: Curves.easeOut,
      );
    }

    try {
      await Supabase.instance.client
          .from('media_assets')
          .update({'folder_id': nextFolder})
          .eq('id', item.id);
    } catch (e) {
      if (mounted) {
        setState(() => item.folderId = prevFolder);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to move to folder: $e'), backgroundColor: AppColors.destructive),
        );
      }
    }
  }

  Future<void> _bulkMove({String? categoryKey, String? folderId, bool unsort = false}) async {
    if (_selectedIds.isEmpty || _busyBulk) return;
    setState(() => _busyBulk = true);
    final ids = _selectedIds.toList();
    final sb = Supabase.instance.client;
    try {
      const chunkSize = 200;
      final patch = <String, dynamic>{};
      if (unsort) {
        patch['category'] = null;
        patch['folder_id'] = null;
      } else if (folderId != null) {
        patch['folder_id'] = folderId;
      } else {
        patch['category'] = categoryKey;
      }

      for (var i = 0; i < ids.length; i += chunkSize) {
        final chunk = ids.sublist(i, i + chunkSize > ids.length ? ids.length : i + chunkSize);
        await sb.from('media_assets').update(patch).inFilter('id', chunk);
      }

      setState(() {
        for (final item in _assets) {
          if (_selectedIds.contains(item.id)) {
            if (unsort) {
              item.category = null;
              item.folderId = null;
            } else if (folderId != null) {
              item.folderId = folderId;
            } else {
              item.category = categoryKey;
            }
          }
        }
        _selectedIds.clear();
        _multiSelect = false;
      });
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Bulk move failed: $e'), backgroundColor: AppColors.destructive),
        );
      }
    } finally {
      if (mounted) setState(() => _busyBulk = false);
    }
  }

  Future<void> _openVideo(String? url) async {
    if (url == null) return;
    final uri = Uri.tryParse(url);
    if (uri != null) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    final visible = _filteredAssets;
    final safeIdx = visible.isEmpty ? 0 : _currentIndex.clamp(0, visible.length - 1);
    final current = visible.isEmpty ? null : visible[safeIdx];

    return Scaffold(
      backgroundColor: AppColors.stage,
      appBar: AppBar(
        titleSpacing: 6,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              widget.project.name,
              style: serifDisplayStyle(fontSize: 21),
              overflow: TextOverflow.ellipsis,
            ),
            Text(
              visible.isEmpty
                  ? '0 items'
                  : _isGridView
                      ? '${visible.length} items'
                      : '${safeIdx + 1} / ${visible.length} · ${current?.fileName ?? ""}',
              style: monoStyle(fontSize: 10),
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: () => setState(() => _showSideRail = !_showSideRail),
            tooltip: _showSideRail ? 'Hide folders sidebar' : 'Show folders sidebar',
            icon: Icon(
              _showSideRail ? Icons.menu_open_rounded : Icons.view_sidebar_outlined,
              color: _showSideRail ? AppColors.accent : AppColors.foreground,
              size: 20,
            ),
          ),
          IconButton(
            onPressed: () => setState(() {
              _showSearch = !_showSearch;
              if (!_showSearch && _search.isNotEmpty) {
                _search = '';
                _currentIndex = 0;
              }
            }),
            tooltip: 'Filter filename',
            icon: Icon(
              _showSearch ? Icons.search_off_rounded : Icons.search_rounded,
              color: _showSearch ? AppColors.accent : AppColors.foreground,
              size: 20,
            ),
          ),
          if (_isGridView)
            IconButton(
              onPressed: () => setState(() {
                _multiSelect = !_multiSelect;
                if (!_multiSelect) _selectedIds.clear();
              }),
              tooltip: _multiSelect ? 'Cancel select' : 'Select multiple to move',
              icon: Icon(
                _multiSelect ? Icons.checklist_rtl_rounded : Icons.check_box_outlined,
                color: _multiSelect ? AppColors.accent : AppColors.foreground,
                size: 20,
              ),
            ),
          Padding(
            padding: const EdgeInsets.only(right: 8),
            child: InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: () {
                setState(() {
                  _isGridView = !_isGridView;
                  _multiSelect = false;
                  _selectedIds.clear();
                  if (!_isGridView) {
                    _pageController = PageController(initialPage: safeIdx);
                  }
                });
              },
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
                decoration: BoxDecoration(
                  color: AppColors.panel,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      _isGridView ? Icons.crop_square_rounded : Icons.grid_view_rounded,
                      size: 15,
                      color: AppColors.foreground,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      _isGridView ? 'Single' : 'Grid',
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
        bottom: _showSearch
            ? PreferredSize(
                preferredSize: const Size.fromHeight(48),
                child: Container(
                  color: AppColors.panel,
                  padding: const EdgeInsets.fromLTRB(12, 4, 12, 8),
                  child: SizedBox(
                    height: 36,
                    child: TextField(
                      autofocus: true,
                      onChanged: (v) => setState(() {
                        _search = v;
                        _currentIndex = 0;
                      }),
                      style: const TextStyle(fontSize: 12),
                      decoration: InputDecoration(
                        hintText: 'Search filename (e.g. IMG_9665)…',
                        contentPadding: const EdgeInsets.symmetric(horizontal: 10),
                        prefixIcon: const Icon(Icons.search, size: 16, color: AppColors.mutedForeground),
                        fillColor: AppColors.background,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(8),
                          borderSide: const BorderSide(color: AppColors.border),
                        ),
                      ),
                    ),
                  ),
                ),
              )
            : const PreferredSize(
                preferredSize: Size.fromHeight(1),
                child: Divider(height: 1),
              ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: AppColors.accent))
          : _error != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(_error!, style: const TextStyle(color: AppColors.destructive)),
                        const SizedBox(height: 12),
                        FilledButton(onPressed: _loadWorkspace, child: const Text('Retry')),
                      ],
                    ),
                  ),
                )
              : Column(
                  children: [
                    // Middle Area: Left Vertical Side Rail + Stage (NO horizontal scrolling buttons!)
                    Expanded(
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (_showSideRail) _buildLeftSideRail(),
                          Expanded(
                            child: visible.isEmpty
                                ? Center(
                                    child: Padding(
                                      padding: const EdgeInsets.all(20),
                                      child: Column(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          const Icon(Icons.photo_library_outlined, size: 38, color: AppColors.mutedForeground),
                                          const SizedBox(height: 10),
                                          const Text(
                                            'No items in this folder yet.',
                                            textAlign: TextAlign.center,
                                            style: TextStyle(fontSize: 13, color: AppColors.mutedForeground),
                                          ),
                                          if (_filter != 'all' || _mediaType != 'all' || _search.isNotEmpty) ...[
                                            const SizedBox(height: 10),
                                            TextButton(
                                              onPressed: () {
                                                setState(() {
                                                  _filter = 'all';
                                                  _mediaType = 'all';
                                                  _search = '';
                                                  _currentIndex = 0;
                                                });
                                              },
                                              child: const Text('Show All Media'),
                                            ),
                                          ],
                                        ],
                                      ),
                                    ),
                                  )
                                : _isGridView
                                    ? _buildGridView(visible)
                                    : _buildSingleStage(visible, safeIdx, current),
                          ),
                        ],
                      ),
                    ),
                    // Bottom Action Bar (Single View: 3x2 category buttons + Unsort + custom folders)
                    if (!_isGridView && current != null) _buildBottomActionBar(current),
                    // Bottom Bulk Move Bar (Grid View multi-select)
                    if (_isGridView && _multiSelect && _selectedIds.isNotEmpty) _buildBulkActionBar(),
                  ],
                ),
    );
  }

  Widget _buildLeftSideRail() {
    final screenW = MediaQuery.sizeOf(context).width;
    final railW = screenW >= 600 ? 142.0 : 112.0;

    return Container(
      width: railW,
      decoration: const BoxDecoration(
        color: AppColors.sidebar,
        border: Border(right: BorderSide(color: AppColors.border)),
      ),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(6, 8, 6, 12),
        children: [
          const _RailHeading('STATUS'),
          _SideFilterButton(
            label: 'All',
            count: _assets.length,
            icon: Icons.collections_outlined,
            active: _filter == 'all',
            onTap: () => _selectFilter('all'),
          ),
          _SideFilterButton(
            label: 'Unsorted',
            count: _unsortedCount,
            icon: Icons.inbox_outlined,
            active: _filter == 'unsorted',
            onTap: () => _selectFilter('unsorted'),
          ),
          _SideFilterButton(
            label: 'Sorted',
            count: _sortedCount,
            icon: Icons.done_all_rounded,
            dotColor: AppColors.success,
            active: _filter == 'sorted',
            onTap: () => _selectFilter('sorted'),
          ),
          const SizedBox(height: 8),
          const _RailHeading('FOLDERS'),
          for (final c in MediaCategory.values)
            _SideFilterButton(
              label: _categoryLabel(c),
              count: _assets.where((a) => a.category == c.key).length,
              icon: c.icon,
              dotColor: c.color,
              active: _filter == c.key,
              onTap: () => _selectFilter(c.key),
            ),
          if (_customFolders.isNotEmpty) ...[
            const SizedBox(height: 8),
            const _RailHeading('ALBUMS / TAGS'),
            for (final f in _customFolders)
              _SideFilterButton(
                label: f.name,
                count: _assets.where((a) => a.folderId == f.id).length,
                dotColor: folderColorFromName(f.color),
                active: _filter == 'folder:${f.id}',
                onTap: () => _selectFilter('folder:${f.id}'),
              ),
          ],
          const SizedBox(height: 8),
          const _RailHeading('MEDIA'),
          _SideFilterButton(
            label: 'All Media',
            count: _assets.length,
            icon: Icons.perm_media_outlined,
            active: _mediaType == 'all',
            accentColor: AppColors.gold,
            onTap: () => setState(() {
              _mediaType = 'all';
              _currentIndex = 0;
            }),
          ),
          _SideFilterButton(
            label: 'Photos',
            count: _assets.where((a) => !a.isVideo).length,
            icon: Icons.photo_outlined,
            active: _mediaType == 'image',
            accentColor: AppColors.gold,
            onTap: () => setState(() {
              _mediaType = 'image';
              _currentIndex = 0;
            }),
          ),
          _SideFilterButton(
            label: 'Videos',
            count: _assets.where((a) => a.isVideo).length,
            icon: Icons.videocam_outlined,
            active: _mediaType == 'video',
            accentColor: AppColors.gold,
            onTap: () => setState(() {
              _mediaType = 'video';
              _currentIndex = 0;
            }),
          ),
        ],
      ),
    );
  }

  Widget _buildGridView(List<MediaAssetItem> visible) {
    final cols = _showSideRail ? 2 : 3;
    return GridView.builder(
      padding: const EdgeInsets.all(8),
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: cols,
        mainAxisSpacing: 8,
        crossAxisSpacing: 8,
        childAspectRatio: 0.86,
      ),
      itemCount: visible.length,
      itemBuilder: (_, idx) {
        final item = visible[idx];
        final cat = MediaCategory.fromKey(item.category);
        final isChecked = _selectedIds.contains(item.id);
        return GestureDetector(
          onLongPress: () {
            setState(() {
              _multiSelect = true;
              _selectedIds.add(item.id);
            });
          },
          onTap: () {
            if (_multiSelect) {
              setState(() {
                if (isChecked) {
                  _selectedIds.remove(item.id);
                } else {
                  _selectedIds.add(item.id);
                }
              });
            } else {
              setState(() {
                _currentIndex = idx;
                _isGridView = false;
                _pageController = PageController(initialPage: idx);
              });
            }
          },
          child: Container(
            decoration: BoxDecoration(
              color: AppColors.panel,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(
                color: isChecked ? AppColors.accent : AppColors.border,
                width: isChecked ? 2 : 1,
              ),
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              children: [
                Expanded(
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      if (item.isVideo)
                        const Center(
                          child: Icon(Icons.play_circle_outline_rounded, size: 32, color: AppColors.mutedForeground),
                        )
                      else if (item.url != null)
                        CachedNetworkImage(
                          imageUrl: item.url!,
                          memCacheWidth: 380,
                          fit: BoxFit.cover,
                          placeholder: (_, _) => Container(color: AppColors.panelElevated),
                          errorWidget: (_, _, _) => const Icon(Icons.broken_image_outlined),
                        )
                      else
                        Container(color: AppColors.panelElevated),
                      if (_multiSelect)
                        Positioned(
                          top: 6,
                          left: 6,
                          child: Container(
                            width: 22,
                            height: 22,
                            decoration: BoxDecoration(
                              color: isChecked ? AppColors.accent : Colors.black54,
                              borderRadius: BorderRadius.circular(6),
                              border: Border.all(color: Colors.white54),
                            ),
                            child: isChecked ? const Icon(Icons.check, size: 14, color: Colors.white) : null,
                          ),
                        ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 5),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          item.fileName,
                          style: monoStyle(fontSize: 9),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      if (cat != null)
                        Container(
                          width: 7,
                          height: 7,
                          decoration: BoxDecoration(color: cat.color, shape: BoxShape.circle),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildSingleStage(List<MediaAssetItem> visible, int safeIdx, MediaAssetItem? current) {
    final currentCat = current != null ? MediaCategory.fromKey(current.category) : null;
    final currentFolder = current?.folderId != null
        ? _customFolders.where((f) => f.id == current!.folderId).firstOrNull
        : null;

    return Stack(
      children: [
        PageView.builder(
          controller: _pageController,
          itemCount: visible.length,
          onPageChanged: (i) => setState(() => _currentIndex = i),
          itemBuilder: (_, idx) {
            final item = visible[idx];
            if (item.isVideo) {
              return Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.movie_creation_outlined, size: 60, color: AppColors.accent),
                    const SizedBox(height: 10),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      child: Text(
                        item.fileName,
                        style: monoStyle(fontSize: 12, color: AppColors.foreground),
                        textAlign: TextAlign.center,
                      ),
                    ),
                    const SizedBox(height: 14),
                    FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: AppColors.accent),
                      onPressed: () => _openVideo(item.url),
                      icon: const Icon(Icons.play_arrow_rounded),
                      label: const Text('Play Video'),
                    ),
                  ],
                ),
              );
            }
            if (item.url == null) {
              return const Center(child: CircularProgressIndicator(color: AppColors.accent));
            }
            return InteractiveViewer(
              minScale: 1.0,
              maxScale: 4.0,
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(8),
                  child: CachedNetworkImage(
                    imageUrl: item.url!,
                    fit: BoxFit.contain,
                    placeholder: (_, _) => const Center(
                      child: CircularProgressIndicator(color: AppColors.accent, strokeWidth: 2),
                    ),
                    errorWidget: (_, _, _) => const Icon(Icons.broken_image_outlined, size: 42),
                  ),
                ),
              ),
            );
          },
        ),
        // Current Status Tag (Top Left)
        if (current != null)
          Positioned(
            top: 8,
            left: 8,
            right: 8,
            child: IgnorePointer(
              child: Wrap(
                spacing: 6,
                runSpacing: 4,
                children: [
                  if (currentCat != null)
                    _StageStatusBadge(
                      label: _categoryLabel(currentCat),
                      color: currentCat.color,
                      icon: currentCat.icon,
                    )
                  else
                    const _StageStatusBadge(
                      label: 'Unsorted',
                      color: AppColors.mutedForeground,
                      icon: Icons.inbox_outlined,
                    ),
                  if (currentFolder != null)
                    _StageStatusBadge(
                      label: currentFolder.name,
                      color: folderColorFromName(currentFolder.color),
                    ),
                ],
              ),
            ),
          ),
        // Previous Photo Button
        if (safeIdx > 0)
          Positioned(
            left: 6,
            top: 0,
            bottom: 0,
            child: Center(
              child: _StageArrowButton(
                icon: Icons.chevron_left_rounded,
                onTap: () => _goToPage(safeIdx - 1, visible.length),
              ),
            ),
          ),
        // Next Photo Button
        if (safeIdx < visible.length - 1)
          Positioned(
            right: 6,
            top: 0,
            bottom: 0,
            child: Center(
              child: _StageArrowButton(
                icon: Icons.chevron_right_rounded,
                onTap: () => _goToPage(safeIdx + 1, visible.length),
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildBottomActionBar(MediaAssetItem current) {
    final target = widget.project.targetPhotosNo;
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.panel,
        border: Border(top: BorderSide(color: AppColors.border)),
      ),
      padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Progress & Quick Unsort Row
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            target != null ? 'TARGET SELECTION' : 'SORTED PROGRESS',
                            style: const TextStyle(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 1.1,
                              color: AppColors.mutedForeground,
                            ),
                          ),
                          Text(
                            target != null ? '$_finalCount / $target' : '$_sortedCount / ${_assets.length}',
                            style: monoStyle(fontSize: 10.5, color: AppColors.foreground),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(4),
                        child: LinearProgressIndicator(
                          value: target != null
                              ? (target > 0 ? (_finalCount / target).clamp(0.0, 1.0) : 0)
                              : (_assets.isNotEmpty ? (_sortedCount / _assets.length).clamp(0.0, 1.0) : 0),
                          backgroundColor: AppColors.background,
                          color: AppColors.accent,
                          minHeight: 4,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                _MovePill(
                  label: 'Unsort',
                  icon: Icons.restart_alt_rounded,
                  color: current.isSorted ? AppColors.foreground : AppColors.mutedForeground,
                  active: !current.isSorted,
                  onTap: current.isSorted ? () => _moveSingleCategory(current, null) : null,
                ),
              ],
            ),
            const SizedBox(height: 8),
            // All 6 Category Tap Buttons (3x2 grid — zero sideways scroll)
            for (var rowIdx = 0; rowIdx < 2; rowIdx++) ...[
              Row(
                children: [
                  for (var colIdx = 0; colIdx < 3; colIdx++) ...[
                    if (colIdx > 0) const SizedBox(width: 6),
                    Expanded(
                      child: Builder(
                        builder: (_) {
                          final c = MediaCategory.values[rowIdx * 3 + colIdx];
                          return _CategoryTapTile(
                            label: _categoryLabel(c),
                            icon: c.icon,
                            color: c.color,
                            active: current.category == c.key,
                            onTap: () => _moveSingleCategory(current, c.key),
                          );
                        },
                      ),
                    ),
                  ],
                ],
              ),
              if (rowIdx == 0) const SizedBox(height: 6),
            ],
            if (_customFolders.isNotEmpty) ...[
              const SizedBox(height: 7),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                alignment: WrapAlignment.center,
                children: [
                  for (final f in _customFolders)
                    _MovePill(
                      label: f.name,
                      color: folderColorFromName(f.color),
                      active: current.folderId == f.id,
                      onTap: () => _moveSingleCustomFolder(current, f.id),
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildBulkActionBar() {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
      decoration: const BoxDecoration(
        color: AppColors.panel,
        border: Border(top: BorderSide(color: AppColors.border)),
      ),
      child: SafeArea(
        top: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'MOVE ${_selectedIds.length} SELECTED TO:',
              style: const TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w700,
                letterSpacing: 1.2,
                color: AppColors.mutedForeground,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final c in MediaCategory.values)
                  _MovePill(
                    label: _categoryLabel(c),
                    icon: c.icon,
                    color: c.color,
                    onTap: _busyBulk ? null : () => _bulkMove(categoryKey: c.key),
                  ),
                for (final f in _customFolders)
                  _MovePill(
                    label: f.name,
                    color: folderColorFromName(f.color),
                    onTap: _busyBulk ? null : () => _bulkMove(folderId: f.id),
                  ),
                _MovePill(
                  label: 'Unsorted',
                  icon: Icons.restart_alt_rounded,
                  color: AppColors.mutedForeground,
                  onTap: _busyBulk ? null : () => _bulkMove(unsort: true),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _RailHeading extends StatelessWidget {
  final String text;
  const _RailHeading(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(6, 4, 6, 4),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 9,
          fontWeight: FontWeight.w800,
          letterSpacing: 1.2,
          color: AppColors.mutedForeground,
        ),
      ),
    );
  }
}

class _SideFilterButton extends StatelessWidget {
  final String label;
  final int count;
  final IconData? icon;
  final Color? dotColor;
  final Color? accentColor;
  final bool active;
  final VoidCallback onTap;

  const _SideFilterButton({
    required this.label,
    required this.count,
    this.icon,
    this.dotColor,
    this.accentColor,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final activeBg = (accentColor ?? AppColors.accent).withValues(alpha: 0.22);
    final activeBorder = accentColor ?? AppColors.accent;
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Material(
        color: active ? activeBg : AppColors.panel,
        borderRadius: BorderRadius.circular(9),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(9),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 7),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(9),
              border: Border.all(
                color: active ? activeBorder : AppColors.border,
                width: active ? 1.3 : 1,
              ),
            ),
            child: Row(
              children: [
                if (icon != null) ...[
                  Icon(
                    icon,
                    size: 13,
                    color: active ? activeBorder : (dotColor ?? AppColors.mutedForeground),
                  ),
                  const SizedBox(width: 5),
                ] else if (dotColor != null) ...[
                  Container(
                    width: 7,
                    height: 7,
                    decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
                  ),
                  const SizedBox(width: 5),
                ],
                Expanded(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: active ? FontWeight.w700 : FontWeight.w600,
                      color: active ? AppColors.foreground : AppColors.mutedForeground,
                    ),
                  ),
                ),
                const SizedBox(width: 3),
                Text(
                  '$count',
                  style: monoStyle(
                    fontSize: 9.5,
                    color: active ? AppColors.foreground : AppColors.mutedForeground,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _StageStatusBadge extends StatelessWidget {
  final String label;
  final Color color;
  final IconData? icon;

  const _StageStatusBadge({
    required this.label,
    required this.color,
    this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.sidebar.withValues(alpha: 0.88),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: color.withValues(alpha: 0.65)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 12, color: color),
            const SizedBox(width: 4),
          ] else ...[
            Container(width: 6, height: 6, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
            const SizedBox(width: 5),
          ],
          Text(
            label,
            style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: color),
          ),
        ],
      ),
    );
  }
}

class _StageArrowButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;

  const _StageArrowButton({required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.panel.withValues(alpha: 0.78),
      shape: const CircleBorder(),
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onTap,
        child: Container(
          width: 34,
          height: 34,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(color: AppColors.border),
          ),
          child: Icon(icon, size: 22, color: AppColors.foreground),
        ),
      ),
    );
  }
}

class _CategoryTapTile extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color color;
  final bool active;
  final VoidCallback onTap;

  const _CategoryTapTile({
    required this.label,
    required this.icon,
    required this.color,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: color.withValues(alpha: active ? 0.28 : 0.12),
      borderRadius: BorderRadius.circular(11),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(11),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(11),
            border: Border.all(
              color: color.withValues(alpha: active ? 0.95 : 0.35),
              width: active ? 1.6 : 1,
            ),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 17, color: color),
              const SizedBox(height: 3),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w700,
                  color: color,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _MovePill extends StatelessWidget {
  final String label;
  final IconData? icon;
  final Color color;
  final bool active;
  final VoidCallback? onTap;

  const _MovePill({
    required this.label,
    this.icon,
    required this.color,
    this.active = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: color.withValues(alpha: active ? 0.25 : 0.12),
      borderRadius: BorderRadius.circular(9),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(9),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(9),
            border: Border.all(
              color: color.withValues(alpha: active ? 0.95 : 0.35),
              width: active ? 1.5 : 1,
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(icon, size: 14, color: color),
                const SizedBox(width: 5),
              ] else ...[
                Container(width: 7, height: 7, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
                const SizedBox(width: 5),
              ],
              Text(
                label,
                style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: color),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
