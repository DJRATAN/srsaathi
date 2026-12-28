import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

class AppColors {
  // SRsaathi Brand Identity — Burgundy, Magenta, Champagne Gold & Darkroom Plum
  static const Color brandPrimary = Color(0xFF800033);
  static const Color brandSecondary = Color(0xFFC2185B);
  static const Color gold = Color(0xFFD99A32);
  static const Color brandDark = Color(0xFF250A19);

  // Darkroom & App Surfaces (Burgundy identity with Champagne Gold accents)
  static const Color background = Color(0xFF160A12);
  static const Color panel = Color(0xFF250A19);
  static const Color panelElevated = Color(0xFF361326);
  static const Color sidebar = Color(0xFF800033);
  static const Color stage = Color(0xFF160A12);

  // Light Ivory Surfaces (for Final Albums / Flipbooks)
  static const Color ivoryBackground = Color(0xFFFAF7F5);
  static const Color ivoryCard = Color(0xFFFFFFFF);
  static const Color ivoryBorder = Color(0xFFE9E1E5);

  static const Color foreground = Color(0xFFFAF7F5);
  static const Color mutedForeground = Color(0xFFC8B4BF);

  static const Color accent = Color(0xFFC2185B);
  static const Color success = Color(0xFF10B981);
  static const Color warning = Color(0xFFD99A32);
  static const Color destructive = Color(0xFFEF4444);

  static const Color border = Color(0xFF4B2639);
}

ThemeData buildSrsaathiTheme() {
  final baseText = ThemeData.dark().textTheme.apply(
        fontFamily: GoogleFonts.inter().fontFamily,
        bodyColor: AppColors.foreground,
        displayColor: AppColors.foreground,
      );

  final jakartaHeading = GoogleFonts.plusJakartaSans();

  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: AppColors.background,
    colorScheme: const ColorScheme.dark(
      surface: AppColors.panel,
      primary: AppColors.brandPrimary,
      secondary: AppColors.gold,
      onPrimary: Colors.white,
      onSecondary: AppColors.brandDark,
      onSurface: AppColors.foreground,
      error: AppColors.destructive,
    ),
    textTheme: baseText.copyWith(
      headlineLarge: jakartaHeading.copyWith(fontWeight: FontWeight.w700, color: AppColors.foreground),
      headlineMedium: jakartaHeading.copyWith(fontWeight: FontWeight.w700, color: AppColors.foreground),
      titleLarge: jakartaHeading.copyWith(fontWeight: FontWeight.w700, color: AppColors.foreground),
      titleMedium: jakartaHeading.copyWith(fontWeight: FontWeight.w600, color: AppColors.foreground),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.brandPrimary,
      foregroundColor: Colors.white,
      elevation: 0,
      scrolledUnderElevation: 0,
      surfaceTintColor: Colors.transparent,
    ),
    cardTheme: CardThemeData(
      color: AppColors.panel,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppColors.border),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: AppColors.panel,
      hintStyle: const TextStyle(color: AppColors.mutedForeground, fontSize: 13),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: AppColors.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: AppColors.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: AppColors.gold, width: 1.5),
      ),
    ),
    dividerColor: AppColors.border,
  );
}

TextStyle serifDisplayStyle({double fontSize = 26, Color? color}) {
  return GoogleFonts.playfairDisplay(
    fontSize: fontSize,
    fontStyle: FontStyle.italic,
    fontWeight: FontWeight.w600,
    color: color ?? AppColors.foreground,
  );
}

TextStyle monoStyle({double fontSize = 11, Color? color}) {
  return GoogleFonts.inter(
    fontSize: fontSize,
    fontWeight: FontWeight.w600,
    fontFeatures: const [FontFeature.tabularFigures()],
    color: color ?? AppColors.mutedForeground,
  );
}
