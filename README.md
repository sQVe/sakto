# sakto

[![License](https://img.shields.io/github/license/sQVe/sakto?style=flat-square)](LICENSE)

**Sakto** (SAK-toh, Tagalog for "just right") is a set of skills for Claude Code, Codex and
Antigravity. They help your coding agent do what you asked, and then stop.

Ask why login fails and you get an answer, with no code changes. Say "Fix login" and you get a pull
request (PR) that shows what was checked. Nothing merges until you say "full send".

<br />

## Installation

You need [Git](https://git-scm.com), [mise](https://mise.jdx.dev) and, for PRs, the
[GitHub CLI](https://cli.github.com). `mise trust` accepts the tool versions in `mise.toml`, so look
at that file first.

```sh
git clone https://github.com/sqve/sakto.git
cd sakto
mise trust mise.toml
mise install
mise exec -- pnpm install
mise exec -- pnpm sakto install
```

This copies the skills to every agent it finds. Add `--dry-run` to preview, or `-d <folder>` to pick
one folder. Then start a new agent session.

In Codex, also run `codex features disable omit_skill_descriptions`, so it can pick a skill from
your request.

<br />

## Usage

Ask in your own words, or name a skill, as in `/getme` in Claude Code or `$getme` in Codex.

| Skill                                      | What it does                                                 |
| ------------------------------------------ | ------------------------------------------------------------ |
| [Getme](skills/getme/SKILL.md)             | Says what the agent thinks you want, so you can correct it   |
| [Brainstorm](skills/brainstorm/SKILL.md)   | Turns an unclear request into an agreed, saved design        |
| [Huddle](skills/huddle/SKILL.md)           | Asks other agents for a second opinion on a plan or question |
| [Tickets](skills/tickets/SKILL.md)         | Files Linear tickets ([optional](#configuration))            |
| [Catch up](skills/catch-up/SKILL.md)       | Shows where old work stands and suggests one next step       |
| [Investigate](skills/investigate/SKILL.md) | Explains why something fails, or checks that it works        |
| [Review](skills/review/SKILL.md)           | Finds defects in a branch, PR, commit or local changes       |
| [QA](skills/qa/SKILL.md)                   | Tries your app's screens as a user would                     |
| [Judo](skills/judo/SKILL.md)               | Suggests the few changes that would simplify your code most  |
| [Huh](skills/huh/SKILL.md)                 | Says the last reply again in simpler words                   |
| [Implement](skills/implement/SKILL.md)     | Makes a change, checks it and opens a PR                     |
| [PR](skills/pr/SKILL.md)                   | Opens a PR for work already on your branch                   |
| [PR feedback](skills/pr-feedback/SKILL.md) | Handles review comments: fixes or declines, then replies     |
| [PR update](skills/pr-update/SKILL.md)     | Rebases a PR, resolves conflicts and updates its description |
| [Full stop](skills/full-stop/SKILL.md)     | Fixes checks and feedback until a PR is ready, never merges  |
| [Full send](skills/full-send/SKILL.md)     | Does the same, then merges                                   |

<br />

## Configuration

- **Linear tickets**: Sign in to the [`linear`](https://github.com/schpet/linear-cli) command-line
  tool, then install with `--with tickets`. `--without tickets` removes the skill.
- **Stacked PRs**: To link PRs that build on each other, run `gh extension install github/gh-stack`.
- **Your own rules**: Put them in your agent's rules file, such as `~/.claude/CLAUDE.md`. Don't edit
  the installed skills: one edit stops updates for every skill in that folder.

<br />

## Updating

Run `git pull` on `main`. A Git hook then updates your installed skills. For a folder you chose with
`-d`, or a new agent, run the install again.

If something looks wrong, run `mise exec -- pnpm sakto check`. It changes nothing and suggests a fix
for each problem.

To uninstall, delete the skill folders listed in `.sakto.json` in your agent's skills folder, then
that file.

<br />

## Contributing

All contributions are welcome! See the [development guide](docs/development.md) for setup, and the
[decision records](docs/adr/README.md) for why things are the way they are.
