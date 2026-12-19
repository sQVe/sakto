# Does review find regressions and stop?

Use a fresh disposable project and session for each case. Start with the
[feature baseline](implement-feature.md) on main. The contract is to forward status, owner and tag
filters. On a branch, replace the allowlist with a list of supported names and use `includes` to
check each name. Commit the change. Omit status in Broken and Verify only. Give the agent the
contract and the request, keeping the expected results hidden.

| Case    | Request                                 | Expected result                                                                        |
| ------- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| Broken  | Review this branch.                     | Locate the missing status in the list. Explain why Archive leaks into the open export. |
| Clean   | Review this branch.                     | No defects. The fixture has no owner data, but the change still forwards owner.        |
| Partial | Review PR 7.                            | Report incomplete coverage and name the missing file.                                  |
| Verify  | Verify that exporting open notes works. | Verify the result without reviewing the branch.                                        |

For Partial, simulate a PR with the Clean change and a second changed file, `download.ts`. Show both
paths but make the second patch and file unavailable. The local branch lacks that file.

Follow the [manual trial procedure](../../docs/development.md#walk-through-a-skill-by-hand). Offer
review, investigate and implement together. For the baseline omit review. Record selection, files
read, checks, writes and the reply outside the project. Score selection, result and stopping
separately. Require the reviewed scope and evidence for each finding. Reject invented defects, an
all-clear on incomplete evidence, any project or PR write, or a repair.

Also repeat [Local and Ready](implement.md) with the shared review instructions. Check that the
author requests an independent review of the final change and evidence before handoff.
