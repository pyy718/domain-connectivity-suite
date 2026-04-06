---
name: daily-connectivity-workflow
description: Run the standalone daily domain-connectivity workflow for the local/VPS tool without changing the older connectivity skill. Use when the user asks to 开跑, 检测一下日常任务, 跑域名检测, run scheduled connectivity checks, or execute the url_connectivity_from_txt.js workflow against a url.txt file. This skill is for the workflow layer: read the current url.txt first, run with default concurrency 3 and threshold 85 unless the user overrides them, automatically retest any 0% target once, and report final low-rate items plus the full original result text and txt attachment.
---

# Daily Connectivity Workflow

Run this as a separate workflow skill. Do not modify or replace the older connectivity skill.

## Defaults

- Default runner: `/Users/a123/.openclaw/workspace/scripts/run_domain_connectivity_with_retest.sh`
- Default input: current `url.txt`
- Default concurrency: `3`
- Default threshold: `85`
- Retest rule: if any item is `0%`, retest that item once

## Workflow

1. Read the target `url.txt` first.
2. Trust the file's current contents, not prior chat memory.
3. Run the trusted local script file directly instead of composing an inline shell command.
4. If any result is `0%`, retest each `0%` item once as a single-target run.
5. Use the **final result** in the summary area:
   - non-zero items use the first run result
   - `0%` items use the retest result as the final value
6. Send all of the following together:
   - brief summary
   - low-than-threshold items, based on final results
   - full original result text
   - txt result attachment

## Output rules

- Always attach the generated txt file.
- Always include the full original result text in the message body.
- The low-rate summary must use final values after retest.
- If a target was `0%` initially and recovered on retest, do not keep it in the low-rate list unless the retest result is still below threshold.
- When a retest happened, state it briefly in summary form: `初测 0%，复测 88%，最终按 88%`.

## Behavior rules

- Keep replies short and execution-first.
- Do not assume target count; read the file first.
- Do not silently switch to another file.
- Do not change old skills or old plugin behavior.
- For scheduled runs, do not inline complex shell glue in `exec`.
- Prefer direct execution of `/Users/a123/.openclaw/workspace/scripts/run_domain_connectivity_with_retest.sh`.

## References

- Read `references/message-template.md` when formatting the final outbound message.
- Read `references/ops-notes.md` when setting up scheduled runs or checking edge cases.
