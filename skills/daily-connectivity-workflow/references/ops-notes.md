# Ops notes

## Runner

Primary runner path used in this workflow:

`/Users/a123/Downloads/域名连通检测工具_便携版/域名连通检测工具/url_connectivity_from_txt.js`

## Input file

Default input file:

`/Users/a123/Downloads/域名连通检测工具_便携版/域名连通检测工具/url.txt`

Always read the file first and confirm the actual current target count.

## Recommended command

```bash
node '/Users/a123/Downloads/域名连通检测工具_便携版/域名连通检测工具/url_connectivity_from_txt.js' \
  '/Users/a123/Downloads/域名连通检测工具_便携版/域名连通检测工具/url.txt' \
  '/Users/a123/Downloads/域名连通检测工具_便携版/域名连通检测工具/output' \
  --concurrency 3 --threshold 85 --no-tg
```

## Retest rule for 0%

For each `0%` target:
1. Create a one-line temporary txt
2. Re-run the same script for that single target
3. Use the retest value as the final summary value

## Scheduling

Current schedule expectation:
- 10:00
- 14:00
- 20:00
- timezone: `Asia/Shanghai`

Keep this workflow separate from older connectivity/plugin flows.
