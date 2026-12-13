May MiniMart - update v2.7.37
=============================

Files (copy to the GitHub Pages repo root, replace existing):
  index.html, pos.js, scanner.js, sw.js

Apps Script: NO change needed.

What's new
----------
1. POS top bar icons: long-press (~0.5 s, the tablet vibrates) then drag left/right
   now works with a finger on Android tablets (Chrome cancelled the drag as a
   scroll before). Release to save the new order. Normal taps work as before.
2. Bluetooth SPP barcode scanner reconnects by itself after the scanner turns off /
   sleeps (Android does not report the disconnect; the app now detects it).
   - Retries about every 3 s while the app is on screen; stops while the screen is
     off or another app is in front, and retries at once when you come back.
   - Small badge on the red POS bar next to the page title:
       grey barcode icon  = waiting for the scanner (connects by itself)
       orange "แตะเชื่อม" = Chrome forgot the scanner permission; tap it and pick
                            the scanner once (no need to open settings).
   - The first scan right after the scanner wakes may be missed; scan again
     after 2-3 seconds.

After uploading: open the POS once (new version loads automatically).
Do NOT clear browser data while "รอส่ง N บิล" is shown.
