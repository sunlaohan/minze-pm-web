# AGENTS.md — minze-pm-web

孙铭泽（AI 产品经理）的个人作品集站点。纯静态站点，**无 npm 依赖**，构建与校验全部使用 Node.js 内置模块。要求 Node.js 20+。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 源码预览，默认端口 5317 |
| `npm run check` | 校验路由、页面结构、本地资源引用、JS 模块语法 |
| `npm test` | 校验原生导航行为与页面路由运行时（node --test） |
| `npm run build` | 构建页面与静态资源到 `dist/` |
| `npm run preview` | 预览 `dist/` 产物 |
| `npm run images` | 用 `assets-source/` 重新处理图片（需要 python3） |

验证状态（2026-11-30）：`check` 通过（19 路由、260 资源、9345 处引用），`test` 通过（22 项）。

## 目录结构

- `src/pages`：页面源码，共 19 条路由；路由清单以 `reference-manifest.json` 为准
- `src/partials`：页面共用片段；`src/styles`：样式；`src/scripts`：页面交互
- `assets-source/`：原始素材；`public/`：随站点发布的静态资源
- `dist/`：构建产物，不手动修改
- `scripts/`：构建、校验、测试脚本（`*.test.mjs` 为测试）
- `reference-manifest.json`：页面路由与引用清单；`image-manifest.json`：图片派生记录

## 约定

- 新增或删除页面时同步更新 `reference-manifest.json`、导航和 `check` 覆盖范围，否则校验会失败。
- 文案中英双语，默认中文，语言偏好存 `localStorage`；首页姓名与职位标题保留英文。
- 图片先放入 `assets-source/`，用 `npm run images` 处理再由构建引用，不直接手改 `public/` 产物。
- 完成任何改动前至少执行 `npm run check && npm test`；涉及产物时再跑 `npm run build`。
- 未获明确授权不部署到 Netlify 或任何线上环境，以本地 `dev`/`preview` 验证为准。
- 工作区可能有未提交改动，不要回滚或覆盖他人修改。
