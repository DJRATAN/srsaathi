import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:srsaathi_mobile/core/config.dart';
import 'package:srsaathi_mobile/core/theme.dart';
import 'package:srsaathi_mobile/widgets/brand_logo.dart';

void main() {
  testWidgets('SRsaathi brand header and theme render cleanly', (WidgetTester tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildSrsaathiTheme(),
        home: const Scaffold(
          body: Center(
            child: BrandHeaderTitle(subtitle: 'Client Portal'),
          ),
        ),
      ),
    );

    expect(find.text('SRsaathi'), findsOneWidget);
    expect(find.text('CLIENT PORTAL'), findsOneWidget);
    expect(MediaCategory.values.length, 6);
  });
}
