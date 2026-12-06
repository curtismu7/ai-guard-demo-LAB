import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { installModelNetguard, isActive, isAllowed, withModelPermit } from '../src/modelNetguard.js';

afterEach(() => { if (isActive()) installModelNetguard().restore(); });

test('the runtime model guard blocks transport, allows loopback, and scopes/releases counted permits', async () => {
  const guard = installModelNetguard();
  assert.equal(isAllowed('localhost'), true);
  assert.equal(isAllowed('api.anthropic.com'), false);
  await assert.rejects(fetch('https://api.anthropic.example/v1/messages'), /network blocked/);
  await assert.rejects(fetch('https://api.anthropic.com/v1/messages'), /network blocked/);
  let concurrent = 0;
  await withModelPermit('api.anthropic.com', async () => {
    await withModelPermit('api.anthropic.com', async () => {
      assert.equal(isAllowed('api.anthropic.com'), true);
      assert.equal(isAllowed('api.anthropic.example'), false);
    });
    assert.equal(isAllowed('api.anthropic.com'), true);
    await withModelPermit('other.invalid', async () => { concurrent += 1; });
  });
  assert.equal(concurrent, 1);
  assert.equal(isAllowed('api.anthropic.com'), false);
  assert.equal(isAllowed('other.invalid'), false);
  await assert.rejects(withModelPermit('api.anthropic.com', async () => { throw new Error('turn failed'); }), /turn failed/);
  assert.equal(isAllowed('api.anthropic.com'), false);
  assert.deepEqual(guard.attempts, ['api.anthropic.example', 'api.anthropic.com']);
});
