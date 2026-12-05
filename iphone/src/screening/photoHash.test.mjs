import test from 'node:test';
import assert from 'node:assert/strict';
import {differenceHash} from './photoHash.ts';

test('the difference hash is 16 hex digits and moves only a little when the photo is re-saved', () => {
  const gray = Array.from({length: 72}, (_, i) => (i * 37) % 255);
  const resaved = gray.map(v => v + 1);
  const hash = differenceHash(gray);
  assert.match(hash, /^[0-9a-f]{16}$/);
  assert.equal(differenceHash(resaved), hash);
  const other = differenceHash(gray.slice().reverse());
  assert.notEqual(other, hash);
});
