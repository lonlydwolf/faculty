# Skill catalog

[marketplace.json](marketplace.json) registers the Faculty skills in this repository for the skills CLI. The CLI reads this file and uses the plugin entry's `name` (`faculty`) to group the skill selector under "Faculty".

## Maintain the catalog

1. Keep the maintained skills under `skills/faculty/`, with a `SKILL.md` in each role directory.
2. Keep `source` set to `./skills/faculty`, and list each role under `skills` using paths relative to `source` starting with `./`.
3. Keep the Faculty overview in [skills/faculty/README.md](../skills/faculty/README.md). Never add `skills/faculty/SKILL.md`: a parent skill hides the nested roles during discovery.
4. Run `npm run check` to verify that every listed path resolves and every skill directory under `skills/faculty/` is registered.

For example, `./teacher` resolves to `skills/faculty/teacher`. The `category` and `tags` fields describe the collection, and `name` supplies the installer group label.

See the installer's [manifest discovery](https://github.com/vercel-labs/skills#plugin-manifest-discovery) and [grouping implementation](https://github.com/vercel-labs/skills/blob/main/src/plugin-manifest.ts), or [Faculty maintenance](../skills/faculty/docs/MAINTENANCE.md) for changes to the skill instructions themselves.
