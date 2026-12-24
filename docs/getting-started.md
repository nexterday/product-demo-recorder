# Getting started

## Try it with the sample app

The repository has a small app in three versions: the original, a redesign, and one with the main button removed.

```bash
git clone https://github.com/nexterday/product-demo-recorder.git
cd product-demo-recorder
npm install
npm run demo
```

In a second terminal:

```bash
demo-recorder record http://127.0.0.1:4171/ -o my.flow.json
demo-recorder render my.flow.json -o out/v1
demo-recorder render my.flow.json -o out/v2 --url http://127.0.0.1:4172/
```

The last command stops at the Save button, because the redesign calls it "Create project". Look at the suggestion and confirm it:

```bash
demo-recorder render my.flow.json -o out/v2 --url http://127.0.0.1:4172/ --accept 4 --update
```

`--update` saves the new names, so the next run needs no confirmation.

## Before you record your own app

- **A replay really clicks.** Use a test environment, never production.
- **Text you type is saved** in the flow file and visible in the video. Passwords and fields that look like keys or codes are left out; see [Logins and test data](logins-and-test-data.md).
- **Use sample data.** Names and addresses on the screen end up in the pictures.

## Recording tips

- Use the Chrome window with the red Stop button. It confirms each step, and the button never appears in the video.
- Press Stop when you are done. This saves your clicks; `render` then makes the video. Closing the window or pressing Ctrl+C in the terminal works too.
- Wait for each page to finish before the next click.
- Keep a flow to one task and about ten steps. Short videos are watched to the end.
- Set the title with `--title "Create a project"`. It appears in the video and the guide.
