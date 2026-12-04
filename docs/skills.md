# Developer skills

Three complete skills are saved in `.agents/skills/` and available to project-aware agents on the next turn:

| Skill          | Source             | Local usage                                                     |
| -------------- | ------------------ | --------------------------------------------------------------- |
| polish-ui-copy | ilemon18/tide      | Copy necessity check; paths/catalog guidance adapted to TuckBar |
| impeccable     | pbakaus/impeccable | Official design/audit/polish playbooks and launcher             |
| skillshare     | runkids/skillshare | Project/global skill synchronization reference                  |

Upstream source/version records are in `.agents/skills/SOURCES.json`; each skill retains its license.
`pnpm skills:check` verifies local completeness. Developer skills/CLI caches are excluded from packaged
runtime assets. The Impeccable launcher may download its CLI into a developer cache on first invocation;
that does not become an application service or dependency.

For UI changes: read PRODUCT.md/DESIGN.md, apply polish-ui-copy, use Impeccable to inspect actual rendering,
then record findings and intentional exceptions in `docs/verification.md`. Do not install global hooks,
MCP connections, plugins or background services merely because a skill mentions them.

## Optional Skillshare integration

The full official Chinese reference is saved at `docs/vendor/skillshare/README-zh-CN.md`. Install the CLI
using that project's official instructions if desired; it is not installed as an TuckBar runtime dependency.
Project-only setup, following the downloaded v0.33.0 guide:

```sh
skillshare init -p --targets "claude,codex"
skillshare install pbakaus/impeccable -p --all
skillshare sync -p --dry-run
skillshare sync -p
```

Review the preview and preserve local adapted skills. Never use `--force` to overwrite them without review.
The optional sample [skillshare.config.example.yaml](skillshare.config.example.yaml) uses copy mode for
portable Windows checkouts; it is an example, not an automatically active global configuration.
