# 项目进度

更新日期：2026-12-20

接续任务：无

## 当前状态 / Current State

人物相册新增“设为头像”，可将当前 GitHub 或本地照片保存为本机自选头像。删除原图或离线后仍可查看已保存头像。
完整检查及桌面/手机宽度浏览器回归通过，CARD-GITHUB-PORTRAITS 为 awaiting_manual。
标准开局保留既有计算进度，等待规则确认。搜刮继续等待真实宿主验收。

## 阻塞事项 / Blockers

图片功能尚未指定专用 TauriTavern 资料。标准开局待确认生效时机与自填人口规则。

## 验证证据 / Verification Evidence

- `pnpm.cmd check` 通过，480 项逻辑测试；人物图片及手机交互专项 23 项通过。
- 正式 PNG 的 phone、status、resource 浏览器回归通过，记录见 [图片验证](qa/星陨之后/GitHub人物图片.md)。
- 真实宿主 NOT_RUN。标准开局历史证据见[开局验证](qa/星陨之后/开局验证.md)。

## 下一步 / Next steps

1. 指定专用资料后验证 GitHub 图片、相册设为头像、离线重开及上传持久化，见图片验证文档。
2. 标准开局按用户后续确认接续，保留既有进度。
