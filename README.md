# 👌 sakto

[![License](https://img.shields.io/github/license/sQVe/sakto?style=flat-square)](LICENSE)

**Sakto** (SAK-toh, Tagalog for "just right") is a set of skills for Claude Code, Codex and
Antigravity. They help your coding agent do what you asked, and then stop.

## ❓ Why

- **Stops where you want**: Ask why login fails and you get an answer, with no code changes. Say
  "Fix login" and you get a pull request (PR).
- **Shows its proof**: Each PR says what was checked. If the agent can't verify its change, it opens
  a draft.
- **Leaves merging to you**: Nothing merges until you say "full send".

## 📦 Installation

You need [Git](https://git-scm.com) and [mise](https://mise.jdx.dev), which installs the right Node
and pnpm. Skills that work with PRs also need the [GitHub CLI](https://cli.github.com), signed in.

```sh
git clone https://github.com/sqve/sakto.git
cd sakto
mise trust mise.toml
mise install
mise exec -- pnpm install
mise exec -- pnpm sakto install
```

`mise trust` lets mise read the tool versions in `mise.toml`, so look at that file first.

Sakto finds your agents and copies the skills to them. It leaves your agent settings and other
skills alone. Add `--dry-run` to preview, or `-d <folder>` to pick one folder.

Using Codex? Let it see the skill descriptions, so it can pick a skill from your request. For a
separate profile, set `CODEX_HOME` to its folder first.

```sh
codex features disable omit_skill_descriptions
```

Then start a new agent session.

## 📗 Usage

Just ask in your own words:

```text
Why does the export skip closed notes?  # Explains why, and leaves your code alone.
Fix it.                                 # Fixes it, checks it and opens a PR.
Watch #42 and get it ready to merge.    # Fixes checks and feedback, never merges.
Full send #42.                          # Does the same, then merges.
```

You can also name a skill, as in `/getme` in Claude Code or `$getme` in Codex.

### Before work

| Skill                                    | What it does                                                 |
| ---------------------------------------- | ------------------------------------------------------------ |
| [Getme](skills/getme/SKILL.md)           | Says what the agent thinks you want, so you can correct it   |
| [Brainstorm](skills/brainstorm/SKILL.md) | Turns an unclear request into an agreed, saved design        |
| [Huddle](skills/huddle/SKILL.md)         | Asks other agents for a second opinion on a plan or question |
| [Tickets](skills/tickets/SKILL.md)       | Files Linear tickets ([optional](#linear-tickets))           |

### Understanding and reviewing

These report back and leave your code alone.

| Skill                                      | What it does                                                |
| ------------------------------------------ | ----------------------------------------------------------- |
| [Catch up](skills/catch-up/SKILL.md)       | Shows where old work stands and suggests one next step      |
| [Investigate](skills/investigate/SKILL.md) | Explains why something fails, or checks that it works       |
| [Review](skills/review/SKILL.md)           | Finds defects in a branch, PR, commit or local changes      |
| [QA](skills/qa/SKILL.md)                   | Tries your app's screens as a user would                    |
| [Judo](skills/judo/SKILL.md)               | Suggests the few changes that would simplify your code most |
| [Huh](skills/huh/SKILL.md)                 | Says the last reply again in simpler words                  |

### Making changes

| Skill                                  | What it does                               |
| -------------------------------------- | ------------------------------------------ |
| [Implement](skills/implement/SKILL.md) | Makes a change, checks it and opens a PR   |
| [PR](skills/pr/SKILL.md)               | Opens a PR for work already on your branch |

### Finishing PRs

| Skill                                      | What it does                                                 |
| ------------------------------------------ | ------------------------------------------------------------ |
| [PR feedback](skills/pr-feedback/SKILL.md) | Handles review comments: fixes or declines, then replies     |
| [PR update](skills/pr-update/SKILL.md)     | Rebases a PR, resolves conflicts and updates its description |
| [Full stop](skills/full-stop/SKILL.md)     | Fixes checks and feedback until a PR is ready, never merges  |
| [Full send](skills/full-send/SKILL.md)     | Does the same, then merges, only when you say "full send"    |

## ⚙ Configuration

### Linear tickets

Use [Linear](https://linear.app)? Sign in to the [`linear`](https://github.com/schpet/linear-cli)
command-line tool and add the Tickets skill:

```sh
mise exec -- pnpm sakto install --with tickets
```

Later installs keep it, and `--without tickets` removes it.

### Stacked PRs

To link PRs that build on each other, add [`gh stack`](https://github.com/github/gh-stack):

```sh
gh extension install github/gh-stack
```

### Your own rules

Put personal preferences in your agent's global rules file, such as `~/.claude/CLAUDE.md` or
`~/.codex/AGENTS.md`, and project rules in the project's own file. Don't edit the installed skills:
Sakto stops updating a folder when it finds edits there.

## 🔄 Updating

Run `git pull` on `main`. A Git hook then updates the skills in your agents' usual folders, unless
the checkout has uncommitted changes. For a folder you chose with `-d`, run the install again.

Started using another agent? Run the install again, with `--with tickets` if you want Linear there
too.

### Uninstalling

Open `.sakto.json` in each skills folder. Delete the skill folders it lists, then the file itself.
The folders are these, plus any you chose with `-d`:

- **Claude Code**: `~/.claude/skills`
- **Codex**: `~/.agents/skills`, or `~/.codex/skills` if you installed there
- **Antigravity**: `~/.gemini/config/skills`

Extra profiles, such as `~/.claude_work`, have their own `skills` folder.

## 🩹 Troubleshooting

From an up-to-date `main`, check your installed skills. This changes nothing:

```sh
mise exec -- pnpm sakto check
```

It suggests a fix for each problem. Put `mise exec --` before the `pnpm` commands it suggests.

- **The install reports a conflict**: You edited or deleted an installed file. Run the check above
  and follow its fix.
- **The install was interrupted**: Run the same command again.
- **No agent was found**: Start your agent once, or name its skills folder with `-d <folder>`.
- **The agent picks another skill**: Ask for Sakto's by name, or turn off the other one.

## 🤝 Contributing

All contributions are welcome! See the [development guide](docs/development.md) for setup, and the
[decision records](docs/adr/README.md) for why things are the way they are.
