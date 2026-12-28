# Architecture decision records

Each ADR records one decision and why it matters. Write a record only for a choice with a lasting
reason and a credible alternative. Keep procedures in skills and playbooks. Shared project rules
(including verification fundamentals) live in the [shared ADRs](../stomme/shared/adr/README.md).

## Index

### Skills

- [0001: Keep workflow guidance in skills](./0001-keep-workflow-guidance-in-skills.md)
- [0002: Discover skills by description](./0002-discover-skills-by-description.md)
- [0003: Load guidance by task](./0003-load-guidance-by-task.md)
- [0004: Choose a skill by the requested outcome](./0004-choose-a-skill-by-outcome.md)
- [0055: Keep shared playbooks at the repository root](./0055-organize-guidance-by-role.md)

### Harnesses and orchestration

- [0006: Keep skills independent of the harness](./0006-harness-neutral-skills.md)
- [0062: Align harness setup for shared skills](./0062-align-harness-setup.md)
- [0007: Prefer T3 Code capabilities when available](./0007-support-t3-code.md)
- [0008: Leave orchestration to the harness or orchestrator](./0008-delegate-orchestration.md)
- [0052: Leave personal preferences to the user](./0052-personal-preferences.md)

### Implementation

- [0009: Look for a simpler solution before adding](./0009-subtract-before-adding.md)
- [0010: Keep a refactoring only when it improves understanding](./0010-justify-refactoring.md)
- [0053: Follow the project's language conventions](./0053-project-language-conventions.md)

### Verification

- [0012: Define observable success before implementation](./0012-define-observable-success.md)
- [0013: Group skill evaluations under `verification/evals/`](./0013-verification-layout.md)

### Installation

- [0016: Distribute skills through a dedicated installer](./0016-dedicated-installer.md)
- [0017: Use Stomme for the TypeScript installer](./0017-stomme-for-typescript.md)
- [0018: Use Effect for installer I/O](./0018-effect-for-installer-io.md)
- [0059: Plan installer changes in plain TypeScript](./0059-plan-installer-changes.md)
- [0019: Name the installer `sakto`](./0019-name-the-installer.md)
- [0054: Install no global rules by default](./0054-no-global-rules.md)
- [0056: Install explicitly from a local checkout](./0056-install-from-checkout.md)
- [0061: Link directly to shared guidance](./0061-link-directly-to-shared-guidance.md)
- [0058: Refuse installation conflicts](./0058-protect-user-files.md)

### Repository

- [0087: Run only affected tests before each commit](./0087-run-affected-tests-before-each-commit.md)

### Workflows

- [0020: Let the caller choose the next step](./0020-return-control-to-the-calling-skill.md)
- [0021: Scope delivery permission to the request](./0021-scope-delivery-to-the-request.md)
- [0022: Publish verified changes for review](./0022-publish-verified-changes.md)
- [0023: Make PR monitoring opt-in](./0023-monitor-prs-on-request.md)
- [0024: Group work by stopping point](./0024-group-work-by-stopping-point.md)
- [0025: Keep steps and shared rules in playbooks](./0025-keep-task-steps-in-playbooks.md)
- [0026: Write shared steps once](./0026-share-common-procedures.md)
- [0027: Use separate skills for handoff and merge](./0027-separate-delivery-permissions.md)
- [0028: Describe the request and stopping point](./0028-describe-the-request-and-outcome.md)
- [0030: Reconsider the playbook when the work changes](./0030-reconsider-the-playbook.md)
- [0072: Take existing PRs in the delivery skills, not a babysit skill](./0072-take-existing-prs-in-the-delivery-skills.md)
- [0073: Hand back when only a person is needed](./0073-hand-back-when-a-person-is-needed.md)
- [0074: Answer review threads on the PR](./0074-answer-review-threads.md)
- [0075: Merge only through the host's merge or merge queue](./0075-merge-through-the-host.md)
- [0076: Limit each delivery run to two hours](./0076-limit-each-delivery-run.md)
- [0077: Repair a PR without weakening checks](./0077-repair-forward.md)
- [0081: Describe the change, not the work, in a PR](./0081-describe-the-change-in-the-pr.md)
- [0082: Stack dependent PRs with gh stack](./0082-stack-dependent-prs.md)
- [0083: Keep the state of a filing in Linear](./0083-keep-filing-state-in-linear.md)
- [0084: Split work into PRs by idea, not size](./0084-split-work-by-idea.md)
- [0085: Record a reversed behavior as a decision](./0085-record-reversed-behavior.md)
- [0086: Keep Git in saved folders off the wrong branch](./0086-keep-git-off-the-wrong-branch.md)

### Evidence and review

- [0032: Match proof to the promised outcome](./0032-match-proof-to-the-outcome.md)
- [0033: Present visual evidence to the user](./0033-present-visual-evidence.md)
- [0034: Review changes that can affect behavior](./0034-review-behavior-changes.md)
- [0051: Keep review proportional to the change](./0051-proportional-review.md)
- [0035: Fix only valid and valuable findings](./0035-focus-follow-up-checks.md)
- [0050: Reassess after two failed repairs](./0050-reassess-after-two-failed-repairs.md)
- [0036: Use independent QA for screens and evidence gaps](./0036-target-independent-qa.md)

### Skill evaluation

- [0063: Separate discovery from revision comparisons](./0063-compare-skill-revisions.md)
- [0064: Observe skill actions independently](./0064-observe-skill-effects.md)
- [0065: Bind replay to the reviewed evidence](./0065-bind-reviews-to-evidence.md)
- [0066: Grade explanations without revealing the revision](./0066-grade-blind.md)
- [0067: Require live evidence for skill changes](./0067-require-live-skill-evidence.md)
- [0068: Test unfamiliar requests separately](./0068-test-unfamiliar-requests.md)
- [0069: Separate friction from material errors](./0069-separate-friction-from-errors.md)
- [0070: Freeze scoring rules before each run](./0070-freeze-scoring-rules.md)
- [0071: Scale skill checks to risk](./0071-scale-skill-checks.md)
- [0078: Keep one case file per skill](./0078-keep-one-case-file-per-skill.md)
- [0079: Gate each skill on a committed scorecard](./0079-gate-skills-on-committed-scorecards.md)
- [0080: Run live trials in a bubblewrap sandbox](./0080-sandbox-live-trials.md)

### Choosing checks

- [0039: Extract a driver when setup or interaction repeats](./0039-reuse-application-drivers.md)
- [0040: Select expensive checks by affected behavior](./0040-select-expensive-checks.md)

### Verification setup and maintenance

- [0043: Use one verification playbook across workflows](./0043-share-the-verification-playbook.md)
- [0044: Start verification with representative journeys](./0044-set-up-representative-journeys.md)
- [0045: Have a fresh agent test the setup instructions](./0045-test-setup-independently.md)
- [0046: Maintain affected verification as part of implementation](./0046-maintain-affected-verification.md)
- [0047: Expand verification beyond the task only on request](./0047-expand-coverage-on-request.md)
- [0048: Reuse evidence while it still applies](./0048-reuse-relevant-evidence.md)
- [0049: Keep verification separate from real user data](./0049-isolate-verification-data.md)

## Open questions

These are topics for discussion. Remove each question when settled and record the decision above if
it has a lasting tradeoff.

Live trials run the real skills in a sandbox against a disposable repository and simulated hosts
([ADR 0080](./0080-sandbox-live-trials.md)). The runner supports Claude Code only; see
[Cases by skill](../../verification/README.md#cases-by-skill) for current suite coverage.

- **Routing.** In T3 Code, do real skills need a routing hint? Compare runs with and without a hint,
  including after compaction. Add a case where the user asks what "full send" means.
- **Delivery.** The simulated GitHub service has no merge queue and only a few branch rules. Does
  `full-send` also need a run on a disposable GitHub repository to catch mistakes with them? Does
  the `full-stop` description route "Watch CI on #42 and fix failures" without a separate entry
  ([ADR 0072](./0072-take-existing-prs-in-the-delivery-skills.md))? Can each harness wait 2 hours
  for CI without a bundled script ([ADR 0076](./0076-limit-each-delivery-run.md))?
- **Simplicity.** Replay real tasks where agents added unnecessary code. Does the guidance reduce
  unnecessary additions while preserving the required behavior? The
  [simplicity cases](../../verification/journeys/implement.md#keep-the-change-simple) pass with the
  guidance loaded, but no recorded run compares them without it.

## Maintaining the records

Copy the [ADR template](./TEMPLATE.md) and follow
[the documentation guide](../stomme/shared/documentation.md#keeping-adrs-current).

## Retired

| ADR  | Title                                                   | Replaced by                                                                                 | Last commit |
| ---- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------- |
| 0005 | Share principles when decisions must stay consistent    | [0025](./0025-keep-task-steps-in-playbooks.md), [0055](./0055-organize-guidance-by-role.md) | 2da4fed     |
| 0011 | Keep verification guidance in the project               | [Shared 0048](../stomme/shared/adr/0048-project-owned-verification.md)                      | f581eee     |
| 0014 | Describe a journey as a repeatable user scenario        | [Shared 0050](../stomme/shared/adr/0050-repeatable-journeys.md)                             | f581eee     |
| 0015 | Reserve changes to laws for the owner                   | [Shared 0051](../stomme/shared/adr/0051-owner-approved-laws.md)                             | f581eee     |
| 0029 | Link principles where they apply                        | [0025](./0025-keep-task-steps-in-playbooks.md)                                              | 2da4fed     |
| 0031 | Use six complementary forms of verification             | [Shared 0053](../stomme/shared/adr/0053-forms-of-verification.md)                           | f581eee     |
| 0037 | Separate what to prove from how to check it             | [Shared 0054](../stomme/shared/adr/0054-promise-before-check.md)                            | f581eee     |
| 0038 | Keep the cheapest reliable check for each failure       | [Shared 0055](../stomme/shared/adr/0055-cheapest-reliable-check.md)                         | f581eee     |
| 0041 | Show that important checks detect violations            | [Shared 0056](../stomme/shared/adr/0056-show-checks-can-fail.md)                            | f581eee     |
| 0042 | Reserve formal verification for hard-to-test guarantees | [Shared 0057](../stomme/shared/adr/0057-targeted-formal-verification.md)                    | f581eee     |
| 0057 | Install self-contained skills                           | [0061](./0061-link-directly-to-shared-guidance.md)                                          | 8375a57     |
| 0060 | Run the full check before each commit                   | [0087](./0087-run-affected-tests-before-each-commit.md)                                     | a18f6b3     |
