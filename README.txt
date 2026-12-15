May MiniMart - update v2.7.38
=============================

Web files (copy to the GitHub Pages repo root, replace existing):
  index.html, people.js, logic.js, sw.js

Apps Script: YES - update needed
  apps-script/Code.gs  -> replace Code.gs
  apps-script/Logic.gs -> replace Logic.gs   (must be identical to logic.js)
  Then Deploy > Manage deployments > Edit > Version: New version > Deploy
  (same URL, nothing to change on the devices).
  Without the Apps Script update: the new layout works, but monthly amounts
  and the full purchase history cannot load.

What's new
----------
1. Customers page, new compact layout:
   - Tablet / PC (>= 700 px): table  Customer | Spent this period | Total spent |
     Owed | Points. Tap a column header to sort by it.
   - Phone: compact card - name + big number on the right, below 3 small cells
     (total spent | owed | points). The big number follows the selected tab
     (spent / owed / points).
   - 4 summary cards: spent this period, customers, total owed, points.
2. Period selector (all-time, each of the last 12 months, last 3/6 months,
   this year / last year, custom month range) - for the list and for the
   customer ranking image ("ประจำเดือนธันวาคม 2569" is printed under the title;
   {period} can be used in the sub-text). Refunds are subtracted.
   Server reads only the date range and 4 columns of Orders; results are cached.
3. "Top spenders" tab: total spent is the big number, owed is a small red tag.
4. Customer detail > movement history now includes the last 40 purchases of every
   payment type (cash / transfer / welfare / mixed, refunds marked), not only
   credit and points. Tap a row to open the receipt.
5. Fix: the customers list no longer redraws itself (hidden error) while the
   ranking image page is open.

After uploading: open the POS once (new version loads automatically).
Do NOT clear browser data while "รอส่ง N บิล" is shown.
