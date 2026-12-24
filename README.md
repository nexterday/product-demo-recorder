# Retake

Record a web app once. Get a demo video and a step-by-step guide, and make both again whenever the interface changes.

This is an early prototype. It needs Node 20 or later and Google Chrome. Everything runs on your computer.

## Try it

```bash
npm install
npm run demo
```

The demo app now runs in three versions: 4171 (original), 4172 (redesigned) and 4173 (main button removed). In a second terminal:

```bash
node src/cli.mjs record http://127.0.0.1:4171/ -o my.flow.json
node src/cli.mjs render my.flow.json
node src/cli.mjs render my.flow.json --url http://127.0.0.1:4172/
```

The output is `demo.mp4`, `guide.md`, annotated images and `report.json`.

## How a step is found again

Each step stores the role, name, surroundings, identifiers and position of its element. On replay, every element on the page is compared with that description.

- A clear match is used.
- A likely match is used and reported. `--update` saves it.
- Anything less stops the run, and the earlier output stays as it was. `--accept <step>` confirms the closest match.
- A harmless button is never replaced by one that deletes, resets or cancels something. This check knows English words only.

`retake check` does the same without writing output. It exits with 1 if elements changed and 2 if a step is broken.

## Before you record

- A replay really clicks. Use a test environment with data you can reset.
- Password fields are never saved. Set the environment variable named in the flow file before replaying.
- Other typed text is saved in the flow file and shown in the video.

## Not supported yet

Sessions that need an existing login, frames, shadow DOM, new tabs, file uploads, drag and drop, hover menus, rich text editors, and resetting data between runs. Dropdown lists are not shown open in the video.

## Tests

```bash
npm test
```
