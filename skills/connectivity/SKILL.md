---
name: connectivity
description: Run the custom `/connectivity` OpenClaw plugin command to check domain/URL connectivity and return a txt attachment. Use when the user asks to run connectivity tests, check reachability/success rate for domains or URLs, compare direct/backup lines, or provides `/connectivity` parameters like 并发/阈值/重试 with optional multi-line targets. Not for generic web browsing or uptime research.
---

# Connectivity

Use this skill when the user wants to run the already-deployed VPS plugin command `/connectivity`.

## What this command does

The plugin is already deployed on the VPS and wired into OpenClaw.

It supports:
- `/connectivity`
- natural-language parameter parsing for `并发` / `阈值` / `重试`
- optional multi-line domain/URL input pasted directly in the Telegram message
- fallback to server default `url.txt` when no inline targets are provided
- calling the deployed script `url_connectivity_from_txt.js`
- returning a **txt attachment** as the result
- task locking to avoid concurrent conflicts

## Core rule

When the user provides a `/connectivity ...` command block, treat it as a request to execute the deployed plugin workflow — **not** as a request to merely reformat the text.

For cron or scheduled local runs, prefer trusted local script files over inline multi-step shell commands so execution is not blocked by `exec` preflight.

## Response behavior

- If the user is clearly giving a `/connectivity` command and target lines, help them produce the exact command block cleanly.
- Do **not** claim that hand-formatted text is an actual test result.
- Distinguish clearly between:
  - **input command**
  - **expected plugin output**
  - **actual measured result**

## Standard command patterns

### 1. Default server list

```text
/connectivity
```

### 2. With parsed parameters

```text
/connectivity 并发5 阈值85 重试2
```

### 3. With parameters and inline targets

```text
/connectivity 并发5 阈值85 重试2
007吃瓜直连1 *.qrciundy.com
007吃瓜备用 https://cg007.net
```

## Input interpretation

When the user sends lines after the command:
- first line = command and parameters
- remaining lines = connectivity targets
- each target line may contain:
  - display name + domain
  - display name + URL

## Output expectations

Successful execution should return a **txt attachment**.
That attachment is the actual test result.

Do not confuse these two:
- a cleaned command block
- a real measured report from the plugin

## When the user asks "返回产出给我"

If they are asking for the command block to send, return a clean command block.
If they ask whether something is the actual test result, explain whether it is:
- just formatted input
- or actual plugin output

## If the user asks to package/improve this capability

Read `references/packaging-notes.md`.

## Example clean command block

See `examples/connectivity-command.txt`.
