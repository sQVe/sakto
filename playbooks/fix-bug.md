# Fix a bug

1. State the expected outcome and [diagnose the failure](diagnose.md). If the cause remains unknown,
   return the evidence and blocker without editing.
2. Before applying the fix, run a repeatable check and confirm that the bug causes it to fail.
   Prefer an automated regression test. If other evidence confirms the cause but you cannot show the
   original failure, record a verification gap.
3. Correct the cause across affected callers with the smallest change. First check whether removing
   or simplifying existing logic fixes it. Update affected checks and journeys without weakening
   expectations. Changing a project law requires owner approval.
4. Repeat the regression check and report the cause and fix with the result.
