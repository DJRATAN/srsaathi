import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class AppConfig {
  static const String supabaseUrl = 'https://mnxuaphlenraikhlengq.supabase.co';
  static const String supabaseAnonKey = 'sb_publishable_DsjMu7Y64Vadcnd5nLmaPw_ZsiIxRux';
}

enum MediaCategory {
  finalSelect('final', 'Final Select', '1'),
  mustEdit('must_edit', 'Must Edit', '2'),
  shortlist('shortlist', 'Shortlist', '3'),
  reject('reject', 'Reject', '4'),
  reel('reel', 'Reel Clip', '5'),
  album('album', 'Album Photo', '6');

  final String key;
  final String defaultLabel;
  final String shortKey;
  const MediaCategory(this.key, this.defaultLabel, this.shortKey);

  static MediaCategory? fromKey(String? raw) {
    if (raw == null) return null;
    for (final v in MediaCategory.values) {
      if (v.key == raw) return v;
    }
    return null;
  }

  Color get color {
    switch (this) {
      case MediaCategory.finalSelect:
        return const Color(0xFFFB7185);
      case MediaCategory.mustEdit:
        return const Color(0xFFFBBF24);
      case MediaCategory.shortlist:
        return const Color(0xFFFACC15);
      case MediaCategory.reject:
        return const Color(0xFFF87171);
      case MediaCategory.reel:
        return const Color(0xFF38BDF8);
      case MediaCategory.album:
        return const Color(0xFF34D399);
    }
  }

  IconData get icon {
    switch (this) {
      case MediaCategory.finalSelect:
        return Icons.star_rounded;
      case MediaCategory.mustEdit:
        return Icons.local_fire_department_rounded;
      case MediaCategory.shortlist:
        return Icons.favorite_rounded;
      case MediaCategory.reject:
        return Icons.close_rounded;
      case MediaCategory.reel:
        return Icons.movie_creation_outlined;
      case MediaCategory.album:
        return Icons.photo_album_outlined;
    }
  }
}

Color folderColorFromName(String? name) {
  switch (name) {
    case 'rose':
      return const Color(0xFFFB7185);
    case 'amber':
      return const Color(0xFFFBBF24);
    case 'yellow':
      return const Color(0xFFFACC15);
    case 'emerald':
      return const Color(0xFF34D399);
    case 'violet':
      return const Color(0xFFA78BFA);
    case 'red':
      return const Color(0xFFF87171);
    default:
      return const Color(0xFF38BDF8);
  }
}

Future<Map<String, String>> getSignedUrlsChunked(
  List<String> paths, {
  int expiresInSeconds = 3600,
}) async {
  if (paths.isEmpty) return {};
  final storage = Supabase.instance.client.storage.from('media');
  final map = <String, String>{};
  const chunkSize = 100;
  final chunks = <List<String>>[];
  for (var i = 0; i < paths.length; i += chunkSize) {
    chunks.add(paths.sublist(i, i + chunkSize > paths.length ? paths.length : i + chunkSize));
  }

  const concurrency = 4;
  for (var i = 0; i < chunks.length; i += concurrency) {
    final wave = chunks.sublist(i, i + concurrency > chunks.length ? chunks.length : i + concurrency);
    String? firstError;
    final results = await Future.wait(
      wave.map((chunk) => storage.createSignedUrlsResult(chunk, expiresInSeconds)),
    );
    for (final rows in results) {
      for (final row in rows) {
        switch (row) {
          case SignedUrlSuccess(:final path, :final signedUrl):
            if (path.isNotEmpty && signedUrl.isNotEmpty) {
              map[path] = signedUrl;
            }
          case SignedUrlFailure(:final error):
            firstError ??= error;
        }
      }
    }
    if (map.isEmpty && paths.isNotEmpty && firstError != null) {
      throw Exception(firstError);
    }
  }
  return map;
}
