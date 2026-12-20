# ADR 0061: Link directly to shared guidance

**Date**: 2026-12-18\
**Status**: Accepted

## Context

Contributors need to follow links from a skill to its shared guidance in GitHub and in a local
checkout. Installed skills need to work after the checkout moves. In a CLI trial, Codex, Claude Code
and Antigravity followed links from a self-contained test skill to a playbook and then to a
principle without access to the checkout. A later trial hid the checkout from skills installed by
`sakto`, both in the project and in each tool's skills directory in the home directory. All three
tools followed a skill to a playbook and then to the playbook it links to. We assume Pi works the
same way without testing it. Like Codex, it loads skills from `~/.agents/skills` and the project's
`.agents/skills`.

## Decision

In each `SKILL.md`, link directly to the [shared sources](./0055-organize-guidance-by-role.md) under
`../../playbooks/` and `../../principles/`.

Use [plain inline Markdown links](../development.md#link-shared-guidance) for guidance. The
repository check, evaluation runner and installer use the same loader. Reject unsupported link
syntax before writing so an installed skill cannot silently lose guidance.

At installation, copy the referenced files into the skill, including files they link to in either
shared directory. Preserve the directory layout. Rewrite only Markdown link destinations in
`SKILL.md` that point to those shared sources. Leave nested links unchanged.

Before writing, reject an installation if a local link in the planned skill is broken or resolves
outside the skill.

## Consequences

The installer turns `../../playbooks/diagnose.md` into `playbooks/diagnose.md`. The link from
`diagnose.md` to `verify.md` stays the same. A playbook can also link to `../principles/check.md` in
both layouts.

## Alternatives considered

Supporting HTML and encoded link destinations requires separate rules to find and rewrite each form.
The shared sources use plain Markdown, so authors can use one format across all three tools.

Directory symlinks let the installer copy Markdown unchanged. GitHub returned 404 for both playbook
links through the symlink in the investigation skill. Direct links to the same files worked.

A shared installation directory would require each harness to follow links outside the skill.
