// Runs against a throwaway copy of the database built from data/seed.sql, never
// the real data/afaq.db: SQLITE_PATH is pointed at a temp directory first.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'afaq-test-'))
process.env.SQLITE_PATH = join(dir, 'test.db')
const { query, transaction, databasePath } = await import('../src/lib/db.ts')
const { newId } = await import('../src/lib/validate.ts')

// Windows keeps the open SQLite file locked until the process exits, so cleanup is
// best effort; the directory lives in the OS temp folder either way.
after(() => {
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* still open on Windows */ }
})

test('uses the temp database, seeded from data/seed.sql', async () => {
    assert.equal(databasePath(), process.env.SQLITE_PATH)
    const [users] = await query<{ c: number }[]>('SELECT COUNT(*) AS c FROM users')
    assert.ok(users.c > 0)
})

test('transaction rolls back every write when one step fails', async () => {
    const id = newId('dept')
    assert.throws(() => transaction(tx => {
        tx.run('INSERT INTO departments (id, name, code, createdAt, updatedAt) VALUES (?, ?, ?, NOW(), NOW())', [id, 'Rollback test', 'RB'])
        throw new Error('fail after first insert')
    }))
    const rows = await query<unknown[]>('SELECT 1 FROM departments WHERE id = ?', [id])
    assert.equal(rows.length, 0)
})

test('transaction commits and reports changed rows', async () => {
    const id = newId('dept')
    const changed = transaction(tx => tx.run('INSERT INTO departments (id, name, code, createdAt, updatedAt) VALUES (?, ?, ?, NOW(), NOW())', [id, 'Commit test', 'CT']))
    assert.equal(changed, 1)
    const rows = await query<{ name: string }[]>('SELECT name FROM departments WHERE id = ?', [id])
    assert.equal(rows[0]?.name, 'Commit test')
})

test('NOW() is stored as Oman time (UTC+4)', async () => {
    const [row] = await query<{ t: string }[]>('SELECT NOW() AS t')
    const stored = Date.parse(row.t.replace(' ', 'T') + 'Z')
    const expected = Date.now() + 4 * 3600 * 1000
    assert.ok(Math.abs(stored - expected) < 60_000, `got ${row.t}`)
})

test('booleans and dates are bound the way the seed stores them', async () => {
    const [row] = await query<{ b: number; d: string }[]>('SELECT ? AS b, ? AS d', [true, new Date(2026, 11, 24, 10, 0, 0)])
    assert.equal(row.b, 1)
    assert.equal(row.d, '2026-12-24 10:00:00.000')
})
