# Notes for Claude sessions

- Keep the title of the conversation in step with the work: whenever the topic
  changes, rename the session to a short title that says what is being done now
  (in the cloud: `get_session` for the id, then `set_session_title`).
- Everything the player reads goes into both `assets/js/lang/de.js` and `en.js`,
  as whole sentences with placeholders (`phrase("section.key", { name })`).
  Never glue sentences together from pieces in the code. News entries in
  `changelog.js` need their English text under `en`.
