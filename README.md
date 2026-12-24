# `sakto`

A good coding agent knows when to stop.

_Sakto_ (SAK-toh) means "just right" in Tagalog. These skills help your coding agent take a task as
far as you want it to go.

## How it works

Ask "Why does login fail?" and you get an explanation. Say "Fix login" and you get a pull request
with a fix and proof that it works.

If the agent can't verify the fix, it opens a draft and tells you what's missing. You decide whether
it should monitor CI or merge.

[Getme](skills/getme/SKILL.md) answers "Did you understand me?" Type `/getme` to check what the
agent thinks you want before work starts.

[Catch up](skills/catch-up/SKILL.md) checks whether an old task still needs work and suggests what
to do next.

[Investigate](skills/investigate/SKILL.md) explains failures, checks outcomes and answers "Why is it
this way?" from commits, pull requests and tickets. [Implement](skills/implement/SKILL.md) fixes
bugs, adds features such as CSV export, refactors code and makes docs, chore and config changes. It
splits work into PRs that each hold one idea. Ask to keep changes local so the agent does not push
or open a PR. If the task already has a PR, you get the local changes and a link to that PR.

[PR](skills/pr/SKILL.md) opens a pull request for work you already have. It removes unnecessary
comments the work added, writes the title and description, and stops once the PR is open.

[Review](skills/review/SKILL.md) checks a branch, PR, commit or your local changes. It reports the
defects it finds and leaves the fixes and the PR to you.

[Judo](skills/judo/SKILL.md) reports the few changes that would let your code do the same with far
less, and edits nothing.

[PR feedback](skills/pr-feedback/SKILL.md) goes through the review comments on an open pull request
once. It fixes what is worth fixing, replies to the rest and resolves the threads. Comments that
need your decision stay open.

[PR update](skills/pr-update/SKILL.md) rebases an open pull request, resolves its conflicts and
corrects outdated text. It asks when both sides of a conflict can't hold.

[Full stop](skills/full-stop/SKILL.md) takes a task's PR, or one you name, to ready for you to
merge. It waits for CI, fixes failing checks, resolves merge conflicts, answers review comments and
stops when only you are needed. It never merges. "Watch CI on #42" only reports.

[Full send](skills/full-send/SKILL.md) does the same and then merges the PR once, but only when you
say "full send". It merges at the head it checked. It hands the PR back unmerged when a check
failed, a person still objects or merging would do something a revert cannot undo.

[Brainstorm](skills/brainstorm/SKILL.md) turns an unclear request into a design you agree to before
any work starts. It saves the design so a later session can resume it.

[Tickets](skills/tickets/SKILL.md) files a Linear ticket from your conversation, or splits an agreed
design into linked tickets once you approve the split. Say "Do ME-14" to have a ticket built.

[Huh](skills/huh/SKILL.md) restates the last reply in simpler words and stops. Ask "Can you say that
more simply?"

[Huddle](skills/huddle/SKILL.md) asks other agents for independent second opinions on a design, plan
or question. You get one report of where they agree and differ, with each claim checked.

## Install from a local checkout

Complete the [setup steps](docs/development.md#set-up). From the checkout root, preview the changes
and then install into the skills directory your agent reads.

```sh
pnpm sakto install --destination ~/.agents/skills --dry-run
pnpm sakto install -d ~/.agents/skills
```

The install makes the directory match the checkout. It adds new skills, updates changed ones and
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

It changes nothing. It looks in the folders a pull syncs, also when an agent has no Sakto skills
yet. It lists each skill that is missing, changed or different in the checkout, says how to fix it,
and lists apart what it could not verify. Either one makes the command fail. Run it from an
up-to-date `main`: from an older checkout, the suggested install would replace newer skills.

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
