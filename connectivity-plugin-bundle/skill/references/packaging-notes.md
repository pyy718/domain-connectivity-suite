# Connectivity packaging notes

This capability is implemented as an OpenClaw plugin deployed on the VPS, not as a standalone generic skill executor.

## Deployed pieces

- Plugin entry: `index.ts`
- Plugin manifest: `openclaw.plugin.json`
- Worker script: `url_connectivity_from_txt.js`

## Important agent assumptions

1. `/connectivity` is a live command path on the VPS.
2. The result artifact is a **txt attachment**.
3. Inline multi-line targets override server default `url.txt`.
4. The plugin already includes a task lock.
5. `并发` / `阈值` / `重试` are natural-language parameters supported by the plugin.

## Packaging goal for the skill

The skill exists to teach the agent how to correctly interpret and assist with the plugin:
- avoid treating command text as measured output
- help users construct valid command blocks
- explain expected output format
- keep terminology consistent
