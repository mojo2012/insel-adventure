# Notes for Claude sessions

- Keep the title of the conversation in step with the work: whenever the topic
  changes, rename the session to a short title that says what is being done now
  (in the cloud: `get_session` for the id, then `set_session_title`).
- Keep to the three principles in `README.md` (Architecture): everything localized,
  everything visible as a `.glb` file that Blender can edit, engine and content apart so that
  the game stays easy to mod, also by hand. New objects start as model files, new
  numbers and lists as data tables in `assets/js/data/`. A thing in the world is a class in
  `assets/js/entities/` (`Entity` with a list of `Ability`, see `assets/js/entity.js`; pieces of a base in
  `assets/js/pieces/`, see `piece.js`; tools in `assets/js/tools/`, see `tool.js`;
  items and recipes in `assets/js/items/`, see `item.js`; animals in `assets/js/animals/`,
  see `animal.js`; places in `assets/js/sites/`, see `site.js`; what moves there in `assets/js/fixtures/`, see `fixture.js`; tasks, milestones and the aim of the game in `assets/js/goals/`, see `goal.js`; what grows and lies there in `assets/js/wilds/`, see `wild.js`); no other file asks for its name, but for what it can do.
- No bare numbers in formulas: rules and amounts are entries in `assets/js/data/` (or in the class of the
  thing they belong to), the rest gets a named constant. `npx -p eslint@9.39.5 node tools/numbers.js` counts them,
  no file may get more; run it with `--save` when there are fewer.
- Everything the player reads goes into both `assets/js/lang/de.js` and `en.js`,
  as whole sentences with placeholders (`phrase("section.key", { name })`).
  Never glue sentences together from pieces in the code. News entries in
  `assets/js/data/news.js` need their English text under `en`.
- The code is plain JavaScript without a build, but it is type-checked
  strictly (`npx -p typescript@6.0.3 tsc -p .`, the same with `-p tests`, and
  `npx -p typescript@6.0.3 node tools/types.js`) and has to stay without errors. Parameters
  of new functions get a type, new files have none missing (see README). Where the
  check cannot guess a type, say it in a comment: `/** @type {any} */`, better the real one.
