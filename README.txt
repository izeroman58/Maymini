May MiniMart - update v2.7.36
=============================

Files (copy to the GitHub Pages repo root, replace existing):
  display.js, index.html, people.js, scanner.js, sw.js

Apps Script: NO change needed.

What's new
----------
1. Bluetooth SPP scanner: the device chooser no longer shows an empty list
   (filter removed). If nothing is found, a message explains how to pair first.
   More > Barcode scanner now shows the raw data received from the scanner
   (helps check that the scanner is really sending).
2. Customer display ads (right side): YouTube links, including Shorts (vertical
   clips), can be added in the ad settings. Clips play cropped, without title or
   buttons, muted unless display sound is on, then move to the next ad / loop.
   The QR payment screen is not affected; the clip resumes after payment.
   Scanning items no longer restarts the ad video.
3. On-screen keyboard (Android tablet / phone):
   - Customer picker on the POS: the search box is no longer hidden behind
     Chrome's key/card/location bar above the keyboard.
   - Customers page: while the keyboard is open, the header, summary cards and
     sort buttons are hidden and the search box moves to the top, so results
     stay above the keyboard. Everything returns when the keyboard closes.

After uploading: open the POS once (new version loads automatically).
Do NOT clear browser data while "รอส่ง N บิล" is shown.
