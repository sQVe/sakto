# Upload captures

Upload only pictures and short videos. Try `--attach` on `gh pr create` or `gh pr edit` first, which
replaces each local path. If GitHub refuses a file, keep the pictures that uploaded and make sure
the PR is open without local paths, then use a browser you can control:

1. Open the PR in a new tab. Continue only if it shows a signed-in account that can edit the
   description.
2. Edit the description and add the files there, not in the comment box. Wait for a link to each
   file. Move each picture's whole tag to its place, such as a table cell, and keep a video's link
   alone in its own paragraph. Then save.
3. Reload the PR. Confirm that every picture shows and the other text is unchanged.

Use the signed-in browser only for this upload. Never merge, comment or change settings there. Never
handle passwords, codes or cookies, or borrow another browser's session.

If there is no browser, it is signed out or the upload fails, leave the PR open without local paths
or a lone before picture. In your report, name each missing picture, its local path and the reason.
If the browser is signed out, say that the user must sign in once in that browser, on the machine
where you run. A sign-in in another browser does not count.
