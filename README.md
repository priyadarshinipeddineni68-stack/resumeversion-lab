# ResumeVersion Lab

Keep track of resume versions, the jobs each one was sent to, and how each resume's documented skills compare with the job description.

- **client/**: React + Vite UI (Resumes and Applications tabs).
- **server/**: Node + Express REST API. Data is stored as JSON files in `server/data/`.

No database, login, API keys, AI or external services are used.

**Live:** _pending first deploy — see [Deploy](#deploy)._

**Repository:** https://github.com/priyadarshinipeddineni68-stack/resumeversion-lab

## Deploy

The repo includes [`render.yaml`](render.yaml), a Render blueprint. In production the Express server serves the built React client from the same port, so one web service is all you need.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/priyadarshinipeddineni68-stack/resumeversion-lab)

Click the button, sign in to Render once with GitHub or Google, and press **Apply**. Render reads `render.yaml`, provisions a free web service with a mounted 1 GB disk at `/data`, runs `npm install && npm run build`, and starts the app with `npm start` on the `$PORT` it provides. The first build takes a few minutes; afterwards the live URL will look like `https://resumeversion-lab.onrender.com`.

The mounted disk means resumes and applications you create survive restarts. Set `DATA_DIR=/data` is handled by the blueprint. The free plan sleeps the service after 15 minutes of no traffic; the next request wakes it in ~30 seconds.

## Run

```bash
npm install        # run once at the repo root; installs the client and server workspaces
npm run dev        # API on :3101 and UI on http://localhost:5180 (Vite sends /api requests to the API)
npm test           # runs the matcher tests with node:test
```

To use other ports, set `API_PORT` and `CLIENT_PORT`, for example `API_PORT=4000 CLIENT_PORT=4001 npm run dev`. The Vite proxy follows `API_PORT`. You can also set `DATA_DIR` to keep the JSON files in another folder.

`server/data/` ships with a small demo set: 2 resumes and 2 applications. To start empty, delete `resumes.json` and `applications.json`. The server recreates each missing file as `[]` when it starts.

## Design decisions

- **Storage is JSON files behind one module.** Only `server/src/repository.js` touches storage. Its async methods are `list`, `get`, `find`, `create`, `update` and `remove`.
  - Each write goes to a temp file in the same folder and is then renamed over the real file. A crash mid-write therefore cannot leave a half-written file.
  - Writes are queued one at a time, so concurrent requests cannot overwrite each other.
  - To move to MongoDB, reimplement that one file with the same methods. Routes, validation and the matcher would not change.
- **Matching is keyword overlap, not judgement.**
  - **What it can do:** find dictionary skills and the resume's own listed skills in the job description, treat aliases as one skill, and explain every result as a plain list.
  - **What it cannot do:**
    - understand meaning or negation
    - tell "required" from "nice to have"
    - recognise skills that are neither in the dictionary nor on the resume
    - say anything about whether an application will succeed

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/resumes` | List resume versions |
| GET | `/api/resumes/:id` | 404 if not found |
| POST | `/api/resumes` | `{ label, targetRole, notes?, skills[] }` → 201 |
| PUT | `/api/resumes/:id` | Replaces the whole record. The same validation applies |
| DELETE | `/api/resumes/:id` | 204. Returns **409** if any application links to this resume |
| GET | `/api/resumes/:id/applications` | Applications this resume was sent to |
| GET | `/api/applications` | Optional `?status=applied` filter |
| GET | `/api/applications/:id` | |
| POST | `/api/applications` | `{ company, roleTitle, jobDescription?, resumeId, submissionDate?, status }` → 201 |
| PUT | `/api/applications/:id` | Replaces the whole record |
| DELETE | `/api/applications/:id` | 204 |
| GET | `/api/applications/:id/comparison` | Skill comparison (described below) |
| GET | `/api/health` | `{ ok: true }` |

`status` must be one of `saved`, `applied`, `interview`, `rejected` or `offer`. `submissionDate` uses the `YYYY-MM-DD` format.

Errors are returned as JSON:

- **400** `{ error, errors: { field: message } }` when validation fails, or when the body is not valid JSON.
- **404** for a missing record or an unknown route.
- **409** when you try to delete a resume that applications still link to.
- **500** for unexpected errors, handled by central middleware.

## How matching works

The logic is in `server/src/skills/matcher.js`. It is a pure function, and `server/src/skills/dictionary.js` holds about 160 skills with their aliases.

1. **Normalise the resume.** Each documented skill is mapped to its dictionary name through the aliases, so `js` becomes JavaScript and `postgres` becomes PostgreSQL. Skills that are not in the dictionary are kept exactly as written.
2. **Collect candidate terms.** The candidates are every dictionary alias plus the literal text of each resume skill. Including the resume's own text means custom skills such as "Storybook" are found too.
3. **Match in one pass, longest first.** Candidates are sorted by length, longest first. Each match claims its characters in the job description, and a shorter term cannot match inside a span that is already claimed. So "React" does not match inside "React Native", and "C" does not match inside "C++". "React Native and React" still detects both. Aliases count as the same skill.
4. **Apply the boundary rule.** Matching ignores case. A term must not touch a letter, a digit, `+` or `#` directly before or after it, and must not have `.` directly before it. A `.` directly after is fine, so a skill at the end of a sentence still matches. Examples:
   - `java` does not match inside `javascript`.
   - `js` does not match inside `node.js`.
   - `c++` and `c#` work as written.

   Special characters in terms are escaped, so they are matched as plain text and never treated as regex.
5. **Compare.** The comparison returns three lists:
   - `matched`: detected in the job description and on the resume.
   - `missing`: detected in the job description but not on the resume.
   - `notRequested`: on the resume but not detected in the job description.

   It also returns `coverage = { matched, detected }`, where `detected` is the total number of distinct skills found in the job description. The UI labels this number **Keyword coverage**.

Every result carries this label: **"Keyword overlap only. This does not predict hiring outcomes."**

### Limits

- Only skills in the dictionary or on the linked resume can be detected. Any other skill in a job description is invisible to the matcher, so it never appears under "missing".
- Matching uses words only, not meaning. A sentence like "no Java experience needed" still counts as Java.
- Ambiguous words are matched only in clear phrasings, to avoid false hits:
  - Go only as "golang".
  - Express only as "express.js".
  - Excel only as "microsoft excel".
  - REST only as "rest api".
  - Single-letter languages (C, R) only through specific phrases.

  Some everyday words, such as "swift", "spark" or "node", can still produce false positives.
- There is no weighting for "required" versus "nice to have", and no counting of how often a skill appears.
