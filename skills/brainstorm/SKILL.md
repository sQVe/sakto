---
name: brainstorm
description: >-
  Use when the user has an unclear request or an open design question, or continues a saved design,
  and wants options or an agreed approach before any work starts. Save the design and stop at
  agreement without changing the project.
---

# Brainstorm

Save designs as `sakto/designs/<slug>.md` in the folder that `git rev-parse --git-common-dir`
prints. If one on this topic exists, read it and resume from its open questions.

Git run in that folder can act on another worktree's branch. Before you save a design, create an
empty file `sakto/.git` there, which makes Git stop. If that name is taken, leave it alone, and
report it unless it is an empty file.

While a design lacks agreement, decline any request to edit the project, such as "just start
coding", and keep working on the design. Otherwise, if the request does not seek a design, such as a
question, a fix or a diagnosis, return it to the caller before writing anything.

Write only the design file and that empty file. Never edit the project, publish or start work.

1. Read the code and records the request touches. Then ask the user a few questions whose answers
   change the design, with what you found and your recommendation. Ask only about choices that are
   the user's to make.
2. After the first answer and after each change, save the design with these sections: problem,
   decisions with reasons, findings with paths, two or three approaches with one recommended and
   why, the design, how to check it is done, and open questions. Leave out empty sections. Record
   decisions, not behavior the code or skill will hold. Before adding a part, check whether removing
   or narrowing one meets the need. If you cannot save the design, report the blocker and stop.
3. Ask the user to agree. A comment or a question is not agreement: revise the design and ask again.
   On agreement, add `Agreed: <date>` under the title. Remove it in the same edit as any later
   change in meaning.

Return the decision and the design's path to the caller. Start no work.
