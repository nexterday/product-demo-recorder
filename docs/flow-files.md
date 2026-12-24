# Flow file reference

A flow is a JSON file that is meant to be read, edited and kept in git.

```json
{
  "version": 1,
  "title": "Create a project",
  "titles": { "de": "Ein Projekt anlegen" },
  "url": "http://localhost:3000/",
  "viewport": { "width": 1280, "height": 800 },
  "steps": [
    { "action": "click", "target": { "role": "button", "name": "New project" } },
    { "action": "fill", "value": "Spring launch", "values": { "de": "Frühjahrsaktion" }, "target": { "role": "textbox", "name": "Project name" } }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `action` | `click`, `fill`, `select` or `press` |
| `value`, `values` | Text or option, and versions of it per language |
| `env` | Environment variable that holds a secret. Its name starts with `RETAKE_` |
| `text`, `texts` | Your own caption, and versions of it per language |
| `target` | Description of the element; see [How steps are matched](matching.md) |
| `frame`, `tab` | Where the step happened, if not on the main page |
