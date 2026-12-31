# More than one set of files

## Languages, dark mode and phones

```bash
demo-recorder render create-project.flow.json --locale en,de --theme light,dark --device desktop,mobile
```

This makes one set of files for each combination. Captions exist in English, German, French, Spanish and Italian.
`{locale}` in `--url` is replaced by the language.

The devices are `desktop`, `tablet` and `mobile`. A phone layout with other navigation than the desktop needs its own recording. More limits:
[How steps are matched](matching.md#limits).

## Comparison

```bash
demo-recorder compare out/v1 out/v2
```

This shows two versions side by side, with the changes marked. The result is in the folder `comparison`; `-o` chooses another one.
