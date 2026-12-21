# Add a feature

Check the request and project conventions for decisions that affect what users see. Recheck when the
caller changes a requirement, even after editing has started. If a decision remains open, keep
partial edits local and return the decision and its consequences without publishing.

1. Before editing, record an example of what the user should be able to do and what they should
   observe, with the project's tool for recording expectations if it has one. Identify existing
   behavior to preserve.
2. Choose a repeatable check for the example and a boundary case that would expose a plausible
   mistake. For CSV export, a title containing a comma must still occupy one field.
3. Before the change, run the check and confirm it fails because the behavior is missing. If you
   cannot show that failure, record a verification gap.
4. Make the smallest change that delivers the example. First check whether removing or simplifying
   existing logic delivers it. Update affected checks and journeys. Preserve existing expectations
   unless the request changes them. Changing a project law requires owner approval.
5. Run the checks on the finished change. Report the expected and observed results.
