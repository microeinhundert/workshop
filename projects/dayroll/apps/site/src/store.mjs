import { parseProfile } from './model/profile.ts';
const reject = (error) => ({ error });
const key = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const amount = (value) => Number.isFinite(value) && value >= 0;
export async function execute(db, owner, name, a) {
  const sql = (query, ...values) => db.prepare(query).bind(owner, ...values);
  if (name === 'dayroll_profiles') return (await sql("SELECT id, json_extract(document,'$.name') AS name, revision FROM profiles WHERE owner=? ORDER BY name").all()).results;
  if (!key(a.id)) return reject('Choose a profile ID using letters, digits, underscores or hyphens.');
  const row = await sql('SELECT revision, document FROM profiles WHERE owner=? AND id=?', a.id).first();
  const data = row && JSON.parse(row.document);
  if (name === 'dayroll_save') {
    const next = parseProfile(a.profile);
    if (a.consent !== true || !next || !next.name.trim() || !amount(next.credits) || JSON.stringify(next).length > 75000) return reject('Confirm storage and supply a complete profile under 75000 characters.');
    if ((row?.revision ?? 'new') !== a.revision) return reject('Read the current version before saving.');
    const revision = crypto.randomUUID();
    const result = row
      ? await sql('UPDATE profiles SET revision=?2,document=?3 WHERE owner=?1 AND id=?4 AND revision=?5', revision, JSON.stringify(next), a.id, a.revision).run()
      : await sql('INSERT OR IGNORE INTO profiles VALUES (?,?,?,?)', a.id, revision, JSON.stringify(next)).run();
    return result.meta.changes ? { id: a.id, revision } : reject('Concurrent edit. Read again.');
  }
  if (!row) return reject('Profile unavailable. List profiles first.');
  if (name === 'dayroll_read') return { id: a.id, revision: row.revision, profile: data };
  if (name === 'dayroll_delete' && a.confirm === true) {
    const result = await sql('DELETE FROM profiles WHERE owner=? AND id=? AND revision=?', a.id, a.revision).run();
    return result.meta.changes ? { deleted: true } : reject('Check the latest revision and confirm again.');
  }
  if (name === 'dayroll_quote' && amount(a.unitCost) && a.unitCost > 0 && amount(a.spent) && amount(a.balance) && [1, 2, 4].includes(a.count) && [0, 1, 2].includes(a.round)) {
    const cost = a.unitCost * a.count;
    return { cost, remaining: data.credits - a.spent, withinLimit: cost + a.spent <= data.credits && cost <= a.balance };
  }
  return reject('Check the action, confirmation and credit inputs.');
}
