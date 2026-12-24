# Product Demo Recorder

Product demo videos and documentation screenshots that stay up to date. Click through your web app once. When the interface changes, one command makes the video, the step-by-step guide and every screenshot again.

![Creating a project in a sample app, recorded with Product Demo Recorder](https://raw.githubusercontent.com/nexterday/product-demo-recorder/main/docs/images/demo.webp)

- **Four results from one recording:** an MP4 video, an animated image for your README, a Markdown guide with marked screenshots, and an interactive demo in a single HTML file.
- **Survives redesigns:** buttons are recognised by what they are, not by a CSS selector. If a step can't be found safely, Product Demo Recorder stops instead of clicking something else.
- **Repairs only what broke:** show the new way for one step and keep the rest of the recording.
- **Languages, dark mode and phones:** make every version from the same recording.
- **Runs on your computer:** no account, no upload, no tracking, no ffmpeg.

Product Demo Recorder is at an early stage. The flow format may still change before 1.0.

## Quick start

You need Node.js 20 or later and Google Chrome.

```bash
npm install -g product-demo-recorder
```

Record a flow. Chrome opens; click through your app and press the red Stop button when you are done.

```bash
demo-recorder record http://localhost:3000 -o create-project.flow.json
```

Make the video, guide and demo:

```bash
demo-recorder render create-project.flow.json
```

After the next change to your interface, run the second command again.

## What you get

| File | Use it for |
| --- | --- |
| `demo.mp4` | Website, release notes, social media |
| `demo.webp` | README files and documentation pages |
| `demo.html` | An interactive product demo people can click through, also inside an `iframe` |
| `guide.md` and `images/` | Help pages and user manuals |
| `report.json` | Your own scripts |

## When the interface changes

Product Demo Recorder compares every element on the page with the one you recorded: its role, name, surroundings, field name and position.

| What changed | What Product Demo Recorder does |
| --- | --- |
| Moved, restyled, or reworded slightly | Finds it and tells you |
| Reworded completely | Stops and names the closest match. Confirm it with `--accept` |
| Replaced by other steps | `demo-recorder repair` opens the app at that point so you can show the new way |
| Removed | Leave it out with `--skip` |

As a test, 20 steps recorded on Moodle 4.5 were replayed on Moodle 5.3, which has a redesigned interface. 17 were found without help, two needed a repair and one no longer existed. The [matching page](docs/matching.md) has the details and the limits.

## Languages, themes and devices

```bash
demo-recorder render create-project.flow.json --locale en,de,fr --theme light,dark --device desktop,mobile
```

This makes twelve sets of files. Captions and guides are written in English, German, French, Spanish and Italian.

## See what changed between two versions

```bash
demo-recorder compare out/v1 out/v2
```

The result is a Markdown page with before and after pictures, with the changed areas marked. It works well as a visual changelog or in a design review.

## Documentation

- [Getting started](docs/getting-started.md)
- [Logins and test data](docs/logins-and-test-data.md)
- [Keeping documentation screenshots current in CI](docs/ci.md)
- [How steps are matched, and the limits](docs/matching.md)
- [Flow file reference](docs/flow-files.md)

## How it compares

- **Screen recorders** give you one video. After a redesign you record it again.
- **Hosted demo builders** such as Arcade or Supademo have editing, analytics and team features that Product Demo Recorder lacks. Product Demo Recorder is for people who want the files in their own repository.
- **Playwright or Cypress scripts** give you full control. Product Demo Recorder needs no script and adds the camera, captions and guide.

## Contributing and security

Bug reports and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). Please report security problems privately as described in [SECURITY.md](SECURITY.md).

## License

Copyright 2026 Nexterday. Licensed under the [Apache License 2.0](LICENSE).
