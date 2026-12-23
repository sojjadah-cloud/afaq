import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newId, tooLong, isEmail, isSafeUrl, isIsoDate } from '../src/lib/validate.ts'

test('newId is prefixed and unique', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newId('bk')))
    assert.equal(ids.size, 1000)
    for (const id of ids) assert.match(id, /^bk_[0-9a-f]{32}$/)
})

test('tooLong', () => {
    assert.equal(tooLong('abc', 3), false)
    assert.equal(tooLong('abcd', 3), true)
    assert.equal(tooLong(null, 3), false)
})

test('isEmail', () => {
    assert.ok(isEmail('qa.tester@example.test'))
    assert.ok(!isEmail('not-an-email'))
    assert.ok(!isEmail('a@b'))
    assert.ok(!isEmail(`${'x'.repeat(190)}@example.com`))
})

test('isSafeUrl only allows http(s), and site paths when asked', () => {
    assert.ok(isSafeUrl('https://example.com/a'))
    assert.ok(isSafeUrl('http://example.com'))
    assert.ok(!isSafeUrl('javascript:alert(1)'))
    assert.ok(!isSafeUrl('data:text/html,<b>x</b>'))
    assert.ok(!isSafeUrl('/news/1'))
    assert.ok(isSafeUrl('/news/1', true))
    assert.ok(!isSafeUrl('//evil.example', true))
    assert.ok(!isSafeUrl('/\\evil.example', true))
})

test('isIsoDate', () => {
    assert.ok(isIsoDate('2026-12-24'))
    assert.ok(isIsoDate('2026-12-24T10:00'))
    assert.ok(!isIsoDate('24/12/2026'))
    assert.ok(!isIsoDate('2026-13-01'))
    assert.ok(!isIsoDate(''))
})
