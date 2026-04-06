域名连通检测工具（mac 版）

这是在原 Windows 主脚本基础上做的 mac 适配版。

保留逻辑
- 批量读取 url.txt
- 每行提取第一个域名或 URL
- 调用 itdog 的 HTTP 检测
- 只勾选 1 / 2 / 3 线路，也就是大陆三网节点
- 连通率算法保持原版：
  连通率 = 100 - itdog 页面显示的“访问失败”数量
- 将每行里的 连通率XX% 原地更新
- 低于阈值的条目会在结果文件底部再汇总一次

mac 改动
- 不再依赖 Windows 便携 runtime
- 改为使用本机 Chrome + playwright-core
- 自动处理 itdog 的“进入网站”验证页
- 默认输入输出改为当前项目目录

运行方式
1. 编辑 url.txt
2. 双击 运行_域名连通检测.command

输出
- output/域名连通MMDDHHmm.txt
