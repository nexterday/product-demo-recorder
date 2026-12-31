# Product Demo Recorder

Records a task in a web application once, and makes the video and the guide again whenever the application changes.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.svg"><img src="docs/images/overview-light.svg" width="100%" alt="A button in an application was called Save and is now called Create. In a manual made by hand, the picture still shows Save. With this program, one command makes the pictures again, and the manual shows Create."></picture>

It is made for people who write manuals and help pages. You click through a task once in Chrome. From that recording, one command makes a
video, an animated image, an interactive demo and a written guide with pictures.

```bash
npm install -g product-demo-recorder
demo-recorder record http://localhost:3000 -o create-project.flow.json
demo-recorder render create-project.flow.json
```

![Creating a project in a sample app, recorded with Product Demo Recorder](https://raw.githubusercontent.com/nexterday/product-demo-recorder/main/docs/images/demo.webp)

*The animated image of a real recording, made with the sample application.*

The program is at an early stage, and the format of the recordings may still change before version 1.0.

## What happens when ...

Five cases, always drawn in the same way: the application above, the steps of the recording below. A filled step works.

### ... a button moves?

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/scene-moved-dark.svg"><img src="docs/images/scene-moved-light.svg" width="100%" alt="Three steps. In the recording, the button New project is on the left. After a redesign it is on the right. The program finds it by its name, and all four steps of the recording work."></picture>

**You:** run `render` again. Small changes of the wording are found too, and reported.

### ... a button gets a new name?

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/scene-renamed-dark.svg"><img src="docs/images/scene-renamed-light.svg" width="100%" alt="Three steps. Step 4 clicks on Save, but the page has only a button Create project. The program stops, names Create project as the closest match and leaves the old files as they are. You confirm with accept 4 and update, and the new name is saved."></picture>

**You:** look at the suggestion and confirm it. If no match is safe, the program stops. It does not click something else.

### ... a step is replaced by others?

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/scene-repair-dark.svg"><img src="docs/images/scene-repair-light.svg" width="100%" alt="Three steps. A button became a menu, and step 3 of the recording no longer works. The command repair opens Chrome at this step, and you show the new way with two clicks. The recording now has the steps 1, 2, two new ones and 4."></picture>

**You:** run `demo-recorder repair` and show the new way. With `--skip`, a step that no longer exists is left out.

### ... there is a password?

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/scene-password-dark.svg"><img src="docs/images/scene-password-light.svg" width="100%" alt="Three steps. While recording you type a password. The recording holds only the name of a variable, DEMO_PASSWORD. For a later run you set this variable on your computer, and the pictures show dots."></picture>

**You:** set the variable before each run. Other text that you type is saved and visible, so use sample data.
[Logins and test data](docs/logins-and-test-data.md)

### ... nobody notices that the application has changed?

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/scene-ci-dark.svg"><img src="docs/images/scene-ci-light.svg" width="100%" alt="Three steps. A developer changes the application. The build server replays the recording with the command check. The exit code tells the result: 0 if all steps match, 1 if something changed, 2 if a step is broken."></picture>

**You:** add `demo-recorder check` to your build server once. [Screenshots in CI](docs/ci.md)

## What it cannot do

Drag and drop, file uploads and menus that open on hover are not supported. Buttons without any text or label are hard to find
again. There is no editor, no statistics and no team function; hosted services such as Arcade or Supademo offer these. All limits
are listed under [How steps are matched](docs/matching.md).

Everything runs on your computer. There is no account, no upload and no tracking.

## Evidence

Twenty steps were recorded on Moodle 4.5 and replayed on Moodle 5.3, which has a redesigned interface.

Seventeen steps were found without help, two needed a repair, and one no longer existed.

The program was improved during this trial, so results with other applications may be lower.

## Set it up

1. Install Node.js 20 or later and Google Chrome.
2. Use a test system. **A replay really clicks.**
3. Run the three commands [at the top](#product-demo-recorder). The second one opens Chrome: click through the task, then press the red
   Stop button.
4. Run the third command again after each change of the application.

| You want to | Page |
|:--|:--|
| Try it with a sample application | [Getting started](docs/getting-started.md) |
| Know when a step is found again | [How steps are matched](docs/matching.md) |
| Make sets per language, dark mode or phone, or compare two versions | [More than one set of files](docs/variants.md) |
| Edit a recording by hand | [Format of recordings](docs/flow-files.md) |

See also [changes](CHANGELOG.md) and [contributing](CONTRIBUTING.md). Please report security problems as described in the
[security policy](SECURITY.md).

## Colophon

| Checks on `main` | Current release | Node.js | Licence |
|:--|:--|:--|:--|
| [![Result of the latest checks](https://img.shields.io/github/actions/workflow/status/nexterday/product-demo-recorder/ci.yml?branch=main&style=flat-square&label=&color=57534c)](https://github.com/nexterday/product-demo-recorder/actions/workflows/ci.yml) | [![Latest release](https://img.shields.io/github/v/release/nexterday/product-demo-recorder?include_prereleases&style=flat-square&label=&color=57534c)](https://github.com/nexterday/product-demo-recorder/releases) | 20 or later | [Apache License 2.0](LICENSE) |

Copyright 2026 [Nexterday](https://github.com/nexterday).
