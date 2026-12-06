import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

const gate = path.resolve('scripts/check-no-ai-attribution.sh');
const fixtureRoot = process.env.ATTRIBUTION_TEST_TMP || tmpdir();
// Construct the forbidden strings so the gate's own test file stays clean.
const generated = () => `Gen${'erated'} with [Claude Code](https://example.invalid)`;
const coauthor = () => `Co-Authored${'-By:'} tester <tester@example.invalid>`;
function makeRepo(t) {
  const root = mkdtempSync(path.join(fixtureRoot, 'attribution-gate-test-'));
  const run = (...args) => execFileSync(args[0], args.slice(1), {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  const commit = (message, text = 'clean\n') => {
    writeFileSync(path.join(root, 'tracked.txt'), text);
    run('git', 'add', 'tracked.txt');
    run('git', 'commit', '-m', message, '--no-verify');
    return run('git', 'rev-parse', 'HEAD');
  };
  run('git', 'init', '--initial-branch=main');
  run('git', 'config', 'user.name', 'Gate Test');
  run('git', 'config', 'user.email', 'gate@example.invalid');
  mkdirSync(path.join(root, 'scripts'), { recursive: true });
  execFileSync('cp', [gate, path.join(root, 'scripts/check-no-ai-attribution.sh')]);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const base = commit('clean base');
  return { root, run, commit, base };
}

const check = (root, args) => {
  try {
    const output = execFileSync('bash', [path.join(root, 'scripts/check-no-ai-attribution.sh'), ...args], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, output };
  } catch (error) {
    return { status: error.status, output: `${error.stdout || ''}${error.stderr || ''}` };
  }
};
const shaRange = (base, head) => `${base}...${head}`;
const assertFinds = (result, expectedStatus) => assert.equal(result.status, expectedStatus, result.output.replaceAll(generated(), '[credit]').replaceAll(coauthor(), '[trailer]'));
const install = (root) => {
  mkdirSync(path.join(root, 'scripts'), { recursive: true });
  execFileSync('cp', [gate, path.join(root, 'scripts/check-no-ai-attribution.sh')]);
};

test('inherited trailers are disclosed, clean new commits pass', (t) => {
  const repo = makeRepo(t);
  const inherited = repo.commit(coauthor(), 'inherited\n');
  repo.run('git', 'checkout', '-b', 'topic', repo.base);
  const clean = repo.commit('clean topic', 'topic\n');
  install(repo.root);
  const next = check(repo.root, ['--range', shaRange(repo.base, clean)]);
  assertFinds(next, 0);
  repo.run('git', 'checkout', inherited, '--detach');
  const baseline = check(repo.root, ['--range', shaRange(inherited, inherited)]);
  assertFinds(baseline, 0);
  assert.match(baseline.output, /inherited.*1/);
  assert.match(next.output, /inherited.*0/);
});

test('new credits in subject, body, and every new commit fail', (t) => {
  for (const [label, message, text] of [
    ['subject', `subject ${generated()}`, 'subject\n'],
    ['body', `clean subject\n\n${coauthor()}`, 'body\n'],
  ]) {
    const repo = makeRepo(t);
    repo.run('git', 'checkout', 'main');
    const inheritedOther = repo.commit(coauthor(), 'other branch\n');
    repo.run('git', 'checkout', repo.base, '--detach');
    const bad = repo.commit(message, text);
    const tip = label === 'body' ? repo.commit('clean final', 'final\n') : bad;
    assert.equal(inheritedOther.length, 40);
    const result = check(repo.root, ['--range', shaRange(repo.base, tip)]);
    assertFinds(result, 1);
    assert.match(result.output, /commit .*[0-9a-f]{7}/);
    assert.ok(!result.output.includes(generated()));
    assert.ok(!result.output.includes(coauthor()));
  }
});

test('new file credit and final tree independently fail', (t) => {
  const repo = makeRepo(t);
  repo.commit('clean subject', `text ${coauthor()}\n`);
  const result = check(repo.root, ['--range', shaRange(repo.base, repo.run('git', 'rev-parse', 'HEAD'))]);
  assertFinds(result, 1);
  assert.match(result.output, /tracked files.*1/);
  const cleanTree = repo.commit('clean removal', 'clean\n');
  const clean = check(repo.root, ['--range', shaRange(repo.base, cleanTree)]);
  assertFinds(clean, 1);
  assert.equal(clean.status, 1);
  assert.match(clean.output, /tracked files.*0/);
  assert.match(clean.output, /introducing.*files: 1/);
});

test('later clean commits do not hide a new file credit', (t) => {
  const repo = makeRepo(t);
  repo.commit('rule prose', `This could explain a ${generated()}\n`);
  const removed = repo.commit('removed again', 'clean\n');
  const result = check(repo.root, ['--range', shaRange(repo.base, removed)]);
  assertFinds(result, 1);
  assert.match(result.output, /tracked files.*0/);
  assert.match(result.output, /introducing.*files: 1/);
});

test('missing, malformed, unknown, and reversed ranges fail closed', (t) => {
  const repo = makeRepo(t);
  for (const range of [undefined, '', 'not-a-range', `${'f'.repeat(40)}...HEAD`, 'HEAD...' + repo.base]) {
    const result = check(repo.root, range === undefined ? [] : ['--range', range]);
    assertFinds(result, 1);
    assert.match(result.output, /range|base|tip|commit/i);
  }
});

test('clean two-dot push range and three-dot pull range are supported', (t) => {
  const repo = makeRepo(t);
  const clean = repo.commit('clean advance', 'advanced\n');
  install(repo.root);
  for (const range of [`${repo.base}..${clean}`, `${repo.base}...${clean}`]) {
    assertFinds(check(repo.root, ['--range', range]), 0);
  }
});
