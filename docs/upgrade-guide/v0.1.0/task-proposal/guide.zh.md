---
kind: upgrade-guide
description: "Browser Flow v5 增加 Agent 任务提案工具，并要求 Host 与 Client 配套重载。"
---
# Browser Flow v5 任务提案

## 变更

Browser Flow v5 新增 `browser_task_propose`。Agent 可提议目标、完成条件、文本约束和可选的精确源站。用户确认审阅过的任务卡后，Host 创建任务并通知原会话的 Agent。每个会话最多绑定一个任务。

## 迁移

1. 使用同一安装包配套重载 Host 和 Client，并完全重启 Desktop。确认面板显示协议 v5，工具列表包含 `browser_task_propose`。
2. 在尚无任务的会话中，在聊天里说明目标。如果任务涉及当前页面，Agent 可以先用 `browser_tabs` 查看本会话候选页的 ID、标题和脱敏地址。
3. 审阅任务卡。每条完成条件都会成为必须证明的目标，文本约束供 Agent 执行时遵循。源站留空表示允许本会话的 HTTP(S) 页面，填写精确源站可缩小范围。如需修改，点击 **保存修改** 并审阅新版本。
4. 点击 **确认并开始**。Host 根据这个版本创建任务。Agent 首先读取 `browser_observe(view:"task")`，随后继续执行。首次明确读取页面时自动绑定目标；若有多个候选页，Agent 可以使用 `browser_tabs` 返回的 `pageId` 选择。

## 恢复

确认响应丢失时，点击 **核对创建结果**。若已创建，面板打开已有任务。若创建尚未开始且提案仍待确认，重新审阅换发的任务卡后即可确认。

若任务已创建但通知结果未知，先回原会话核对 Agent 是否已经继续，再决定是否请它继续执行。若面板提示需要手动继续，返回该会话操作。

待确认提案默认 10 分钟后过期，Host 重载会清除待确认提案。`taskProposalTtlMs` 默认 600000，范围 10000–3600000。`taskProposalLimit` 默认 128，范围 1–512。既有任务、日志和文件授权无需迁移。
