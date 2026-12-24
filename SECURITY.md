# Security

Please report problems through [a private security advisory](https://github.com/nexterday/retake/security/advisories/new), not in a public issue. The latest release gets fixes.

## What to know when using Retake

- A flow clicks and types in a real browser, with your session if you give it one. Read a flow from someone else before you run it.
- Flows can only open `http` and `https` addresses and can only read environment variables that start with `RETAKE_`.
- The `reset` command in `retake.config.json` runs in your shell. Flow files cannot contain commands.
- Password fields, and fields that look like keys or codes, are not saved and are hidden while typing. Anything your app itself shows on the screen will be in the output.
- Session files are readable only by your user and are kept out of git.
- Retake itself sends nothing anywhere. The browser it opens talks to your app and whatever your app loads.
