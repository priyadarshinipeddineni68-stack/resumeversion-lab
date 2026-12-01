// Pure, deterministic keyword-overlap logic. No I/O, no statistical model.
const { DICTIONARY } = require('./dictionary');

const DISCLAIMER = 'Keyword overlap only. This does not predict hiring outcomes.';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normalize = (s) => String(s).trim().toLowerCase().replace(/\s+/g, ' ');

// Boundary rule: a term must not touch a letter, digit, "+" or "#" on either side,
// and must not have "." directly before it ("js" never matches inside "node.js").
// A "." directly after is fine, so a term ending a sentence still matches.
const BEFORE = '(?<![a-z0-9+#.])';
const AFTER = '(?![a-z0-9+#])';

function termRegex(term) {
  const body = normalize(term).split(' ').map(escapeRegex).join('\\s+');
  return new RegExp(BEFORE + body + AFTER, 'gi');
}

function buildIndex(dictionary) {
  const aliasToName = new Map();
  const candidates = [];
  for (const { name, terms } of dictionary) {
    for (const term of terms) {
      aliasToName.set(normalize(term), name);
      candidates.push({ term: normalize(term), name });
    }
  }
  return { aliasToName, candidates };
}

const defaultIndex = buildIndex(DICTIONARY);
const indexFor = (dictionary) => (dictionary === DICTIONARY ? defaultIndex : buildIndex(dictionary));

/**
 * Single pass, longest match first. Candidates are sorted by length (longest first);
 * each match claims its character span, and a later (shorter) candidate is only
 * accepted where it does not overlap a claimed span. So "React" cannot match inside
 * "React Native", and "C" cannot match inside "C++".
 * Returns the set of skill names found.
 */
function scan(text, candidates) {
  const source = String(text || '');
  const claimed = []; // [start, end) spans
  const overlaps = (s, e) => claimed.some(([cs, ce]) => s < ce && e > cs);
  const found = new Set();
  const sorted = [...candidates].sort((a, b) => b.term.length - a.term.length);
  for (const { term, name } of sorted) {
    if (!term) continue;
    for (const m of source.matchAll(termRegex(term))) {
      const start = m.index;
      const end = start + m[0].length;
      if (overlaps(start, end)) continue;
      claimed.push([start, end]);
      found.add(name);
    }
  }
  return found;
}

/** Return the dictionary skill names that appear in the text, in dictionary order. */
function detectSkills(text, dictionary = DICTIONARY) {
  const found = scan(text, indexFor(dictionary).candidates);
  return dictionary.map((d) => d.name).filter((n) => found.has(n));
}

/** Map a resume skill string to its canonical dictionary name, or keep it as written. */
function canonicalSkill(skill, dictionary = DICTIONARY) {
  return indexFor(dictionary).aliasToName.get(normalize(skill)) || String(skill).trim();
}

/**
 * Compare a job description with a resume's documented skills.
 * Candidate terms = every dictionary alias + the literal text of each resume skill
 * (so custom skills not in the dictionary are found too). All are matched in one
 * longest-first pass; aliases collapse to one canonical skill.
 * Returns { matched, missing, notRequested, coverage: { matched, detected }, disclaimer }.
 */
function compareSkills(jobDescription, resumeSkills = [], dictionary = DICTIONARY) {
  const index = indexFor(dictionary);
  const resumeByKey = new Map(); // normalized canonical name -> display name
  const resumeCandidates = [];
  for (const s of resumeSkills) {
    if (typeof s !== 'string' || !s.trim()) continue;
    const canon = canonicalSkill(s, dictionary);
    const key = normalize(canon);
    if (!resumeByKey.has(key)) resumeByKey.set(key, canon);
    resumeCandidates.push({ term: normalize(s), name: canon });
  }

  const found = scan(jobDescription, [...index.candidates, ...resumeCandidates]);
  const foundKeys = new Set([...found].map(normalize));

  // Order: dictionary skills in dictionary order, then custom resume skills in resume order.
  const detected = dictionary.map((d) => d.name).filter((n) => found.has(n));
  for (const [key, canon] of resumeByKey) {
    if (foundKeys.has(key) && !detected.some((d) => normalize(d) === key)) detected.push(canon);
  }

  const matched = detected.filter((n) => resumeByKey.has(normalize(n)));
  const missing = detected.filter((n) => !resumeByKey.has(normalize(n)));
  const notRequested = [...resumeByKey].filter(([k]) => !foundKeys.has(k)).map(([, v]) => v);
  return {
    matched,
    missing,
    notRequested,
    coverage: { matched: matched.length, detected: detected.length },
    disclaimer: DISCLAIMER,
  };
}

module.exports = { compareSkills, detectSkills, canonicalSkill, DISCLAIMER };
