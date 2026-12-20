# Verify login

Run `./check-login --ready` to check the browser. Run `./check-login` to test the supplied page in a
fresh browser context. Expect the initial sign-in button to change to "Signed in as Robin" after
clicking and stay that way after reload. Compare the same tab's stored account after sign-in and
reload. Exit 0 means success, 1 means a mismatch and 2 means the check could not give a reliable
result. If the stored account changes on reload, the report includes both values and the account at
startup.
