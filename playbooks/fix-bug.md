# Fix a bug

1. State the expected outcome and [diagnose the failure](diagnose.md). If the cause remains unknown,
   return the evidence and blocker without editing.
2. [Show the failure and make the change](change-behavior.md). Prefer an automated regression test,
   written first if the project has tests. Correct the cause across affected callers without
   weakening existing expectations.
3. Repeat the regression check and report the cause and fix with the result.
