import type { Ctx } from "@hatch/space-sdk";
import { and, eq, sql } from "drizzle-orm";
import { logSwallowed } from "./net";
import * as schema from "./schema";

type Db = ReturnType<Ctx["db"]>;

export async function claimRevision(
  db: Db,
  profile: string,
  expected: number,
  next: number,
): Promise<void> {
  const claimed = await db
    .update(schema.profileMeta)
    .set({ value: String(next) })
    .where(
      and(
        eq(schema.profileMeta.profile, profile),
        eq(schema.profileMeta.key, "revision"),
        sql`CAST(${schema.profileMeta.value} AS INTEGER) = ${expected}`,
      ),
    )
    .returning({ key: schema.profileMeta.key });
  if (claimed.length > 0) return;
  const existing = await db
    .select()
    .from(schema.profileMeta)
    .where(and(eq(schema.profileMeta.profile, profile), eq(schema.profileMeta.key, "revision")));

  if (existing.length === 0) return;
  throw new Error(
    `This journal changed elsewhere (now revision ${Number.parseInt(existing[0]?.value ?? "0", 10) || 0}). Reload and try again.`,
  );
}

export async function releaseRevision(db: Db, profile: string, expected: number, next: number): Promise<void> {
  try {
    await db
      .update(schema.profileMeta)
      .set({ value: String(expected) })
      .where(
        and(
          eq(schema.profileMeta.profile, profile),
          eq(schema.profileMeta.key, "revision"),
          sql`CAST(${schema.profileMeta.value} AS INTEGER) = ${next}`,
        ),
      );
  } catch (e) {
    logSwallowed("releaseRevision", e);
  }
}
