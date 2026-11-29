May MiniMart - update v2.7.13
=============================

What's new
1) Shelf-tag label style ("แบบป้ายห้าง") - Print labels page
   - New yellow button "จัดแบบป้ายห้าง": name on top, big price on the
     right with small ".00" stacked right above "บาท", product size at the
     bottom-left (e.g. 60ML.), barcode at the bottom.
   - Size is read automatically from the product name (60ml -> 60ML.,
     700 มล. -> 700ML., 5กก -> 5KG., 85g -> 85G., 13ชิ้น -> 13 ชิ้น).
     Override per item in the print queue (remembered per product on this
     device). Option "ตัดปริมาณออกจากชื่อ" removes the size from the name.
   - Checkbox "แสดง .00" turns the decimals on/off (prices with satang,
     e.g. 32.50, always show the decimals to avoid wrong prices).
   - Size can be dragged/resized like name/price/barcode; layouts are
     remembered per paper size. Works for 1 or 2 labels per sticker.
2) Customer display idle screen
   - The POS tablet now re-reads shop settings by itself every ~2 minutes
     (and when the screen wakes up). Changes made from the owner's phone
     (idle screen style, logo, ads) reach the customer display without
     logging in again on the POS.
   - Tapping an idle style (Festive / Clean / Slideshow / Classic) saves
     immediately.
   - The delivery motorcycle now rides forward (left to right) and the
     exhaust drifts behind it (it used to ride backwards).
   - Fixed: changing customer-display ads sometimes did not reach the display.
3) Login PIN pad: digits were white (invisible) in light mode - now dark.

Files to upload (replace in the GitHub repo root)
- display.js
- idle.js
- index.html
- sw.js

Apps Script: NO change needed.

After uploading, reopen the app - version shows 2.7.13.
