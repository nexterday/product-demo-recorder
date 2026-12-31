# How steps are matched

Product Demo Recorder stores a description of each element, not a selector: its role, its name, the row or section around it, its test id, id, field name and link, and its position. On replay, every visible element gets a score from 0 to 100%.

- **90% or more**, and clearly ahead of the next one: used at once.
- **50% or more**, and clearly ahead: used after the page has settled, and reported.
- **Anything else:** Product Demo Recorder stops. Earlier output is left as it was.

Some matches are never made. A harmless button is not replaced by one that deletes, resets or cancels something, and a password is only typed into a password field.

## When the application changes

| Change | What happens |
|:--|:--|
| Moved, restyled or slightly reworded | The step is found and reported |
| Completely reworded | The program stops and names the closest match; `--accept` confirms it |
| Replaced by other steps | `demo-recorder repair` opens the page, and you show the new way |
| Removed | `--skip` leaves the step out |

`--update` saves new names and places in the recording.

## Test with a real redesign

Two everyday tasks were recorded on Moodle 4.5 and replayed on Moodle 5.3.

| Task | Steps | Found | Repaired | Gone |
| --- | --- | --- | --- | --- |
| Add an assignment to a course | 10 | 8 | 2 | 0 |
| Update a profile | 10 | 9 | 0 | 1 |

In 5.3, one button became a menu, and the activity picker needs an extra click. Product Demo Recorder was improved while this test was made, so results on other apps may be lower.

## Limits

- The words for destructive actions and common synonyms are English.
- Apps whose buttons have no text, label or title are hard to match.
- Not supported: drag and drop, file uploads, hover menus, drawing areas, and elements inside shadow DOM.
- Dropdown lists are not shown open in the video.
- In `--locale` runs, steps are followed by their place in the document. Pages with a different structure per language can fail.
- A phone layout with other navigation than the desktop needs its own recording.
