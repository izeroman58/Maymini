May MiniMart - update v2.7.34
=============================

Web files (copy to the GitHub Pages repo root, replace existing):
  display.js, index.html, logic.js, people.js, pos.js, printer.js, services.js, sw.js

Apps Script: YES - replace BOTH files
  apps-script/Logic.gs -> paste over Logic.gs
  apps-script/Code.gs  -> paste over Code.gs
  Then Deploy > Manage deployments > (edit) > New version > Deploy (URL stays the same).

What's new
----------
1. Merge two customer records (same person, two names) - owner only:
   customer detail > "รวม" > pick the other name > confirm. Points, credit, total spent,
   visits, old bills, history and installments move to the kept record; the other is
   deleted. Runs once on Google (reads only the customer column of the receipts sheet);
   normal selling is not slowed.
2. Mobile top-up (AIS/True/dtac/NT) can notify the owner (pending jobs + push/email):
   Services settings > Owner notification > tick "แจ้งเจ้าของเมื่อเติมเงินมือถือ".
3. Customer display YouTube: title bar / logo pushed out of view, taps no longer pause
   or show YouTube controls, playback continues.
4. Customer picker on tablets: when the on-screen keyboard is open the window moves up
   and the matching names are shown above the search box.
5. POS top bar: long-press an icon (~0.5 s) and drag left/right to reorder (saved per
   device; reset in menu > POS > "เรียงไอคอนแถบบนแบบเดิม"). Icons slightly bigger with
   more spacing on tablets/computers.
6. USB receipt printer: reconnects automatically after the tablet sleeps / USB drops
   (retry on print or drawer, on reconnect event and when the screen turns back on).

After uploading: open the POS once; customer displays reload themselves.
