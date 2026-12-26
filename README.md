# `sakto`

A good coding agent knows when to stop.

_Sakto_ (SAK-toh) means "just right" in Tagalog. It is a set of skills, which are instructions a
coding agent loads when a task calls for them. They help your agent take a task as far as you asked,
and no further. They work with Claude Code, Codex and Antigravity.

| You say                | You get                                                 |
| ---------------------- | ------------------------------------------------------- |
| "Why does login fail?" | An explanation. Your code stays unchanged.              |
| "Fix login"            | A pull request (PR) with a fix and proof that it works. |
| "Watch #42 and fix it" | A PR that is ready to merge. You merge it.              |
| "Full send #42"        | The same, and the agent merges it.                      |

If the agent can't verify a fix, it opens a draft PR and tells you what's missing. It merges only
when you say "full send".

## Install

You need:

| Tool                                             | Needed for                                      |
| ------------------------------------------------ | ----------------------------------------------- |
| [Git](https://git-scm.com)                       | Everything                                      |
| [mise](https://mise.jdx.dev)                     | Installing the right versions of Node and pnpm  |
| [GitHub CLI](https://cli.github.com), signed in  | Skills that open, update or merge PRs           |
| [`gh stack`](https://github.com/github/gh-stack) | Optional: linking PRs that build on each other  |
| [`linear`](https://github.com/schpet/linear-cli) | Optional: [Linear tickets](#add-linear-tickets) |

Get Sakto and its dependencies. `mise trust` lets mise read the tool versions in `mise.toml`, so
look at that file first.

```sh
git clone https://github.com/sqve/sakto.git
cd sakto
mise trust mise.toml
mise install
mise exec -- pnpm install
```

Preview what Sakto will add, then install it:

```sh
mise exec -- pnpm sakto install --dry-run
mise exec -- pnpm sakto install
```

Sakto finds the agents in your home directory and copies the skills into the folders they read. It
changes no agent settings and skips folders that hold another skill of the same name. To install
into one folder instead, add `-d <folder>`.

Start a new agent session and ask which skills it can see. In Codex, first
[turn on skill descriptions](#codex-does-not-pick-a-skill).

## Try it

Ask in your own words. You can also name a skill, as in `/getme` in Claude Code or `$getme` in
Codex.

- "Catch me up on #42."
- "Review my local changes."
- "I want to add CSV export, but I'm not sure how. Let's brainstorm."

## Skills

### Before work

| Skill                                    | What it does                                                  |
| ---------------------------------------- | ------------------------------------------------------------- |
| [Getme](skills/getme/SKILL.md)           | Says what the agent thinks you want, so you can correct it.   |
| [Brainstorm](skills/brainstorm/SKILL.md) | Turns an unclear request into an agreed, saved design.        |
| [Huddle](skills/huddle/SKILL.md)         | Asks other agents for a second opinion on a plan or question. |
| [Tickets](skills/tickets/SKILL.md)       | Files Linear tickets. [Optional](#add-linear-tickets).        |

### Understanding and reviewing

These report what they find and leave your code unchanged.

| Skill                                      | What it does                                                   |
| ------------------------------------------ | -------------------------------------------------------------- |
| [Catch up](skills/catch-up/SKILL.md)       | Shows where old work stands and recommends one next step.      |
| [Investigate](skills/investigate/SKILL.md) | Explains why something fails, or checks that it works.         |
| [Review](skills/review/SKILL.md)           | Finds defects in a branch, PR, commit or local changes.        |
| [QA](skills/qa/SKILL.md)                   | Tries your app's screens as a user would and reports problems. |
| [Judo](skills/judo/SKILL.md)               | Suggests the few changes that would simplify your code most.   |
| [Huh](skills/huh/SKILL.md)                 | Says the last reply again in simpler words.                    |

### Making changes

| Skill                                  | What it does                                                         |
| -------------------------------------- | -------------------------------------------------------------------- |
| [Implement](skills/implement/SKILL.md) | Makes a change, checks it and opens one or more PRs. Can stay local. |
| [PR](skills/pr/SKILL.md)               | Opens a PR for work already on your branch.                          |

### Finishing open PRs

| Skill                                      | What it does                                                    |
| ------------------------------------------ | --------------------------------------------------------------- |
| [PR feedback](skills/pr-feedback/SKILL.md) | Goes through review comments once: fixes, replies and resolves. |
| [PR update](skills/pr-update/SKILL.md)     | Rebases a PR, resolves conflicts and corrects its description.  |
| [Full stop](skills/full-stop/SKILL.md)     | Fixes checks and feedback until a PR is ready. Never merges.    |
| [Full send](skills/full-send/SKILL.md)     | Does the same, then merges. Runs only when you say "full send". |

## Customize

### Add Linear tickets

Without Linear, you lose nothing else: Brainstorm saves your design in a file and Implement splits
the work into PRs. If your team uses [Linear](https://linear.app), sign in to its command-line tool
and add the Tickets skill:

```sh
mise exec -- pnpm sakto install --with tickets
```

It files a ticket from your conversation, or splits an agreed design into linked tickets. Later
installs keep it. If you start using another agent, run this command again. Use `--without tickets`
to remove it.

### Add your own rules

Put rules in the instruction file your agent already reads. For personal preferences, such as
writing style, use `~/.claude/CLAUDE.md` or `~/.codex/AGENTS.md`. For a project's conventions, use
the file in that project. Don't edit the installed skills: Sakto stops rather than overwrite your
edits.

## Update

Run `git pull` on `main`. Sakto then updates every folder it has installed into, unless the checkout
has uncommitted changes. To update by hand, or after you start using another agent, run the install
again. It adds new skills, updates changed ones and removes those Sakto has dropped.

## Uninstall

Open `.sakto.json` in each skills folder. Delete the skill folders it lists, then the file itself.
These are the folders, plus any you chose with `-d`:

- **Claude Code:** `~/.claude/skills`
- **Codex:** `~/.agents/skills`, or `~/.codex/skills` if you installed there
- **Antigravity:** `~/.gemini/config/skills`

Extra Claude Code or Codex profiles, such as `~/.claude_work`, have their own `skills` folder.

## Fix problems

See whether each agent has the current skills:

```sh
mise exec -- pnpm sakto check
```

It changes nothing, and suggests a fix for each problem. Put `mise exec --` before the `pnpm`
commands it suggests. Run it from an up-to-date `main`.

### An install stops

- **It reports conflicts.** You edited or deleted an installed file. Run the check above, follow the
  fix it suggests, and install again.
- **It was interrupted.** Run the same command again from the same checkout. It finishes what is
  left.
- **It finds no agent.** Start your agent once, or name its skills folder with `-d <folder>`.

### Codex does not pick a skill

Codex can hide [skill descriptions](docs/adr/0062-align-harness-setup.md), which it needs to choose
a skill from your request. Show them on each machine. For a separate profile, set `CODEX_HOME` to
its directory first.

```sh
codex features disable omit_skill_descriptions
codex features list | grep omit_skill_descriptions
```

The last column should read `false`.

### The agent picks another skill

Your agent may come with skills that do the same job. Both can stay on. Ask for Sakto's skill by
name, or turn the other one off in your agent's settings.

## Contribute

- [Set up and run the checks](docs/development.md)
- [Write and assess a skill](docs/development.md#write-and-assess-a-skill)
- [Decisions and open questions](docs/adr/README.md)
