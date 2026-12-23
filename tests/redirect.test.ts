import { test } from 'node:test'
import assert from 'node:assert/strict'
import { safeNext } from '../src/lib/redirect.ts'

test('keeps same-site paths with query and hash', () => {
    assert.equal(safeNext('/projects'), '/projects')
    assert.equal(safeNext('/projects/p1?tab=files#top'), '/projects/p1?tab=files#top')
})

test('rejects anything that could leave the site', () => {
    for (const bad of [
        null, '', 'projects', 'https://evil.example', '//evil.example',
        '/\\evil.example', '/\\/evil.example', '/a\u0000b', '/a\nb',
        '/'.padEnd(600, 'a'),
    ]) {
        assert.equal(safeNext(bad), null, `should reject ${JSON.stringify(bad)}`)
    }
})

test('never redirects back to the login page', () => {
    assert.equal(safeNext('/login'), null)
    assert.equal(safeNext('/login?next=/admin'), null)
})
