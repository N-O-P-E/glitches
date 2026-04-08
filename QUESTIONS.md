# Questions

Questions collected during JIRA integration build. Will review together when done.

---

## SearchableSelect & JIRA UI updates

- The `onOpenSettings('jira')` call in HomeView assumes the SetupView handles `openSection === 'jira'` to auto-expand the JIRA ConnectionCard. Currently the SetupView `openSection` logic only handles `'token'`, `'repos'`, `'autofix'`, and `'theme'`. If you want the "Change" link on the JIRA project row in HomeView to open Settings with JIRA expanded, you'll need to add handling for `openSection === 'jira'` in SetupView's initialization useEffect.

- The SearchableSelect dropdown uses `position: absolute` with `z-index: 100`. If it appears inside a container with `overflow: hidden`, the dropdown could get clipped. The current usages all appear inside containers that use `overflow: visible` when expanded, so this should be fine.

- Keyboard navigation (arrow keys to move through options) is not implemented in SearchableSelect. Currently only Escape (close), Enter (select single match), and typing to filter are supported. This could be a future enhancement.

## Unified Form Redesign (2026-04-08)

- **Success screen with both platforms**: When both GitHub and JIRA are submitted, the success screen currently shows only one "View" link (preferring GitHub). Should we show two separate links when both succeed?

- **Partial failure UX**: If one platform succeeds and the other fails, we currently show the success screen (with the succeeded URL) and log a warning. Should we instead show an explicit partial-success state with a retry option for the failed platform?

- **Branch selector still uses native `<select>`**: The branch selector was not converted to `SearchableSelect` because branches are typically fewer and the skeleton loading overlay covers it. Should this also be converted for consistency?
