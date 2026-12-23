import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { keyStore, roxyAction } from '../electron/roxy.cjs';

const request = {
  action: 'open',
  port: 50000,
  token: 'test-only-local-key',
  workspaceId: '1024',
  dirId: 'profile-1',
};
test('local profile actions require valid employee inputs, native confirmation and a successful health check', async () => {
  const unexpected = () => assert.fail('unexpected operation');
  for (const patch of [
    { token: '' },
    { token: 'invalid\nheader' },
    { port: 80 },
    { port: 65536 },
    { port: '50000' },
    { workspaceId: '23a' },
    { dirId: '../x' },
    { action: 'create' },
  ])
    assert.equal(await roxyAction({ ...request, ...patch }, unexpected, unexpected), 'invalid');
  assert.equal(await roxyAction(request, () => false, unexpected), 'cancelled');
  let probes = 0;
  assert.equal(
    await roxyAction(
      request,
      () => true,
      () => {
        probes++;
        return 'denied';
      },
    ),
    'denied',
  );
  assert.equal(probes, 1);
  const first = roxyAction(
    request,
    () => true,
    async (_, body) => (body ? 'timeout' : 'ok'),
  );
  assert.equal(await roxyAction(request, unexpected, unexpected), 'busy');
  assert.equal(await first, 'uncertain');
});

test('local API only receives the selected profile and returns a sanitized status', async (t) => {
  const calls = [];
  let redirect = false;
  const server = createServer(async (req, res) => {
    assert.equal(req.headers.token, request.token);
    let body = '';
    for await (const chunk of req) body += chunk;
    calls.push([req.method, req.url, body ? JSON.parse(body) : null]);
    if (redirect) {
      res.writeHead(302, { Location: '/another' });
      res.end();
      return;
    }
    res.end(JSON.stringify({ code: 0, data: { ws: 'do-not-forward', user: 'hidden' } }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const port = server.address().port;
  assert.equal(await roxyAction({ ...request, port, extra: 'ignored' }, () => true), 'opened');
  assert.deepEqual(calls, [
    ['GET', '/health', null],
    ['POST', '/browser/open', { workspaceId: '1024', dirId: 'profile-1' }],
  ]);
  redirect = true;
  assert.equal(await roxyAction({ action: 'health', port, token: request.token }), 'unavailable');
  assert.equal(calls.length, 3);
});

test('a team ID of 17 digits is passed on digit for digit', async () => {
  const workspaceId = '12345678901234567';
  const sent = [];
  const call = async (_port, target) => {
    sent.push(target);
    return 'ok';
  };
  assert.equal(await roxyAction({ ...request, workspaceId }, () => true, call), 'opened');
  assert.equal(sent[1].workspaceId, workspaceId);
});

test('the local key is kept encrypted on request, used without returning it, and can be forgotten', async () => {
  let kept;
  let available = true;
  const crypto = {
    isEncryptionAvailable: () => available,
    encryptString: (text) => Buffer.from([...text].reverse().join('')),
    decryptString: (data) => {
      if (!available) throw new Error('locked');
      return [...data.toString()].reverse().join('');
    },
  };
  const store = keyStore({ read: () => kept, write: (value) => (kept = value), crypto });
  const input = { action: 'health', port: 50000, token: 'test-only-local-key' };
  const uses = [];
  const act = (result) => (request) => {
    uses.push(request);
    return result;
  };
  await store.run(input, act('ok'));
  assert.equal(kept, undefined, 'not without being asked');
  for (const result of ['denied', 'unavailable', 'invalid', 'timeout'])
    await store.run({ ...input, remember: true }, act(result));
  assert.equal(kept, undefined, 'not one RoxyBrowser did not take');
  await store.run({ ...input, remember: true }, act('team'));
  assert.deepEqual(store.state(), { available: true, saved: true });
  assert.doesNotMatch(Buffer.from(kept, 'base64').toString(), /test-only/);
  assert.equal(await store.run({ ...input, token: '', saved: true }, act('ok')), 'ok');
  assert.deepEqual(uses.at(-1), input);
  assert.deepEqual(store.forget(), { available: true, saved: false });
  await store.run({ ...input, remember: true }, act('ok'));
  available = false;
  assert.equal(await store.run({ ...input, saved: true }, assert.fail), 'noKey');
  assert.equal(kept, undefined);
  await store.run({ ...input, remember: true }, act('ok'));
  assert.equal(kept, undefined, 'never unencrypted');
});

test('profile creation uses the same local port and key validation before dispatch', async () => {
  const input = {
    action: 'create',
    port: 50000,
    token: 'test-only',
    workspaceId: '',
    id: 'alice',
  };
  const confirm = () => true;
  let count = 0;
  const create = async (args, prompt) => {
    count++;
    assert.equal(prompt, confirm);
    assert.deepEqual(args, input);
    return 'created';
  };
  for (const patch of [{ port: 80 }, { port: '50000' }, { token: 'bad\nheader' }])
    assert.equal(await roxyAction({ ...input, ...patch }, confirm, undefined, create), 'invalid');
  assert.equal(await roxyAction(input, confirm, undefined, create), 'created');
  assert.equal(count, 1);
});
