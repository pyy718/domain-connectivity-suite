# Message template

Use this structure for outbound results:

1. Title line with current time and `域名联通率检测`
2. `本次按当前 url.txt 实际跑到 N 条`
3. `低于85%的：` (or user-specified threshold)
4. List final low-rate items only
5. If any `0%` was retested, add one line per item:
   - `xxx：初测 0%，复测 88%，最终按 88%`
6. `完整原文如下：`
7. Full original result text from the generated txt file
8. Attach the txt file

Notes:
- The low-rate list uses final values.
- The full original text can still show the initial 0%; if so, clarify that summary/final result uses retest.
- Keep the top summary concise.
