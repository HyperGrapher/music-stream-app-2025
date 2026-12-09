import assert from "node:assert/strict";
import { test } from "node:test";

import { findRisks } from "./check-migrations.mjs";

test("flags destructive statements and NOT NULL columns without a default", () => {
  assert.deepEqual(findRisks('DELETE FROM "x";'), ["DELETE FROM"]);
  assert.deepEqual(findRisks('ALTER TABLE a DROP COLUMN b;'), ["DROP COLUMN"]);
  assert.deepEqual(findRisks('ALTER TABLE a ADD COLUMN "k" TEXT NOT NULL;'), ["ADD COLUMN ... NOT NULL without DEFAULT"]);
});
test("allows safe changes, defaults, comments and an explicit reason", () => {
  assert.deepEqual(findRisks('CREATE INDEX i ON a(b);\nALTER TABLE a ADD COLUMN "k" INT NOT NULL DEFAULT 0;'), []);
  assert.deepEqual(findRisks('-- DROP TABLE mentioned in a comment\nCREATE TABLE t(id INT);'), []);
  assert.deepEqual(findRisks('-- destructive-ok: table is empty in production\nDELETE FROM "x";'), []);
});
