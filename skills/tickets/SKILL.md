---
name: tickets
description: >-
  Use when the user asks to file or edit a Linear ticket, split an agreed design into tickets, or
  finish an interrupted filing. Stop once they are in Linear, without building them.
---

# Tickets

Return a request to build or design something to the caller.

With the `linear` CLI and `--no-use-default-template`, unless the user names a template, file what
the user asks for and edit only tickets they name. Never set status, assignee or priority, create a
label, delete a ticket or comment unasked. Take the team and project from the request, the parent
ticket or the project's files. If they leave the team or the project open, ask before you create
anything. Never pick one from Linear's lists or from where other tickets are, even when only one
seems to fit. File without a project only when they use none.

For a design or an interrupted set, follow [file slices](../../playbooks/file-slices.md). File a
single requested ticket without asking first:

1. Search for an open ticket that covers it. Read each match. If one does, return its link.
2. Create it, titled with the result, or "Fix" and the symptom for a bug.

```markdown
<What changes and why, in a sentence or two. For a bug: steps, expected and actual result.>

## Out of scope

- <Only what a reader might expect.>

## Acceptance

- [ ] <A result someone can check.>
```

Leave out file names, code steps and unconfirmed causes. Ask about open decisions.

If a create fails or its result is lost, list and read tickets created since, archived included. Use
an exact match. Otherwise ask before creating again.

Attach needed files that the user points to or approves with the slices, using `linear issue attach`
without `--public`. A file several slices use goes on the parent. Link online files.

Return each link. Name files left out.
