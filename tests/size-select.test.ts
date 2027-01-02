import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("tapping a custom size option prevents its enclosing label from reopening the trigger", async () => {
  const source = await readFile(new URL("../app/components/size-select.tsx", import.meta.url), "utf8");
  const option = source.slice(source.indexOf('role="option"'));
  assert.match(option, /onClick=\{\(event\) => \{[\s\S]*?event\.preventDefault\(\);\s*chooseOption\(option\);/);
  assert.match(option, /onKeyDown=\{\(event\) => handleOptionKeyDown\(event, index\)\}/);
});
