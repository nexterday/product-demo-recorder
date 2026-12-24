# Contributing

Thanks for helping. For anything larger than a fix, open an issue first so we can agree on the approach.

```bash
npm install
npm test
```

The tests start real Chrome windows in the background and take about a minute.

- Add a test for each change in behaviour. Matching changes need two: one that finds the right element and one that refuses the wrong one.
- Never lower a matching threshold to make a test pass.
- New dependencies need a good reason. There are two today.
- By contributing, you agree that your work is licensed under the Apache License 2.0.
