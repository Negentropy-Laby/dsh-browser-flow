# Browser Flow 流程标准

新通用任务采用 ARTEX 的探索方式：**目标 → 已有事实 → 探索方向 → 单方向执行 → 事实回写 → 重新规划 → 逐项目标证明**。同一 Agent 分阶段承担 Planner 与 Worker，现有七工具和 `/api` 通道承载全部操作。

## 开始任务

启用插件后，后台运行时即可发现本会话的页面。需要登录时由用户登录。在尚无任务的会话中，用户在聊天里说明目标，Agent 可先用 `browser_tabs` 查看候选页，再用 `browser_task_propose` 提议目标、完成条件、文本约束和可选的精确源站。

用户在任务卡审阅这四项内容，有改动时先保存，再对新版本点击 **确认并开始**。Host 保存已确认的规格，并通知原会话的 Agent。Agent 先读 `browser_observe(view:"task")`，需要完整指引时用 `ref:"exploration:guide"` 续读。每条完成条件成为必须证明的目标，文本约束供 Agent 执行时遵循。拆解任务时保留用户的目标、条件和显式范围。

确认响应丢失时，点击 **核对创建结果**。若任务已创建但通知结果未知，先在原会话核对 Agent 是否已继续，再决定是否手动续跑。

用户也可以在面板手动创建任务、选择本地定义和工作流，或打开本会话已有任务。手工创建表单提供目标和范围输入，提案卡另有完成条件与文本约束输入框。

页面读取或 `browser_find` 自动绑定本 Session 的当前页面或唯一候选。多个候选时先读 `browser_tabs`，再用 `browser_observe(view:"page",pageId:<返回的 ID>)` 选择目标；这是目标寻址，不是用户批准。通用任务未指定源站时可使用本 Session 的 HTTP(S) 页面，指定范围及受信任定义的限制继续生效。

Planner 通过任务 query 读取 `graph_overview`、`list_goals`、`list_facts`、`list_assets`、`asset_neighbors`、`node_detail`。任务查询不授予页面控制；资源与探索节点使用不同引用。列表用返回的 `next_before` 和 `projectionId` 继续读取；任务变化后从头读取。

## 探索与执行

所有语义写入使用 `browser_act(action:"explore", explore:{op,...}, requestId, expectedVersion)`。版本取最新工具返回的 `contextVersion`。相同 ID 仅能重试同一个语义请求；页面操作不重放。

1. `add_intent` 用 summary 描述探索方向。第 3 代任务的每条方向都要传入由 list_goals 返回的 goal_ids，还可以传已有 fact 的 parent_ids、资源 asset_ids；无父事实时挂到起点事实。每批最多四条，priority 为 0–10，默认 5，数值越高越先处理。
2. `claim_intent` 领取一条方向，进入 Worker 阶段。方向可以包含多次观察和操作；一次点击是 attempt，不是探索方向。
3. 按实时观察使用 `browser_find/act/wait`。文档或引用变化后重新读取；歧义不能以取第一项消除。区域及表格观察只说明当前 DOM，不能证明业务全集完整。
4. `record_fact` 回写综合结论，区分 observed/inferred，包含否定结果。资产、页面快照与结论分别记录；新线索交给下一轮 Planner。
5. `finish_intent` 结束方向后重新规划。done 只表示该方向结束；没有待办方向不等于目标完成。

字段映射、菜单、步骤、网站成功含义和新方法均由 Agent 从观察得出，作为有来源的本地事实保存。产品不内置网站业务步骤，不执行 Agent 提供的脚本或流程。

## 文件与目标证明

用户通过面板选择、准备并确认具体文件，准备时自动绑定目标页面。新通用任务不填写站点业务身份或固定行范围。`browser_tabs` 返回文件能力和快照引用；`browser_observe(view:"file", ref:<asset>)` 读取中性的工作表/行/单元格，或支持的 JSON/文本。公式不计算，宏和外部链接不执行。`set_file` 仅向当前绑定、可见的文件输入框交付确认的原件快照一次。

Agent 通过 `check_evidence` 提供有界、绑定原始快照的结构化断言，并将检查引用附到 observed fact；Planner 用 `prove_goal(goal_id,evidence_id,reason)` 逐项目标提交业务判断。Host 复核原件、引用和断言，不能独立理解所有网站的业务含义。上传、保存和点击回执均不自动证明最终业务结果。

所有必需目标及条件获证、原件可复验且没有待结算操作、未知写入或人工作业时，Host 记录 completed 并撤销控制和未用文件能力。结论标明 Agent 判断与 Host 证据复核。没有绕过证明直接结束成功的工具。

已有 `coverage` 仍统计可信验证器通过的验收条件；自由文本不会因 Agent 判断而变成代码通过。`assetCoverage` 仅统计当前 run 已知页面/文件资源被事实锚定的情况，不表示全站功能已发现或业务成功。

## 失败与恢复

登录、文件选择等实际缺失条件使用 `await_user`；用户提供新输入后在面板恢复。新的 `page_authorization` 等待被拒绝；旧日志保留可读，恢复时核验当前自动绑定。恢复本身不证明成功。未知写入结果阻断后续写入，跨重启、修订和新 run 保留；只允许安全读取、断开及交接。

`browser_release` 断开当前页面绑定，轮询不会恢复它；后续显式页面读取可重新绑定。面板“停止任务”先阻止本地派发再请求 Host 取消任务；停用插件停止整个后台运行时。关闭面板不会停止执行。导航、重连或 Agent 替换后重新读取即可恢复，不要求重新授权，旧命令和引用仍然失效。

每次显式证据读取重新检查原件。完成后的原件缺失或篡改会显示为不可复核；历史完成记录保留，不自动重新执行业务。面板轮询只显示最后检查的事实，不建立新证明。

## 兼容与交付

旧定义任务保持“固定说明 + 模型逐步编排 + 代码校验”及其既有停止边界，不自动改为新模式。新任务不按域名切回旧适配器。具体站点知识、原件、配置、日志与验收回执均在忽略目录保留；公开交付仅包含通用能力、必要运行产物、说明和合成测试。

技术验收、真实模型自主探索、正常 Desktop Session 接线和真实业务验收分别记录并绑定同一候选。P2/P3 展示、跨任务共享及辅助工具不阻塞本轮 P0/P1 能力。

### Original request and reviewed versions

The Host links a proposal to the single owner message recorded in the same Harness turn as the tool call. The link contains the Session, message, RPC and journal sequence identifiers. Ambiguous messages, synthetic follow-ups and hosts without the event reader leave the source empty. The task overview exposes `requestHistoryRef`. Read that reference through `browser_observe(view="task", ref="request:history")` to inspect the original proposal and saved edits through confirmation. The task retains the reviewed specifications after a Host restart.

### Task guidance

Model tool successes expose `value.nextAction`. Task-related tool failures carry `nextAction` alongside the error. Panel polling uses the same actions. An unbound Session returns `propose_task`, a pending card `await_review`, and an uncertain creation `check_creation`. An active task starts at `read_task`, then returns `continue_task` after the Agent reads its overview. A human dependency returns `wait_user`. Manual or uncertain notification returns `continue_session` or `check_session` until that read. Terminal history returns `new_session`. A storage or unknown-write block returns `blocked` with its reason.

### Direct read of the current document

With one ordinary page in the Session, the standalone owner instruction “核对当前页面” (also “请核对当前页面”, “check the current page” or “inspect the current page”) can start a read-only exploration in the current turn. The Host uses the original message, pins the current guest, connection, document and origin, and records the same text as the completion condition. The Agent reads the task and gathers evidence. This path has no confirmation callback or continuation notification. Page writes, file grants and task revisions are refused, including after restart. Navigation or reconnection requires a new task to inspect the changed document. Other instructions, multiple candidates, missing message identity or extra proposed requirements follow the editable review flow.
