# Add a feature

Check the request and project conventions for decisions that affect what users see. Recheck when the
caller changes a requirement, even after editing has started. If a decision remains open, keep
partial edits local and return the decision and its consequences without publishing.

1. Before editing, record an example of what the user should be able to do and what they should
   observe, in the project's tests if it has them. Identify existing behavior to preserve.
2. Choose a repeatable check for the example and a boundary case that would expose a plausible
   mistake.
3. [Show the failure and make the change](change-behavior.md). In a project with tests, write the
   missing test first. Stub any missing function. Preserve existing expectations unless the request
   changes them. Report the failure to the user, but leave it out of the PR.
4. Run the checks on the finished change. Report the expected and observed results. To show an
   example of the output, print it whole in one run of the final code. Copy what it printed
   unchanged, without the command. If the change alters existing output, run the same example on the
   base too. Checks that only compare print nothing to copy.
