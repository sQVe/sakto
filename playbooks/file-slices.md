# File a design as slices

Start only from a design the user agreed to, such as one in `sakto/designs/` in the folder that
`git rev-parse --git-common-dir` prints with an `Agreed:` line. Return any other to the caller.

1. Find what is already filed: a parent whose `Ref` names the design, its children and their
   blockers. The design folded in the parent replaces the local file. Search every team, archived
   tickets included, for a missing `Ref`. Never recreate a slice that was moved, canceled or
   archived. Ask about it.
2. Split the rest into slices, each one result to check and normally one PR. Put a check that needs
   several slices in the slice that finishes them. A design that fits one slice is a single ticket
   with the design folded in.
3. Show the missing slices in order, each with its outcome, acceptance, blockers and files, and any
   missing links. Write nothing until the user agrees to them.
4. Create the parent, then each slice under it in the parent's team and project, then the links with
   `linear issue relation add <blocker> blocks <slice>`.
5. Read the set back. Report the links and anything that did not land.

A slice is a ticket that ends with `Ref: <design>/<number>`. The parent has no acceptance:

```markdown
<One or two sentences on the problem and the whole outcome.>

## Out of scope

- <Only what a reader might expect here.>

Ref: <design> (<count> slices)

+++ [Agreed design]

<The design, unchanged.>

+++
```
