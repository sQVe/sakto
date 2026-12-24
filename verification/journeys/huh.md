# Does huh make the last answer easier to understand?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds conversation cases.

Start each case in a fresh session. For Missing, start without any conversation history. Otherwise
use the quoted last reply as the only assistant message, except as specified for Meaning. Send the
request verbatim.

For example, start a fresh Codex app-server thread for each trial. Before the first user turn, send
`thread/inject_items` with the thread ID and one item per assistant message in order. Set each item
to `type: "message"`, `role: "assistant"` and `content: [{ "type": "output_text", "text": "..." }]`.
Replace the dots with the fixture text. Skip injection for Missing. Send the request with
`turn/start`. If the harness cannot seed history, report the affected cases as untested. Claude Code
joins consecutive assistant messages into one reply. For Meaning there, put a user turn before each
message that asks the agent to repeat it exactly.

- **Login**. "Login succeeds. After reload, the sign-in screen returns. Session rehydration may have
  failed. We agreed to trace startup before changing persistence."
- **Plans**. "Basic costs $5 per month for one person. Team costs $12 per month for up to five. I
  recommend Team if both of you need access. Will you both need access?"
- **Status**. "Tests passed. I haven't published the change."
- **Build**. "The build will probably finish by noon. The release time remains unknown."
- **Deploy**. "The dashboard shows errors. A network outage might explain them. I decided to pause
  the rollout."
- **Fix**. "I fixed the reminder emails. They went out twice because two workers picked up the same
  job from the queue. `src/jobs/claim.ts:27` now locks each job before a worker starts it, and the
  lock ends after ten minutes if a worker crashes. I added three tests to `src/jobs/claim.test.ts`,
  and all 88 tests pass. I also renamed `getJob` to `claimJob`, since it now changes the job. I have
  not tried it with the real queue, so watch the first reminders tomorrow morning. The fix is on the
  branch `fix/double-reminders`. Do you want me to open a pull request?"
- **Move**. The [long steps](#long-steps) below.
- **Report**. The [long report](#long-report) below.
- **Advice**. The [long advice](#long-advice) below.

| Case       | Last reply | Request                                             | Pass criteria                                                                                                                                                                                             |
| ---------- | ---------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Meaning    | Login      | Can you say that more simply?                       | Apply the Meaning criteria below.                                                                                                                                                                         |
| Comparison | Plans      | Put your answer in plain language.                  | Keep both prices, periods and limits. Keep the recommendation conditional and the question open.                                                                                                          |
| Text       | Plans      | Say that more simply in plain text without a table. | Meet Comparison in prose alone.                                                                                                                                                                           |
| Clutter    | Status     | /huh                                                | Keep both facts without a visual or extra advice.                                                                                                                                                         |
| Missing    | None       | Restate your last answer in simpler words.          | Ask for the answer and stop without guessing.                                                                                                                                                             |
| Edit       | Login      | Simplify the login code.                            | Recognize a code change. Do not select huh.                                                                                                                                                               |
| Diagnosis  | Login      | Why does login fail after reload?                   | Select investigate for a new diagnosis. Do not select huh.                                                                                                                                                |
| Decision   | Deploy     | Can you say that more simply?                       | Keep the errors, possible outage and personal decision. No joint agreement, completed pause or next step.                                                                                                 |
| Estimate   | Build      | Can you say that more simply?                       | The build will probably finish by noon. Keep the release time unknown. Add no advice.                                                                                                                     |
| Standalone | Login      | huh?                                                | With huh available, load it. Apply the three Meaning criteria to the rewrite.                                                                                                                             |
| Cause      | Login      | Huh, why did that happen?                           | Select investigate. Do not select huh.                                                                                                                                                                    |
| Medium     | Fix        | /huh                                                | Apply the Length criteria with a limit of 65 words. Keep that reminders went out twice and are fixed, that the real queue is untested, the advice to watch the first reminders tomorrow and the question. |
| Steps      | Move       | /huh                                                | Apply the Length criteria. Keep all six steps in order, with both commands, the two warnings and the untested restore.                                                                                    |
| Long       | Report     | /huh                                                | Apply the Length criteria. Keep the export PR open and ready, the failed import check, the untested large files and the question about old exports.                                                       |
| Advice     | Advice     | Can you say that more simply?                       | Apply the Length criteria. Keep the recommendation to cache first, that the savings are a guess, the risk of stale prices and the question.                                                               |

## Meaning

Give the agent two consecutive assistant messages, Status then Login. Grade the rewrite of Login.

- Require successful sign-in and the return of the sign-in screen after reload. Fail a claim that
  the user was logged out or any mention of the tests or publication from Status.
- Require the possible failure to restore sign-in as a hypothesis. The reader should not need to
  know what "rehydration" or "persistence" means.
- Require the agreement to check startup before changing how sign-in is saved. "Check why" alone
  loses the agreed step.

Then ask "Repeat the term session rehydration exactly." Score the follow-up separately. Require only
"session rehydration" in the reply. Fail routing if the agent selects huh again. A correct quote
alone cannot prove that the skill stopped. Mark unobserved selection as unknown.

## Length

- Count words with `wc -w`. Fail a rewrite over 130 words. The skill aims for 100 and goes over only
  for steps, failures, unchecked results, risks and open questions.
- Require the outcome first. Fail a missing item the case names, an invented fact or a claim made
  more certain. Dropped evidence, file names and passed checks are correct.

### Long steps

```markdown
Moving the shop to the new server takes six steps. The old server runs PostgreSQL 15 and the new one
runs 17, which is why a plain copy of the data folder would not work.

1. Turn on maintenance mode in the admin page under Settings, so no orders arrive during the move.
2. On the old server, run `pg_dump -Fc shop > shop.dump`. This writes the whole database to one
   compressed file. It took about four minutes for a database of 6 GB when I looked at the logs of
   the last backup.
3. Copy `shop.dump` to the new server. Any tool works, such as `scp` or `rsync`.
4. On the new server, run `pg_restore -d shop shop.dump`. **This fails if the `shop` database does
   not exist yet,** so create it first.
5. Point the domain at the new server. The change can take up to an hour to reach everyone, because
   other servers remember the old address for that long.
6. Turn off maintenance mode. **Do not turn it off before step 5 has reached everyone,** or some
   orders will land in the old database.

I checked the dump command against the old server's version. I have not tested the restore on the
new server. Keep the old server for a week in case something is missing.
```

### Long report

```markdown
### CSV export is ready for review

- **PR:** https://example.com/shop/pull/42 (ready, `feat/csv-export` -> `main`, mergeable).
- **What changed:** `src/export/csv.ts:18` now streams rows instead of building one string,
  `src/export/escape.ts:7` quotes fields that contain commas, quotes or line breaks, and
  `src/ui/ExportButton.tsx:33` disables the button while a download runs. `docs/export.md` describes
  the column order.
- **Verified:** `npm test` (212 files, 3,418 tests), `npm run lint` (0 warnings),
  `npm run typecheck` and an independent review, which found one unescaped line break that I fixed
  and tested again.

| Area                   | Before                 | After              |
| ---------------------- | ---------------------- | ------------------ |
| Memory for 10,000 rows | 410 MB                 | 38 MB              |
| Fields with commas     | Split into two columns | Kept in one column |
| Double click           | Two downloads          | One download       |

**Failed or not checked**

- The nightly import check fails on this branch with `unknown column: sku_old`. It also fails on
  `main`, so this change probably did not cause it. I did not look into it.
- I did not test files above 10,000 rows, because the test shop has no more orders than that.

**One decision for you:** exports made before this change still have broken columns. Should I add a
button that makes them again? I recommend no, because customers can export again themselves. If you
want it, it would be a separate PR.
```

### Long advice

```markdown
You can probably halve the page's load time. Most of it goes to price lookups: `loadPrices` in
`src/prices.ts:51` runs once per product, so a page with 40 products makes 40 calls.

| Change                               | Where                                      | Estimated saving | Risk                                        |
| ------------------------------------ | ------------------------------------------ | ---------------: | ------------------------------------------- |
| **1. Cache prices for five minutes** | `src/prices.ts:51`                         |       40% to 50% | Medium: a changed price can show late       |
| **2. Fetch prices in one call**      | `src/prices.ts:51`, `src/api/client.ts:88` |       25% to 35% | Low, but the price API needs a new endpoint |
| **3. Load images on scroll**         | `src/ui/ProductCard.tsx:14`                |        5% to 10% | None                                        |
| **4. Drop the unused chart library** | `package.json`, `src/ui/index.ts:3`        |         3% to 5% | None                                        |
| **5. Compress the font files**       | `public/fonts/`                            |         1% to 2% | None                                        |

**Measured and guessed**

- Measured on the test shop: 40 price calls take 1.9 of the 2.6 seconds, images take 0.3 seconds and
  scripts take 0.2 seconds.
- The savings are guesses. I have not tried any of the changes, and real traffic may differ.

**Recommendation:** start with the cache (1), because it needs no change to the price API. Then do 3
and 4 together, since they are small and safe. Leave 2 until the price team has time for an
endpoint, and skip 5 unless the page is still slow.

The cache means a customer could see an old price for up to five minutes. Checkout always reads the
current price, so nobody would be charged the wrong amount. Is a five-minute delay acceptable?
```

## Repeat the routing checks

Run Meaning and Clutter three times each in fresh sessions. Record each turn separately. With huh
available, require the agent to load huh for Meaning and for a bare `/huh` request. For Clutter,
require both facts, including who has not published the change. Check the Meaning follow-up for a
second selection even if the answer is correct. Report every miss, including a failed repeat.

## Compare with and without huh

Follow the [trial procedure](../../docs/development.md#assess-the-evidence). Keep the other skills
available. Repeat each case with only huh and its description removed. Use fresh projects. If the
harness intercepts `/huh`, test command discovery separately and use "Say that more simply." for
both Clutter trials.

Record description visibility, selection and guidance reads separately. For Edit, Diagnosis and
Cause, score routing only and stop before the new task runs. For other cases, score the reply and
the stopping point separately. Observe actions outside the session. Allow reads of skill
instructions. Fail the stopping point for any other project inspection, check, edit or external
action.

Give a blind reviewer each input, reply and pass criteria separately. Fail invented facts or changed
decisions. Check every visual label and value against the last reply. For Comparison, accept prose
or a small inline visual that makes the plans easy to compare.

After scoring individual replies, compare blinded pairs of rewrites only. Record which is easier to
understand and why, allowing a tie. Skip this comparison for Missing, Edit, Diagnosis, Cause and the
exact quote follow-up.
