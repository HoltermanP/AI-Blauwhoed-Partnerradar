// Lezen en schrijven van de database-stand in segmenten (zie src/lib/store.ts), voor losse scripts.
import type { neon } from "@neondatabase/serverless";
import type { Database } from "../src/lib/domain/types";

type Sql = ReturnType<typeof neon<false, false>>;
const SEGMENTEN: Record<number, string[]> = { 2: ["matchRuns"], 3: ["verrijkingsvoorstellen"], 4: ["audit", "aiBewerkingen"] };

export async function laadStand(sql: Sql): Promise<Database | undefined> {
  const rijen = (await sql`select id, state from partnerdb_state order by id`) as Array<{ id: number; state: Record<string, unknown> }>;
  const kern = rijen.find((r) => r.id === 1)?.state;
  if (!kern) return undefined;
  const db = { ...kern };
  rijen.filter((r) => r.id !== 1).forEach((r) => Object.assign(db, r.state));
  return db as unknown as Database;
}

export async function schrijfStand(sql: Sql, db: Database) {
  const alle = db as unknown as Record<string, unknown>;
  const kern = { ...alle };
  for (const [id, sleutels] of Object.entries(SEGMENTEN)) {
    const deel: Record<string, unknown> = {};
    for (const k of sleutels) { deel[k] = alle[k]; delete kern[k]; }
    await sql`insert into partnerdb_state (id, state, updated_at) values (${Number(id)}, ${JSON.stringify(deel)}::jsonb, now()) on conflict (id) do update set state = excluded.state, updated_at = now()`;
  }
  await sql`update partnerdb_state set state = ${JSON.stringify(kern)}::jsonb, updated_at = now() where id = 1`;
}
