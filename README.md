# ResumeVersion Lab

Track resume versions, log the jobs each one was sent to, and see how the resume's documented skills compare with each job description — using plain keyword overlap, no AI.

- **Live:** https://resumeversion-lab.vercel.app
- **Repo:** https://github.com/priyadarshinipeddineni68-stack/resumeversion-lab

React + Vite client in `client/`, Node + Express API in `server/`. Data is kept as JSON files in `server/data/`. No database, login or external services.

## Run

```bash
npm install
npm run dev     # API on :3101, UI on http://localhost:5180
npm test        # 18 matcher tests
npm run build   # client/dist + server/public (used in production)
npm start       # production: Express serves the built client and API together
```

The server respects `PORT` (host-assigned) and falls back to `API_PORT` for local dev. `CLIENT_PORT` moves the Vite dev server. `DATA_DIR` moves the JSON files (e.g. `/data` on Render).

`server/data/` ships with 2 sample resumes and 2 applications. Delete those files to start empty — they are recreated as `[]` on next start.

## Deploy

Currently deployed on **Vercel** (see the Live link above). `api/index.js` wraps the Express app as a serverless function and seeds `/tmp` with the bundled demo data on each cold start, so the demo set is always visible. Vercel has no writable disk, so **anything added through the UI is ephemeral** — it lives only until the serverless instance is recycled.

For persistence, the repo also ships a Render blueprint ([`render.yaml`](render.yaml)) that mounts a 1 GB disk at `/data`. One-click deploy:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/priyadarshinipeddineni68-stack/resumeversion-lab)

## API

| Method | Path | |
|---|---|---|
| GET / POST | `/api/resumes` | List, create |
| GET / PUT / DELETE | `/api/resumes/:id` | Read, replace, delete (409 if linked to applications) |
| GET | `/api/resumes/:id/applications` | Applications this resume was sent to |
| GET / POST | `/api/applications` | List (optional `?status=...`), create |
| GET / PUT / DELETE | `/api/applications/:id` | Read, replace, delete |
| GET | `/api/applications/:id/comparison` | Three skill lists + coverage |
| GET | `/api/health` | `{ ok: true }` |

**Validation errors** return `400 { error, errors: { field: message } }`. **404** for missing records and unknown routes. **409** when a linked resume can't be deleted. Status must be one of `saved`, `applied`, `interview`, `rejected`, `offer`; dates are `YYYY-MM-DD`.

## How matching works

Logic lives in [`server/src/skills/matcher.js`](server/src/skills/matcher.js); the dictionary of ~160 skills with aliases is in [`dictionary.js`](server/src/skills/dictionary.js).

1. **Resume skills** are normalised through the dictionary's aliases (`js` → JavaScript, `postgres` → PostgreSQL). Unknown skills are kept as written.
2. **Candidates** are every dictionary alias plus each resume skill's literal text — so custom skills like "Storybook" are found too.
3. **One pass, longest match first.** Each match claims its characters; a shorter term cannot match inside a claimed span. So "React" does not match inside "React Native", and "C" does not match inside "C++".
4. **Boundary rule.** Case-insensitive. A term must not touch a letter, digit, `+` or `#` on either side, and must not have `.` directly before it. A trailing `.` is fine. Special characters are escaped, so `C++` and `Node.js` work as plain text.
5. **Compare.** Returns `matched`, `missing`, `notRequested`, and `coverage = { matched, detected }`.

Every result carries the label: **"Keyword overlap only. This does not predict hiring outcomes."**

### Limits

- Only dictionary skills or skills on the linked resume can be detected. Anything else is invisible to the matcher.
- Words, not meaning: "no Java experience needed" still counts Java.
- No weighting of required vs nice-to-have, no frequency counting.
- Ambiguous words are only matched in unambiguous phrasings (`go` only as "golang", REST only as "rest api", Excel only as "microsoft excel", C and R only via specific phrases).

## Design decisions

- **Storage behind one module.** Only [`server/src/repository.js`](server/src/repository.js) touches disk. Writes go to a temp file in the same folder, then rename — a crash can't leave a half-written file. Writes are queued per collection. To swap in MongoDB, reimplement this one file with the same methods (`list`, `get`, `find`, `create`, `update`, `remove`); routes, validation and the matcher don't change.
- **Keyword overlap, not judgement.** The matcher explains every result as a plain list. It can't understand meaning or negation, can't tell "required" from "nice to have", and says nothing about whether an application will succeed.
