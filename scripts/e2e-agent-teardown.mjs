// E2E QA agent — teardown script (NOT committed; pairs with e2e-agent-seed.mjs).
//
// Deletes everything the QA agent created on staging during a run: the
// fixture club and everything under it (tournaments → categories →
// matches/ties/teams/entries), plus the fixture player accounts. Always run
// this as the final step of a QA run, even if earlier steps failed — it's
// the safety net that keeps staging from accumulating "__e2e_" junk.
//
// Resilient to a crashed/partial run: rather than relying solely on the
// manifest, it falls back to a "delete anything matching the __e2e_ prefix"
// sweep (the same logic e2e-agent-seed.mjs runs before seeding), so this is
// safe to run even if latest.json is missing or stale.
//
// Usage: node scripts/e2e-agent-teardown.mjs

import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const require = createRequire(join(__dirname, '../apps/web/package.json'));
const { createClient } = require('@supabase/supabase-js');

function loadEnv() {
  try {
    const raw = readFileSync(new URL('../staging.env', import.meta.url), 'utf8');
    const entries = {};
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx === -1) continue;
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      entries[key] = val;
    }
    return entries;
  } catch {
    return {};
  }
}

const env = loadEnv();
const SUPABASE_URL = process.env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_ROLE_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing staging credentials. Expected NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in staging.env (repo root) or env vars.');
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const PREFIX = '__e2e_';

async function teardown() {
  console.log('\n🧹  Tearing down E2E QA agent fixtures on staging...\n');

  // ── Clubs + everything under them (FK-safe order) ──────────────────────────
  const { data: clubs } = await admin.from('clubs').select('id').like('slug', `${PREFIX}%`);
  for (const club of clubs ?? []) {
    const { data: tournaments } = await admin.from('tournaments').select('id').eq('club_id', club.id);
    for (const t of tournaments ?? []) {
      const { data: cats } = await admin.from('tournament_categories').select('id').eq('tournament_id', t.id);
      for (const cat of cats ?? []) {
        await admin.from('matches').delete().eq('category_id', cat.id);
        await admin.from('ties').delete().eq('category_id', cat.id);
        await admin.from('tournament_teams').delete().eq('category_id', cat.id);
        await admin.from('tournament_entries').delete().eq('category_id', cat.id);
      }
      await admin.from('tournament_categories').delete().eq('tournament_id', t.id);
      await admin.from('announcements').delete().eq('tournament_id', t.id);
      await admin.from('tournament_referee_pins').delete().eq('tournament_id', t.id);
      await admin.from('display_state').delete().eq('tournament_id', t.id);
    }
    await admin.from('tournaments').delete().eq('club_id', club.id);
    await admin.from('club_managers').delete().eq('club_id', club.id);
  }
  const { error: clubErr } = await admin.from('clubs').delete().like('slug', `${PREFIX}%`);
  if (clubErr) console.warn('  ⚠ club delete warning:', clubErr.message);
  console.log(`  ✓ removed ${clubs?.length ?? 0} club(s) and everything under them`);

  // ── Fixture players (by username prefix — matches seed script's naming;
  //    usernames are "e2e-*", not "__e2e_*" — the players.username_format
  //    check constraint disallows underscores) ─────────────────────────────
  const USERNAME_PREFIX = 'e2e-';
  const { data: players } = await admin.from('players').select('id, email').like('username', `${USERNAME_PREFIX}%`);
  for (const p of players ?? []) {
    await admin.from('club_affiliations').delete().eq('player_id', p.id);
    await admin.from('player_profiles').delete().eq('player_id', p.id);
    await admin.from('global_stats').delete().eq('player_id', p.id);
  }
  await admin.from('players').delete().like('username', `${USERNAME_PREFIX}%`);
  for (const p of players ?? []) {
    const { error } = await admin.auth.admin.deleteUser(p.id);
    if (error) console.warn(`  ⚠ auth user delete warning (${p.email}):`, error.message);
  }
  console.log(`  ✓ removed ${players?.length ?? 0} fixture player(s)`);

  // ── Orphaned auth users (e.g. from a run that crashed between creating the
  //    auth account and creating its players row) — these have no players
  //    row to find via the query above, so sweep by email prefix directly. ──
  const { data: { users } } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const orphans = users.filter(u => u.email?.startsWith(PREFIX) && !(players ?? []).some(p => p.id === u.id));
  for (const u of orphans) {
    const { error } = await admin.auth.admin.deleteUser(u.id);
    if (error) console.warn(`  ⚠ orphaned auth user delete warning (${u.email}):`, error.message);
  }
  if (orphans.length) console.log(`  ✓ removed ${orphans.length} orphaned auth user(s) with no players row`);

  // ── Manifest (best-effort; not required for teardown to succeed) ───────────
  const manifestPath = join(__dirname, '..', 'e2e', '.manifest', 'latest.json');
  if (existsSync(manifestPath)) {
    console.log(`  ✓ manifest at ${manifestPath} can now be discarded`);
  }

  console.log('\n✅  Teardown complete. Staging should have no __e2e_ fixtures remaining.');
}

teardown().catch(err => { console.error('\n💥 Teardown failed:', err); process.exit(1); });
