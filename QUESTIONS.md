# Questions

Questions collected during JIRA integration build. Will review together when done.

---

## SearchableSelect & JIRA UI updates

- The `onOpenSettings('jira')` call in HomeView assumes the SetupView handles `openSection === 'jira'` to auto-expand the JIRA ConnectionCard. Currently the SetupView `openSection` logic only handles `'token'`, `'repos'`, `'autofix'`, and `'theme'`. If you want the "Change" link on the JIRA project row in HomeView to open Settings with JIRA expanded, you'll need to add handling for `openSection === 'jira'` in SetupView's initialization useEffect.

- The SearchableSelect dropdown uses `position: absolute` with `z-index: 100`. If it appears inside a container with `overflow: hidden`, the dropdown could get clipped. The current usages all appear inside containers that use `overflow: visible` when expanded, so this should be fine.

- Keyboard navigation (arrow keys to move through options) is not implemented in SearchableSelect. Currently only Escape (close), Enter (select single match), and typing to filter are supported. This could be a future enhancement.
