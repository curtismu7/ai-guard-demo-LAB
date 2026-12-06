import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex');
const lines = (file) => fs.readFileSync(path.join(root, file), 'utf8').split('\n');
function pinEntries(file) {
  const bare = file === 'scripts/standalone-ui.sha256' ? ['web/src/standalone-ui.css'] : [];
  return [...bare.map((name) => ({ expected: lines(file)[0], name })), ...lines(file).map((line) => line.match(/^([0-9a-f]{64})\s+(.+)$/)).filter(Boolean).map((m) => ({ expected: m[1], name: m[2] }))];
}
function resolveEntry(pin, name) {
  if (name.startsWith('shared/json/')) return 'web/src/components/JsonPane.jsx';
  if (name.startsWith('web/src/') || name.startsWith('server/src/')) return name;
  return path.relative(root, path.resolve(path.dirname(path.join(root, pin)), name));
}
function findPins(dir) {
  return fs.readdirSync(path.join(root, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.sha256')).map((e) => path.relative(root, path.join(e.parentPath, e.name)));
}

test('every vendored pin resolves and matches the actual bytes; unreferenced package files fail', () => {
  const files = [...findPins('web/src'), 'scripts/standalone-ui.sha256'];
  for (const pin of files) {
    const entries = pinEntries(pin);
    assert.ok(entries.length > 0, `${pin} is empty or malformed`);
    for (const { name, expected } of entries) {
      const file = resolveEntry(pin, name);
      assert.ok(fs.existsSync(path.join(root, file)), `${pin}: missing ${name}`);
      assert.equal(sha(file), expected, `${pin}: ${name} differs from its pin`);
    }
    if (pin.endsWith('chat-agent.sha256')) {
      const expected = entries.map(({ name }) => name).filter((name) => !name.includes('/')).sort();
      const actual = fs.readdirSync(path.dirname(path.join(root, pin))).filter((f) => f !== 'chat-agent.sha256').sort();
      assert.deepEqual(actual, expected, 'the complete chat package must be pinned, with no additional files');
    }
  }
});

test('final styles and TopMenu match immutable canonical hashes plus only the two approved labels', () => {
  assert.equal(sha('web/src/standalone-ui.css'), '726e22dd272f34dfcc47cadbafc5a2a00cc832132d52068baee9fe6f68708797');
  assert.equal(sha('web/src/top-menu/top-menu.css'), '3cf80ca81e088e693af3403940ed9d199c406c41b6fd7713038c1b79dca38c0c');
  assert.equal(sha('web/src/top-menu/TopMenu.jsx'), '1ae69ee05b71a9d016d6f1a2ed0856a79a59373523ef95800f568354bfb76858');
  const menu = fs.readFileSync(path.join(root, 'web/src/top-menu/TopMenu.jsx'), 'utf8');
  assert.match(menu, /aria-label="A−, smaller text"/);
  assert.match(menu, /aria-label="A\+, larger text"/);
  assert.doesNotMatch(menu, /aria-label="(?:Smaller|Larger) text"/);
  const provenance = lines('web/src/top-menu/top-menu.sha256').join('\n');
  assert.match(provenance, /da1b968c1eb3b4824cc2a685fb261a6a5669a052/);
  assert.match(provenance, /73f992b7d971e52b5e147508ea59f8b65bcfceec/);
  const chat = lines('web/src/chat-agent/chat-agent.sha256').join('\n');
  assert.match(chat, /fe4b2756a74386d3e316bf89d4aa7b30dc217b96/);
  assert.match(chat, /1b5dd6697570d921ff0c8a323f9c365c9e30326b/);
});

test('the combined lab-owned exception is only ReleaseNotes; no unauthorized agent-run or package deltas', () => {
  // Reviewed historical style deltas were removed: the final files are canonical, not locally re-hashed.
  assert.equal(sha('web/src/top-menu/ReleaseNotes.jsx'), '412455b05fa48592d52eb2d9b6e7d4f2f5ddcbce1df0312ee59eef0bdf6bdb1f');
  assert.equal(sha('scripts/standalone-ui.sha256'), '3fb1be59814039dda549d396ada607559eb814ff46e0b4b9b087a1eaf5e2c076');
  const agentPin = lines('web/src/agent-run/agent-run.sha256').join('\n');
  assert.match(agentPin, /existing avatar\/initials/);
  const forbidden = /(?:from|require\()['"](?:motion|motion\/react|framer-motion)['"]/;
  for (const dir of ['web/src', 'server/src']) {
    for (const entry of fs.readdirSync(path.join(root, dir), { recursive: true, withFileTypes: true })) {
      if (entry.isFile() && /\.[jt]sx?$/.test(entry.name)) assert.doesNotMatch(fs.readFileSync(path.join(entry.parentPath, entry.name), 'utf8'), forbidden);
    }
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'web/package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  assert.equal(pkg.dependencies['@xyflow/react'], '^12.12.0');
  assert.equal(pkg.dependencies['@anthropic-ai/sdk'], undefined);
  assert.equal(lock.packages['node_modules/@anthropic-ai/sdk'].version, '1.17.0');
  assert.equal(lock.packages['node_modules/@anthropic-ai/sdk'].license, 'Apache-2.0');
  assert.ok(JSON.parse(fs.readFileSync(path.join(root, 'server/package.json'), 'utf8')).dependencies['@anthropic-ai/sdk']);
});
