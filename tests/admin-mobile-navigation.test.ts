import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("mobile Admin navigation keeps three daily tabs and an accessible More drawer", async () => {
  const root = new URL("../", import.meta.url);
  const dashboard = await readFile(new URL("app/admin/admin-dashboard.tsx", root), "utf8");
  const styles = await readFile(new URL("app/admin/admin-navigation.css", root), "utf8");
  const globalStyles = await readFile(new URL("app/globals.css", root), "utf8");

  assert.match(dashboard, /useOverlayDialog<HTMLElement>\(adminMenuOpen/);
  assert.match(dashboard, /admin-mobile-drawer[^\n]+role="dialog" aria-modal="true"/);
  assert.match(dashboard, /navGroups\.slice\(1\)/);
  assert.match(dashboard, /if \(!changeTab\(nextTab\)\) return;/);
  assert.match(dashboard, /className="admin-mobile-daily"[^\n]+inert=\{adminMenuOpen\}/);
  assert.match(dashboard, /dailyNav\.map/);
  assert.match(dashboard, /<DailyNavIcon id="more" \/>/);
  assert.match(globalStyles, /\.admin-mobile-drawer \{ position: fixed/);
  assert.match(styles, /\.admin-mobile-daily \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(styles, /scroll-padding-bottom: calc\(84px \+ env\(safe-area-inset-bottom, 0px\)\)/);
});
