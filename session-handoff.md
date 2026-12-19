# 会话交接

## 当前目标 / Current Objective

2026-12-20 已为当前 TauriTavern 开启《星陨之后》后台监听，首次同步版本为 2550bb42。

2026-12-20 移除聚落固定居民名单及相关姓名，保留临时居民提示、自定义人物和原有存档结构。已重新打包。

## 涉及文件 / Files

本轮原位更新客户端本地同步扩展、角色卡和绑定世界书，保留历史备份。仓库仅追加进度、决策、任务和交接记录。

删除聚落居民.yaml，更新世界书索引、开局与失散、沈曼青爱意、好感总控、叶甜和沈清溪支线、世界动态资料、开局表单及兼容版。同步更新 PROGRESS.md、DECISIONS.md、feature_list.json 和本交接。

## 阻塞 / Blockers

实时同步已核对客户端文件，未执行玩家交互验收。

本地检查、整卡对比和开局浏览器回归通过。真实宿主未指定专用资料，CARD-REMOVE-RESIDENTS 保持 awaiting_manual。

## 下次会话 / Next Session

先核对导出目录的 tauritavern-watch.pid 和日志，避免重复启动。若进程已停止，按卡片 README 恢复监听。

按 PROGRESS.md 中的 PNG 哈希，在指定的 TauriTavern 专用资料核对世界书、甲乙示例及自填同行者关系的保存和重开。未操作玩家档。
