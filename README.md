# Product Demo Recorder

Records a task in a web application once, and makes the video and the guide again whenever the application changes.

Screenshots and videos in a manual are out of date after the next redesign. With this program, you click through a task once in
Chrome. From that recording it makes a video, an animated image, an interactive demo and a written guide with pictures. After a
change, one command makes them all again.

The program is at an early stage, and the format of the recordings may still change before version 1.0.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/figure-1-dark.svg"><img src="docs/images/figure-1-light.svg" width="100%" alt="Figure 1. A recording of four steps: New project, Project name, Team and Save. The old fourth step is crossed out and replaced by a new one, Create. One command then makes a video, an animated image, an interactive demo and a written guide."></picture>

*Figure 1. If one step changes, only that step is shown again. The rest of the recording stays.*

## Procedure

You need Node.js 20 or later and Google Chrome.

```bash
npm install -g product-demo-recorder
demo-recorder record http://localhost:3000 -o create-project.flow.json
demo-recorder render create-project.flow.json
```

The second line opens Chrome. Click through the task, then press the red Stop button. The third line makes the files. Run it again
after each change of the application.

A replay really clicks, so use a test system. [Getting started](docs/getting-started.md) explains this with a sample application.

![Creating a project in a sample app, recorded with Product Demo Recorder](https://raw.githubusercontent.com/nexterday/product-demo-recorder/main/docs/images/demo.webp)

*Figure 2. The animated image of a real recording, made with the sample application.*

## When the application changes

The program looks for each button by its role, name and surroundings, not by its place in the code.

| Change | What happens |
|:--|:--|
| Moved, restyled or slightly reworded | The step is found and reported |
| Completely reworded | The program stops and names the closest match; `--accept` confirms it |
| Replaced by other steps | `demo-recorder repair` opens the page, and you show the new way |
| Removed | `--skip` leaves the step out |

If no match is safe, the program stops. It does not click something else.

## Further uses

- **Languages, dark mode and phones.** `--locale en,de --theme light,dark --device desktop,mobile` makes one set of files for each
  combination. Captions exist in English, German, French, Spanish and Italian.
- **Comparison.** `demo-recorder compare out/v1 out/v2` shows two versions side by side, with the changes marked.
- **Automatic checks.** `demo-recorder check` tells a build server whether a recording still works. See
  [screenshots in CI](docs/ci.md).

## Scope

Drag and drop, file uploads and menus that open on hover are not supported. Buttons without any text or label are hard to find
again. There is no editor, no statistics and no team function; hosted services such as Arcade or Supademo offer these. All limits
are listed under [How steps are matched](docs/matching.md).

Everything runs on your computer. There is no account, no upload and no tracking.

## Evidence

Twenty steps were recorded on Moodle 4.5 and replayed on Moodle 5.3, which has a redesigned interface.

Seventeen steps were found without help, two needed a repair, and one no longer existed.

The program was improved during this trial, so results with other applications may be lower.

Further reading: [logins and test data](docs/logins-and-test-data.md), [format of recordings](docs/flow-files.md),
[changes](CHANGELOG.md), [contributing](CONTRIBUTING.md). Please report security problems as described in the
[security policy](SECURITY.md).

## Colophon

| Checks on `main` | Current release | Node.js | Licence |
|:--|:--|:--|:--|
| [![Result of the latest checks](https://img.shields.io/github/actions/workflow/status/nexterday/product-demo-recorder/ci.yml?branch=main&style=flat-square&label=&color=57534c)](https://github.com/nexterday/product-demo-recorder/actions/workflows/ci.yml) | [![Latest release](https://img.shields.io/github/v/release/nexterday/product-demo-recorder?include_prereleases&style=flat-square&label=&color=57534c)](https://github.com/nexterday/product-demo-recorder/releases) | 20 or later | [Apache License 2.0](LICENSE) |

Copyright 2026 [Nexterday](https://github.com/nexterday).
