May MiniMart - update v2.7.35
=============================

Files (copy to the GitHub Pages repo root, replace existing):
  index.html, printer.js, scanner.js, sw.js

Apps Script: NO change needed.

What's new
----------
1. Barcode scanner with the Thai on-screen keyboard: digits 6 and 7 (Thai vowels
   that Android drops) are restored automatically when exactly one product in the
   shop matches (EAN check digit verified).
2. Barcode scanner in Bluetooth SPP mode (Chrome Android 138+): More > Barcode scanner >
   "เชื่อมเครื่องยิง Bluetooth SPP". The scanner sends data directly (not as a
   keyboard) -> keyboard language does not matter and the on-screen keyboard shows
   normally. Reconnects automatically. Steps: scan "Bluetooth SPP Mode" in the scanner
   manual, re-pair the scanner in Android Bluetooth settings, then connect in the app.
   The Bluetooth printer (direct mode) will not take the scanner's port.

After uploading: open the POS once.
