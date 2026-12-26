# `sakto`

A good coding agent knows when to stop.

_Sakto_ (SAK-toh) means "just right" in Tagalog. These skills help your coding agent take a task as
far as you want it to go.

## How it works

Ask "Why does login fail?" and you get an explanation. Say "Fix login" and you get a pull request
with a fix and proof that it works. If the agent can't verify the fix, it opens a draft and tells
you what's missing. You decide whether it should monitor CI or merge.

### Before work

| Skill                                    | What it does                                                                                                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Getme](skills/getme/SKILL.md)           | Restates what the agent thinks you want from the conversation alone (`/getme`) and stops.                                                             |
| [Brainstorm](skills/brainstorm/SKILL.md) | Turns an unclear request into an agreed design, saves it for later sessions, and edits nothing else.                                                  |
| [Huddle](skills/huddle/SKILL.md)         | Asks other agents for independent second opinions, checks each claim, and reports without editing.                                                    |
| [Tickets](skills/tickets/SKILL.md)       | Files a Linear ticket from your conversation, or splits an agreed design into linked tickets once you approve the split. Say "Do ME-14" to build one. |

### Understanding and reviewing

| Skill                                      | What it does                                                                                                                                               |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Catch up](skills/catch-up/SKILL.md)       | Checks where old work stands from live repo and PR state, and recommends one next step without editing.                                                    |
| [Investigate](skills/investigate/SKILL.md) | Explains failures, checks outcomes, or answers "Why is it this way?" from commits, PRs, and tickets.                                                       |
| [Review](skills/review/SKILL.md)           | Reviews a branch, PR, commit, or local changes and reports defects without fixing or posting to the PR.                                                    |
| [QA](skills/qa/SKILL.md)                   | Has a separate agent try a screen change as a user would ("QA this") and reports faults, fixing them only in work the same conversation is still building. |
| [Judo](skills/judo/SKILL.md)               | Reports the few changes that would let your code do the same with far less, without editing.                                                               |
| [Huh](skills/huh/SKILL.md)                 | Restates the last reply in simpler, shorter words (e.g., "Can you say that more simply?") and stops.                                                       |

### Making changes

| Skill                                  | What it does                                                                                                                                                                                                                                                                       |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Implement](skills/implement/SKILL.md) | Fixes bugs, adds features, refactors, and edits docs, chores, or config, splitting into one-idea PRs. Has a separate agent test screen changes. Keeps work local on request. If an open PR already covers the task, verifies it or adds only missing changes locally and links it. |
| [PR](skills/pr/SKILL.md)               | Removes unnecessary comments added on the branch, writes the title and description, opens the PR, and stops without reviewing, watching, or merging.                                                                                                                               |

### Finishing open PRs

| Skill                                      | What it does                                                                                                                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [PR feedback](skills/pr-feedback/SKILL.md) | Makes one pass over review comments: fixes what is worth fixing, replies, and resolves threads. Comments needing your decision stay open.                                           |
| [PR update](skills/pr-update/SKILL.md)     | Rebases an open PR, resolves conflicts (asking when both sides can't hold), and updates outdated title, body, or pictures.                                                          |
| [Full stop](skills/full-stop/SKILL.md)     | Takes a task's PR or one you name to ready for merge by watching CI, fixing checks, resolving conflicts, and answering feedback. Never merges. "Watch CI on #42" only reports.      |
| [Full send](skills/full-send/SKILL.md)     | Same as Full stop, then merges once at the checked head—only when you say "full send". Hands back unmerged on any failed check, standing objection, or unnamed irreversible effect. |

## Install from a local checkout

Complete the [setup steps](docs/development.md#set-up). From the checkout root, preview the changes
and then install for every agent Sakto finds in your home directory. To pick one folder instead, add
`-d <folder>`.

```sh
pnpm sakto install --dry-run
pnpm sakto install
```

The Tickets skill needs Linear and its `linear` command, so it is optional. Add it with
`pnpm sakto install --with tickets`. Later installs keep it, and `--without tickets` removes it.

The install makes each folder match the checkout. It adds new skills, updates changed ones and
removes skills the checkout no longer has. Run it again at any time to sync. On `main`, a `git pull`
that merges or fast-forwards does this for you, unless the checkout has uncommitted changes. It
syncs `~/.agents/skills`, `~/.claude*/skills`, `~/.codex*/skills` and `~/.gemini/config/skills` when
they hold a `.sakto.json`.

Skills that publish PRs use the GitHub CLI. Install its
[stack extension](https://github.com/github/gh-stack) with `gh extension install github/gh-stack` so
that a PR built on another open PR is stacked on it.

Sakto copies [linked guidance](docs/development.md#link-shared-guidance) into each skill. You can
move the checkout after installation. Keep `.sakto.json` in the destination. It records file
ownership and checksums. Sakto leaves agent settings alone.

If the directory already holds a different folder with a new skill's name, Sakto skips that skill
and says so. If an installed skill contains an edited or missing managed file, Sakto stops before
writing. Use the real directory path without symlinks, and resolve the reported conflicts.

### Check the installed skills

See whether each agent profile in your home directory has the skills in this checkout:

```sh
pnpm sakto check
```

It changes nothing. It checks the folders a pull syncs, including agents with no Sakto skills yet.
It reports installation problems (missing, locally edited or outdated skills) with suggested fixes,
and lists separately anything it could not verify. Either category makes the command fail. Run it
from an up-to-date `main`: from an older checkout, the suggested install would replace newer skills.

The check covers Sakto's files, not your agent's settings. To see what an agent really has, start a
new session and ask which skills it can see.

Your agent may come with skills that do the same job as Sakto's. Both can stay on. If it keeps
picking the other one, ask for Sakto's skill by name, or turn the other one off in your agent's
settings.

### Recover from an interrupted install

Run one installer at a time. If an install stops partway, run it again from the same checkout. It
finishes what is left and still refuses to overwrite your own edits. If the checkout has changed
since, move away any skill folder it skips or reports as changed, then run it again.

## Show skill descriptions in Codex

We recommend showing [skill descriptions](./docs/adr/0062-align-harness-setup.md) so Codex can
choose a skill from your request even when you don't name it.

Run these commands on each machine. For a separate profile, set `CODEX_HOME` to its directory before
running both commands.

```sh
codex features disable omit_skill_descriptions
codex features list | grep omit_skill_descriptions
```

The last column should read `false`. This disables omission, so new sessions see descriptions
alongside skill names and paths.

## Contributing

[Write and assess a skill](./docs/development.md#write-and-assess-a-skill)

[Architecture decisions and open questions](./docs/adr/README.md)
