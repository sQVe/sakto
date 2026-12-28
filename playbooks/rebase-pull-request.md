# Rebase a pull request

1. **From the recorded PR head, rebase only the PR's own commits** onto the latest base. Stop if one
   is by someone else. If a lower PR merged, even squashed, leave its commits out with
   `git rebase --onto`.
2. **Resolve each conflict** so both sides' intent holds. If both cannot hold, restore the branch
   and return the decision.
3. **Check.** `git range-diff` from the noted head must show no change beyond resolved conflicts.
   Run the required checks, and treat a failure the rebase caused as a conflict. If you resolved
   any, get a focused review as [Review and repair](review-and-repair.md) describes.
4. **Push** with `--force-with-lease=<branch>:<noted head>`. If refused, stop. Point the PR at the
   branch a lower PR merged into.
