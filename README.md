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

[Investigate](skills/investigate/SKILL.md) explains failures and checks outcomes.
[Implement](skills/implement/SKILL.md) fixes bugs and adds features such as CSV export. Ask to keep
changes local so the agent does not push or open a PR. If the task already has a PR, you get the
local changes and a link to that PR.

[Huh](skills/huh/SKILL.md) restates the last reply in simpler words and stops. Ask "Can you say that
more simply?"

The installer, monitoring and merge skills are still in design.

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
