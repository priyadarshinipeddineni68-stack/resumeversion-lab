const test = require('node:test');
const assert = require('node:assert/strict');
const { compareSkills, detectSkills, DISCLAIMER } = require('../src/skills/matcher');

// Banned wording may appear only inside the exact disclaimer sentence.
const BANNED = /score|scoring|chance|likelihood|probabilit|predict|hire|hiring|rank/i;

test('aliases in the job description map to one canonical skill', () => {
  assert.deepEqual(detectSkills('Strong JS and Node experience'), ['JavaScript', 'Node.js']);
  assert.deepEqual(detectSkills('We use javascript with node.js.'), ['JavaScript', 'Node.js']);
  assert.deepEqual(detectSkills('Deploy on K8S in GCP'), ['Google Cloud', 'Kubernetes']);
});

test('aliases on the resume side match canonical names in the description', () => {
  const r = compareSkills('Looking for JavaScript and Node.js engineers', ['js', 'node']);
  assert.deepEqual(r.matched, ['JavaScript', 'Node.js']);
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.notRequested, []);
});

test('word boundaries: "java" does not match "javascript"', () => {
  assert.deepEqual(detectSkills('JavaScript developer'), ['JavaScript']);
  const r = compareSkills('Senior JavaScript developer', ['Java']);
  assert.deepEqual(r.matched, []);
  assert.deepEqual(r.missing, ['JavaScript']);
  assert.deepEqual(r.notRequested, ['Java']);
});

test('word boundaries: no matches inside other words, symbols handled', () => {
  assert.deepEqual(detectSkills('Excellent restaurant gopher nodes'), []);
  assert.deepEqual(detectSkills('C++ and C# required'), ['C++', 'C#']);
  assert.deepEqual(detectSkills('Java, Python; and SQL.'), ['Python', 'Java', 'SQL']);
});

test('longer phrases win over contained shorter ones', () => {
  assert.deepEqual(detectSkills('React Native mobile apps'), ['React Native']);
  assert.deepEqual(detectSkills('React Native and React web'), ['React', 'React Native']);
});

test('case-insensitive matching', () => {
  assert.deepEqual(detectSkills('DOCKER and kubernetes'), ['Docker', 'Kubernetes']);
});

test('empty description returns empty detection and 0/0 coverage', () => {
  for (const jd of ['', '   ', undefined, null]) {
    const r = compareSkills(jd, ['Python', 'Docker']);
    assert.deepEqual(r.matched, []);
    assert.deepEqual(r.missing, []);
    assert.deepEqual(r.notRequested, ['Python', 'Docker']);
    assert.deepEqual(r.coverage, { matched: 0, detected: 0 });
  }
});

test('three lists, coverage and disclaimer', () => {
  const r = compareSkills('Python, Docker, AWS and PostgreSQL', ['python', 'Postgres', 'Figma', 'Underwater basket weaving']);
  assert.deepEqual(r.matched, ['Python', 'PostgreSQL']);
  assert.deepEqual(r.missing, ['AWS', 'Docker']);
  assert.deepEqual(r.notRequested, ['Figma', 'Underwater basket weaving']);
  assert.deepEqual(r.coverage, { matched: 2, detected: 4 });
  assert.equal(r.disclaimer, 'Keyword overlap only. This does not predict hiring outcomes.');
  assert.equal(r.disclaimer, DISCLAIMER);
  const { disclaimer, ...rest } = r;
  assert.doesNotMatch(JSON.stringify(rest), BANNED);
});

test('wording: banned words appear only in the disclaimer (client, README, server)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.join(__dirname, '..', '..');
  const files = [
    path.join(root, 'README.md'),
    ...['client/src', 'server/src'].flatMap((dir) => {
      const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
      return walk(path.join(root, dir));
    }),
  ];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8').split(DISCLAIMER).join('');
    const hit = text.match(BANNED);
    assert.equal(hit, null, `${path.relative(root, file)} contains "${hit && hit[0]}" outside the disclaimer`);
  }
});

test('custom resume skill found in the description is matched', () => {
  // "Tailwind" also exists as a dictionary alias; "Storybook" and "Zod" are not in the dictionary.
  const r = compareSkills('We use Tailwind, Storybook and zod daily.', ['Tailwind', 'Storybook', 'Zod']);
  assert.deepEqual(r.matched, ['Tailwind CSS', 'Storybook', 'Zod']);
  assert.deepEqual(r.notRequested, []);
  assert.deepEqual(r.coverage, { matched: 3, detected: 3 });
});

test('custom resume skill absent from the description is only in "not asked for"', () => {
  const r = compareSkills('Python and Docker', ['Storybook', 'Python']);
  assert.deepEqual(r.matched, ['Python']);
  assert.deepEqual(r.missing, ['Docker']);
  assert.deepEqual(r.notRequested, ['Storybook']);
  assert.deepEqual(r.coverage, { matched: 1, detected: 2 });
});

test('longest match first: resume "React" does not match inside "React Native"', () => {
  const r = compareSkills('Looking for a React Native developer', ['React']);
  assert.deepEqual(r.matched, []);
  assert.deepEqual(r.missing, ['React Native']);
  assert.deepEqual(r.notRequested, ['React']);
  assert.deepEqual(r.coverage, { matched: 0, detected: 1 });
});

test('longest match first: "React Native and React" detects both, resume React is matched', () => {
  const r = compareSkills('React Native and React', ['React']);
  assert.deepEqual(r.matched, ['React']);
  assert.deepEqual(r.missing, ['React Native']);
  assert.deepEqual(r.notRequested, []);
  assert.deepEqual(r.coverage, { matched: 1, detected: 2 });
});

test('resume skill "C" does not match inside "C++" or "C#", but matches a standalone C', () => {
  const r = compareSkills('C++ and C#', ['C']);
  assert.deepEqual(r.matched, []);
  assert.deepEqual(r.missing, ['C++', 'C#']);
  assert.deepEqual(r.notRequested, ['C']);
  const r2 = compareSkills('Embedded work in C and Rust.', ['C']);
  assert.deepEqual(r2.matched, ['C']);
  assert.deepEqual(r2.missing, ['Rust']);
});

test('longer custom resume skill claims its span before a shorter dictionary term', () => {
  // "Java Swing" (custom) is longer than "Java" (dictionary), so only it is detected there.
  const r = compareSkills('Desktop apps in Java Swing', ['Java Swing']);
  assert.deepEqual(r.matched, ['Java Swing']);
  assert.deepEqual(r.missing, []);
});

test('boundary rule: no letter/digit/+/# on either side, no "." before, "." after is fine', () => {
  assert.deepEqual(detectSkills('Python.'), ['Python']); // sentence end
  assert.deepEqual(detectSkills('Python3x'), []); // digit/letter after
  assert.deepEqual(detectSkills('xPython'), []); // letter before
  assert.deepEqual(detectSkills('foo.python'), []); // "." before
  assert.deepEqual(detectSkills('Java+'), []); // "+" after
  assert.deepEqual(detectSkills('#Java'), []); // "#" before
  assert.deepEqual(detectSkills('(Java), [Go-lang] / Rust!'), ['Java', 'Rust']);
  assert.deepEqual(compareSkills('Uses vite.config', ['config']).matched, []); // "." before custom term
});

test('special characters in resume skills are escaped, not treated as regex', () => {
  const r = compareSkills('Need C++, Node.js and (Obj)C? plus a.b*c', ['C++', 'Node.js', '(Obj)C?', 'a.b*c', 'x+y']);
  assert.deepEqual(r.matched, ['C++', 'Node.js', '(Obj)C?', 'a.b*c']);
  assert.deepEqual(r.notRequested, ['x+y']);
  // "C++" must not match plain "C", and "node.js" must not match "nodexjs".
  const r2 = compareSkills('C and nodexjs', ['C++', 'Node.js']);
  assert.deepEqual(r2.matched, []);
});

test('duplicate resume skills (via aliases) count once', () => {
  const r = compareSkills('TypeScript', ['ts', 'TypeScript', 'typescript']);
  assert.deepEqual(r.matched, ['TypeScript']);
  assert.deepEqual(r.notRequested, []);
});
