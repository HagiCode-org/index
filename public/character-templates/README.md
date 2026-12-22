# Character Templates

This catalog publishes stable character-template JSON for one-click Hero draft initialization.

- Manifest: `/character-templates/index.json`
- Detail: `/character-templates/templates/{id}.json`
- API proxy: `/api/character-templates/index.json` and `/api/character-templates/templates/{id}.json`
- Template modes: `curated` and `universal` both apply SOUL only; the mode is published as metadata and `universal` is also tagged in the manifest.
- Apply semantics: follow each payload's `applyScope`; only the listed Hero fields are updated, and other Hero fields stay editable.
- Entry model: the Hero SOUL section converges on the shared `Select Character Template` action.

Each detail payload references ordered `soulTemplateIds[]` (personality SOUL first, language-style SOUL second) and `applyScope` is always `["soul"]`.
