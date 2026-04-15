# Questions

Questions collected during the current build. Review tomorrow and clear when resolved.

---

## Jira comment mode (2026-04-15)

- **Attachments required?** Currently comment submit is enabled when either comment text OR an attachment is present. Should comment-only (no screenshot/video) be allowed, or should we force at least one attachment (since the whole point of this tool is visual feedback)?
- **Include environment in comment?** We hide the Environment section by default in comment mode. Should we offer an opt-in toggle ("Include environment details") in case someone wants to attach browser/device info to a comment?
- **Mention scope** — currently `/rest/api/3/user/assignable/search?project=KEY` (only project-assignable users). Jira also has `/rest/api/3/user/search?query=` for all users. Broader scope needed?
- **Pasted issue key validation** — if user pastes `PROJ-123` that doesn't belong to the selected project, we block submit. Alternatively we could auto-switch the project. OK as is?
- **Post-success behavior** — after comment success we link to `.../browse/KEY?focusedCommentId=…`. Should the form clear like create mode, or stay on the same ticket for follow-up comments?
