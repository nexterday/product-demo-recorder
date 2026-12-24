# Keeping documentation screenshots current in CI

`demo-recorder check` replays a flow without making files.

| Exit code | Meaning |
| --- | --- |
| 0 | Every step matches |
| 1 | It works, but labels or elements changed |
| 2 | A step is broken |

## GitHub Actions

```yaml
name: Demos
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  demo:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: npm ci && (npm start &) && npx --yes wait-on http://localhost:3000
      - uses: nexterday/product-demo-recorder@main
        with:
          flow: docs/create-project.flow.json
        env:
          DEMO_PASSWORD: ${{ secrets.DEMO_PASSWORD }}
```

The files are attached to the run, and the guide appears in its summary. Pin the action to a release or commit in your own project.

Do not give secrets to runs for pull requests from forks.
