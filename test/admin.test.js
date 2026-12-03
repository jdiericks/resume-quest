import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

const SECRET = 'test-secret-test-secret-test-secret-1234';
process.env.RESUME_HANDOFF_SECRET = SECRET;
const { ownerFromHandoff } = await import('../admin.js');

// the same shape @goodform/core's signToken makes
const token = (payload, secret = SECRET, ttl = 60) => {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttl })).toString('base64url');
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
};
const owner = { sub: 'u1', name: 'Owner', role: 'owner', aud: 'resume-quest' };

test('CMS hand-off: only a fresh owner token made for this app signs in', () => {
  assert.equal(ownerFromHandoff(token(owner))?.sub, 'u1');
  assert.equal(ownerFromHandoff(token({ ...owner, role: 'developer' })), null);
  assert.equal(ownerFromHandoff(token({ ...owner, role: 'client_admin' })), null);
  assert.equal(ownerFromHandoff(token({ sub: 'u1', name: 'Owner', role: 'owner', sites: null })), null, 'a Dispatch token has no aud');
  assert.equal(ownerFromHandoff(token(owner, 'another-secret-another-secret-another-1')), null);
  assert.equal(ownerFromHandoff(token(owner, SECRET, -1)), null);
  assert.equal(ownerFromHandoff(token(owner) + 'x'), null);
  assert.equal(ownerFromHandoff(''), null);
});
