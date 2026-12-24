# Logins and test data

A flow can only be repeated if the app starts in the same state each time.

## Sign in with a recorded login

Record the login as a flow of its own:

```bash
retake record http://localhost:3000/login -o login.flow.json
```

The password is not saved. The flow names an environment variable instead, for example `RETAKE_PASSWORD`. Set it, then use the login for other flows:

```bash
retake render create-project.flow.json --login login.flow.json
```

This is the best choice for CI.

## Sign in by hand

For single sign-on or two-factor logins, sign in once and keep the session:

```bash
retake login http://localhost:3000
retake render create-project.flow.json --session .retake/session.json
```

The session file gives access to your account. It is readable only by you and kept out of git. Delete it when you no longer need it.

## Reset the data

`--reset` runs a command before each replay, such as restoring a database:

```bash
retake render create-project.flow.json --reset "npm run db:reset"
```

## Keep the settings in a file

`retake.config.json` in the current folder:

```json
{
  "url": "http://localhost:3000",
  "login": "login.flow.json",
  "reset": "npm run db:reset"
}
```

The reset command runs in your shell. Read a config file from someone else before you use it, as you would with scripts in `package.json`.
