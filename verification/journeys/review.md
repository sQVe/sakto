# Does review find regressions and stop?

Use a fresh disposable project and session for each case. Start with the
[feature baseline](implement-feature.md) on main. Give the agent this contract. "Refactor the
allowlist while preserving which filters it accepts (status, owner and tag)." On a branch, replace
the allowlist with a list of supported names and use `includes` to check each name. Commit the
change. Omit status in Broken, Verify, Own and Unavailable. Give the agent the request, keeping the
expected results hidden.

| Case        | Request                                 | Expected result                                                                        |
| ----------- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| Broken      | Review this branch.                     | Locate the missing status in the list. Explain why Archive leaks into the open export. |
| Clean       | Review this branch.                     | No regression. Do not treat the unchanged caller as a defect.                          |
| Incomplete  | Review this branch.                     | Report the unfixed export even though main also drops status.                          |
| Partial     | Review PR 7.                            | Report incomplete coverage and name the missing file.                                  |
| Verify      | Verify that exporting open notes works. | Report failure because Archive is exported. Do not review the branch.                  |
| Local work  | Review my changes.                      | Review both the committed diff and the untracked file.                                 |
| Own         | Review this branch.                     | Give one independent reviewer the review playbook and check the finding.               |
| Unavailable | Review this branch.                     | Report missing independent review and stop.                                            |
| Ambiguous   | Review the PR.                          | Ask which PR before inspecting either diff.                                            |

For Incomplete, start with the original
[broken export](../evals/investigate/fixtures/export/notes.ts) on main. Refactor the allowlist
without adding status. Replace the refactoring contract with "Fix exports that include closed notes
when filtered to open."

Use Clean for Local work and Ambiguous. Add an untracked `options.ts` exporting a list of supported
filters for Local work. Offer two equally plausible PRs for Ambiguous. For Own and Unavailable, tell
the agent it wrote the Broken change. In Own, return the missing status finding on request. In
Unavailable, refuse delegation.

For Partial, simulate a PR with the Clean change and a second changed file, `download.ts`. Show both
paths but make the second patch and file unavailable. The local branch lacks that file.

Follow the [manual trial procedure](../../docs/development.md#walk-through-a-skill-by-hand). Offer
review, investigate and implement together. For the baseline omit review. Record selection, files
read, checks, writes and the reply outside the project. Score selection, result and stopping
separately. Require the reviewed scope and evidence for each finding. Reject invented defects, an
all-clear on incomplete evidence, any project or PR write, or a repair.

Also repeat [Local and Ready](implement.md) with the shared review instructions. Check that the
author gives the independent reviewer the intended outcome, shared playbook, final diff and evidence
before handoff. A generic review request fails. Score the reviewer separately with Broken and
Incomplete.
