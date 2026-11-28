# Seedark PlayMind SDK

**0.1.0-preview.1 实验性源码预览版。** [English](README.md)

SDK 将结构化玩法定义连接到规则执行器、UI 与可选的本地模型接口。当前不包含独立训练的 PlayMind 权重、影视素材或托管账号服务。

## 当前状态

本预览版按 [Seedark PlayMind SDK 社区许可](LICENSE) 提供源码。package.json 保留 private 仅用于防止意外发布到 npm。请获取完整仓库或 GitHub Release 中的源码 ZIP。当前版本不发布到 npm。

最新源码尚未编译、测试或调用真实模型。旧候选包的两项玩法验证不能作为本版本通过证据。详见 PUBLIC_STATUS.json。

## 本次范围

- 玩法 JSON 协议、能力绑定、编译校验、规则/胜负与 UI 投影。
- 推箱子、熄灯、滑块与 Mine Signal 四类参考源码。滑块/扫雷便携 v2 内核不代表已与原生 App 一致。
- 顺序、叠层、嵌入、经济、角色、空间和元玩法七类 Mix 源码。角色由可信主机授权；空间为区域门控，不代表连续三维空间或联网多人。
- 可选 Canvas 触控与 JSON 客户端、明确启用的参考服务入口。
- 显式配置的本地 Ollama 适配器，不附带或自动启动模型。
- 原有 20 类/240 核心玩法目录与规划工具，不等于 240 个已可运行游戏。
- 实验性影视呈现协议与绑定接口，不附带视频渲染器或已经验证的空间标定。

## 安装与复现

需要 Node.js 22+ 与 npm。在源码目录执行：

```sh
npm ci
npm run build
npm test
npm run demo
```

以上是供使用者执行的复现步骤，本次没有执行，也不保证当前预览源码能够构建通过。包内不带旧 dist 构建产物。demo 为人工定义的推箱子/熄灯参考，不代表大模型生成。

构建后使用 dist/index.js；参考服务入口为 dist/library/local-reference-entry.js；浏览器入口为 dist/library/reference-canvas-entry.js，须交由浏览器打包工具处理 CommonJS 输出。源码目录内直接使用相对路径，不假定已经有公开 npm 包。

服务工厂只返回 handler/dispose，不自动启动监听。调用者须提供真实鉴权、资源准入、模型标识和角色/区域策略。API.md 与 FOUR_CORE_MIX.md 说明集成边界。

## 社区许可

许可允许依条款免费使用、修改、商用和再分发。使用主体过去连续 12 个月总营收严格超过 100 万美元时，须联系 Seedark 并善意进行商务洽谈；遵守联系和洽谈要求期间可继续使用，不设自动收费、分成或预定洽谈结果。具体通知期限、再分发、终止与其他条款以完整英文 LICENSE 为准。

保留营收限制时，本项目应称为源码开放/社区商业许可，不称为 Apache-2.0 或 OSI 标准开源。第三方组件沿用原许可。联系邮箱：hello@seedark.ai。
