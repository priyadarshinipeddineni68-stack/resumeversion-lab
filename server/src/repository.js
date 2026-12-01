// The only module that touches storage. Each collection is one JSON file in DATA_DIR.
// To swap storage later, reimplement createRepository with the same async methods.
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');

function createRepository(collection) {
  const file = path.join(DATA_DIR, `${collection}.json`);
  let queue = Promise.resolve(); // serialise writes so concurrent requests cannot clobber each other

  // A fresh checkout without data files starts with an empty collection.
  fsSync.mkdirSync(DATA_DIR, { recursive: true });
  if (!fsSync.existsSync(file)) fsSync.writeFileSync(file, '[]\n');

  async function readAll() {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  }

  // Atomic write: write a temp file in the same folder, then rename over the real file.
  // A crash mid-write leaves the old file intact instead of a half-written one.
  async function writeAll(items) {
    const tmp = path.join(DATA_DIR, `.${collection}.${process.pid}.${crypto.randomUUID()}.tmp`);
    try {
      await fs.writeFile(tmp, JSON.stringify(items, null, 2) + '\n');
      // On Windows, rename can briefly fail with EPERM/EBUSY while a reader has the file open.
      for (let attempt = 0; ; attempt++) {
        try {
          await fs.rename(tmp, file);
          break;
        } catch (err) {
          if (attempt >= 4 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) throw err;
          await new Promise((r) => setTimeout(r, 25 * (attempt + 1)));
        }
      }
    } catch (err) {
      await fs.rm(tmp, { force: true });
      throw err;
    }
  }

  function mutate(fn) {
    const run = queue.then(async () => {
      const items = await readAll();
      const { items: next, result } = fn(items);
      if (next) await writeAll(next);
      return result;
    });
    queue = run.catch(() => {});
    return run;
  }

  return {
    list: readAll,
    async get(id) {
      return (await readAll()).find((x) => x.id === id) || null;
    },
    async find(predicate) {
      return (await readAll()).filter(predicate);
    },
    create(data) {
      return mutate((items) => {
        const now = new Date().toISOString();
        const item = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
        return { items: [...items, item], result: item };
      });
    },
    update(id, data) {
      return mutate((items) => {
        const i = items.findIndex((x) => x.id === id);
        if (i === -1) return { result: null };
        const item = { ...items[i], ...data, id, updatedAt: new Date().toISOString() };
        const next = [...items];
        next[i] = item;
        return { items: next, result: item };
      });
    },
    remove(id) {
      return mutate((items) => {
        const next = items.filter((x) => x.id !== id);
        return next.length === items.length ? { result: false } : { items: next, result: true };
      });
    },
  };
}

module.exports = {
  resumes: createRepository('resumes'),
  applications: createRepository('applications'),
};
