import { beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { and, eq } from "drizzle-orm";
import { claimRevision, releaseRevision } from "./revision";
import * as schema from "./schema";

const MIGRATION = readFileSync(new URL("../../drizzle/0001_schema.sql", import.meta.url), "utf8");

let sqlite: Database;

let db: never;

function revisionOf(profile: string): string | undefined {
  const row = sqlite
    .query("SELECT value FROM profile_meta WHERE profile = ? AND key = 'revision'")
    .get(profile) as { value: string } | null;
  return row?.value;
}

beforeEach(() => {
  sqlite = new Database(":memory:");
  for (const stmt of MIGRATION.split("--> statement-breakpoint")) sqlite.run(stmt);
  db = drizzle(sqlite, { schema }) as never;
  sqlite.run("INSERT INTO profile_meta (profile, key, value) VALUES ('p', 'revision', '5')");
});

describe("claimRevision (compare-and-swap)", () => {
  test("succeeds when the expected revision matches, and bumps it", async () => {
    await claimRevision(db, "p", 5, 6);
    expect(revisionOf("p")).toBe("6");
  });

  test("of two writers holding the same revision exactly one wins", async () => {
    await claimRevision(db, "p", 5, 6);
    await expect(claimRevision(db, "p", 5, 6)).rejects.toThrow(/changed elsewhere \(now revision 6\)/);
    expect(revisionOf("p")).toBe("6");
  });

  test("a stale writer is rejected before it can write anything", async () => {
    sqlite.run("UPDATE profile_meta SET value = '9' WHERE profile = 'p' AND key = 'revision'");
    await expect(claimRevision(db, "p", 5, 6)).rejects.toThrow(/now revision 9/);
    expect(revisionOf("p")).toBe("9");
  });

  test("a brand-new profile (no revision row yet) is allowed through", async () => {
    await claimRevision(db, "fresh", 0, 1);
    expect(revisionOf("fresh")).toBeUndefined();
  });

  test("tolerates a revision stored as text with leading zeros", async () => {
    sqlite.run("UPDATE profile_meta SET value = '005' WHERE profile = 'p' AND key = 'revision'");
    await claimRevision(db, "p", 5, 6);
    expect(revisionOf("p")).toBe("6");
  });
});

describe("releaseRevision", () => {
  test("hands the revision back so the caller can retry", async () => {
    await claimRevision(db, "p", 5, 6);
    await releaseRevision(db, "p", 5, 6);
    expect(revisionOf("p")).toBe("5");
    await claimRevision(db, "p", 5, 6);
    expect(revisionOf("p")).toBe("6");
  });

  test("never rolls back a revision someone else has since advanced", async () => {
    await claimRevision(db, "p", 5, 6);
    sqlite.run("UPDATE profile_meta SET value = '7' WHERE profile = 'p' AND key = 'revision'");
    await releaseRevision(db, "p", 5, 6);
    expect(revisionOf("p")).toBe("7");
  });
});

describe("schema sanity", () => {
  test("profile_meta upsert by (profile, key) keeps one row per key", async () => {
    const d = db as unknown as ReturnType<typeof drizzle<typeof schema>>;
    for (const v of ["a", "b"]) {
      d.insert(schema.profileMeta)
        .values({ profile: "p", key: "base_currency", value: v })
        .onConflictDoUpdate({ target: [schema.profileMeta.profile, schema.profileMeta.key], set: { value: v } })
        .run();
    }
    const rows = d
      .select()
      .from(schema.profileMeta)
      .where(and(eq(schema.profileMeta.profile, "p"), eq(schema.profileMeta.key, "base_currency")))
      .all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.value).toBe("b");
  });
});
