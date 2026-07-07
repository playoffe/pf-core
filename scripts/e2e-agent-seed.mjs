// E2E QA agent — seed script (NOT committed; one-off, ad-hoc tooling per the
// existing scripts/ convention — see scripts/backfill-stuck-ties.mjs).
//
// Creates a small, fixed set of disposable fixture accounts on STAGING that
// the QA agent logs in as while driving the real UI through the Chrome MCP.
// Deliberately does NOT pre-create tournaments/categories/draws — generating
// those live via the UI is the point of the E2E run, not something to fake
// ahead of time.
//
// Idempotent by design: every fixture is looked up by a fixed, well-known
// email (find-or-create via upsertUser/upsert, never blind insert), and a
// "__e2e_" prefix sweep runs first to clear any stale leftovers from a prior
// run that crashed before teardown. Safe to run repeatedly without staging
// accumulating duplicates.
//
// Usage: node scripts/e2e-agent-seed.mjs
// Requires staging.env at repo root (gitignored) with NEXT_PUBLIC_SUPABASE_URL
// + SUPABASE_SERVICE_ROLE_KEY for the staging project.

import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';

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
const PW = 'E2eAgent123!';

const ok = (label, error) => {
  if (error) { console.error(`  ✗ ${label}: ${error.message}`); process.exit(1); }
  console.log(`  ✓ ${label}`);
};

// camelCase PID key -> lowercase-hyphenated slug (e.g. "memberA1" -> "member-a1")
const slugify = (key) => key.replace(/([A-Z0-9])/g, (m) => `-${m.toLowerCase()}`).replace(/^-/, '');
const fixtureEmail = (key) => `${PREFIX}${slugify(key)}@playoffe.test`;

// ── Sweep stale fixtures from a prior crashed run before creating new ones ───
async function sweepStale() {
  console.log('  Sweeping stale __e2e_ fixtures from any prior run...');

  const { data: staleClubs } = await admin.from('clubs').select('id').like('slug', `${PREFIX}%`);
  for (const club of staleClubs ?? []) {
    const { data: staleTournaments } = await admin.from('tournaments').select('id').eq('club_id', club.id);
    for (const t of staleTournaments ?? []) {
      const { data: staleCats } = await admin.from('tournament_categories').select('id').eq('tournament_id', t.id);
      for (const cat of staleCats ?? []) {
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
  await admin.from('clubs').delete().like('slug', `${PREFIX}%`);

  console.log(`  ✓ swept ${staleClubs?.length ?? 0} stale club(s) and everything under them`);
}

// ── Find-or-create an auth user by email (idempotent) ─────────────────────────
async function upsertUser(email, password, fullName) {
  const { data: { users } } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const existing = users.find(u => u.email === email);
  if (existing) return existing.id;
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) { console.error(`  ✗ createUser(${email}): ${error.message}`); process.exit(1); }
  return data.user.id;
}

async function seed() {
  console.log('\n🤖  Seeding E2E QA agent fixtures on staging...\n');

  await sweepStale();

  // ── Fixture players (fixed emails — idempotent across runs) ────────────────
  console.log('  Creating fixture accounts...');
  const PLAYER_KEYS = ['organizer', 'captainA', 'captainB', 'memberA1', 'memberA2', 'memberB1', 'memberB2', 'referee', 'singles1', 'singles2'];
  const fullNames = {
    organizer: 'E2E Organizer', captainA: 'E2E Captain A', captainB: 'E2E Captain B',
    memberA1: 'E2E Member A1', memberA2: 'E2E Member A2', memberB1: 'E2E Member B1', memberB2: 'E2E Member B2',
    referee: 'E2E Referee', singles1: 'E2E Singles One', singles2: 'E2E Singles Two',
  };
  const PID = {};
  for (const key of PLAYER_KEYS) {
    PID[key] = await upsertUser(fixtureEmail(key), PW, fullNames[key]);
  }

  await admin.auth.admin.updateUserById(PID.organizer, { app_metadata: { roles: ['admin', 'player'] } });
  console.log('  ✓ fixture accounts (10)');

  const { error: pErr } = await admin.from('players').upsert(Object.entries(PID).map(([key, id]) => ({
    id,
    email: fixtureEmail(key),
    username: `e2e-${slugify(key)}`,
    full_name: fullNames[key],
    gender: 'other',
    dob: '1995-01-01',
    location: 'Test City',
    role: key === 'organizer' ? 'organizer' : 'player',
    is_provisional: false,
  })), { onConflict: 'id' });
  ok('players (10)', pErr);

  // ── Fixture club ─────────────────────────────────────────────────────────
  const CLUB_ID = 'e2e00000-0000-0000-0000-00000000000c';
  const { error: cErr } = await admin.from('clubs').upsert({
    id: CLUB_ID, name: `${PREFIX}club`, slug: `${PREFIX}club`,
    brand_primary_color: '#0ea5e9', brand_secondary_color: '#0284c7',
    city: 'Test City', country: 'Testland', subscription_tier: 'pro',
    description: 'Disposable club used by the automated QA agent — safe to delete.',
    founding_year: 2026, is_open_to_join: true,
  }, { onConflict: 'id' });
  ok('club', cErr);

  const { error: cmErr } = await admin.from('club_managers').upsert(
    { club_id: CLUB_ID, player_id: PID.organizer, role: 'owner' },
    { onConflict: 'club_id,player_id' }
  );
  ok('club manager', cmErr);

  for (const pid of Object.values(PID)) {
    const { error } = await admin.from('club_affiliations').upsert(
      { player_id: pid, club_id: CLUB_ID, is_current: true },
      { onConflict: 'player_id,club_id,is_current' }
    );
    if (error && !error.code?.includes('23505')) console.warn('    affil warn:', error.message);
  }
  console.log('  ✓ club affiliations');

  // ── Manifest for the agent + teardown script ────────────────────────────
  const manifest = {
    seededAt: new Date().toISOString(),
    prefix: PREFIX,
    password: PW,
    clubId: CLUB_ID,
    clubSlug: `${PREFIX}club`,
    players: Object.fromEntries(Object.entries(PID).map(([key, id]) => [
      key, { id, email: fixtureEmail(key) },
    ])),
  };

  const manifestDir = join(__dirname, '..', 'e2e', '.manifest');
  mkdirSync(manifestDir, { recursive: true });
  const manifestPath = join(manifestDir, 'latest.json');
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  console.log(`\n✅  Seed complete. Manifest written to ${manifestPath}`);
  console.log(`\n🔑  All fixture accounts share password: ${PW}`);
  console.log(`📌  Organizer: ${manifest.players.organizer.email} (club owner of "${manifest.clubSlug}")`);
}

seed().catch(err => { console.error('\n💥 Seed failed:', err); process.exit(1); });
