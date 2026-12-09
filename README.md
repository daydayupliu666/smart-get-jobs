<!-- Smart Get Jobs (一键投递) Project README -->
<h1 align="center">⚡ Smart Get Jobs【一键投递】</h1>

<p align="center">
  <strong>多方向 PDF 智能简历路由 · 先判后聊高转化开场白 · 四平台多城均衡轮转 · 曜石黑 3D 控制台</strong>
</p>

<div align="center">

[![JDK](https://img.shields.io/badge/JDK-21-FF8C00?style=flat-square)](https://adoptium.net/temurin/releases/?version=21)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.5-6DB33F?style=flat-square)](https://spring.io/projects/spring-boot)
[![Patchright](https://img.shields.io/badge/Patchright-1.62-E2574C?style=flat-square)](https://github.com/Kaliiiiiiiiii-Vinyzu/patchright)
[![SQLite](https://img.shields.io/badge/SQLite-3-4FC3F7?style=flat-square)](https://www.sqlite.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-1E88E5?style=flat-square)](https://react.dev/)

</div>

<p align="center">
  <img src="doc/imgs/dashboard-hero.png" alt="一键投递 3D 曜石黑控制台首页" width="92%" />
</p>

---

## 🎯 项目定位与核心区别

本项目基于开源项目 [`loks666/get_jobs`](https://github.com/loks666/get_jobs) 进行深度架构重构与智能化升级，定位为**面向多技术方向求职者（如 AI 应用 / Python 后端 / AI Agent / 计算机视觉）的本地全链路智能投递工作站**，重点解决了传统脚本“盲投发错简历、答非所问、只投第一个城市、非研发擦边岗混入”等核心痛点：

| 核心维度 | 传统自动化工具 | ⚡ Smart Get Jobs（本项目） |
| --- | --- | --- |
| **简历管理与投递** | 仅支持单张固定图片简历 | **多方向 PDF 简历库**：上传多份 PDF 自动提取全文 + 180 DPI 纵向拼接高清长图，按每条岗位 JD 动态选出最契合的一份发出 |
| **AI 决策与话术** | 简单拼接固定模板，易出现幻觉、套话或硬凑迁移 | **单次结构化 AI 路由引擎**：前置标题硬门禁 + 0~100 量化打分（可调阈值）+ 严格只引用选中简历真实项目 + 5 种切入角度防重复轮换 + HR/技术负责人分众话术 |
| **BOSS 投递时序** | 先点「立即沟通」再问 AI，常导致话术滞后、答非所问，或拦截前已触发对方自动回复 | **先判后聊重构**：在点击「立即沟通」**之前**完成 AI 资格审查与开场白生成，不匹配直接跳过不打扰对方；图片简历确认 `送达/已读` 或远端 URL 后再关页 |
| **多城市投递调度** | 按城市顺序拉满 300 岗，第 1 个城市直接吃光每日额度 | **多城均衡轮转（Round-Robin）**：外层关键词 × 内层城市切片配额调度，确保所有意向城市均衡获得投递机会 |
| **四平台能力对齐** | 仅 BOSS 支持较多功能，猎聘/51job/智联简陋 | **全四平台能力打通**：BOSS / 猎聘 / 前程无忧 / 智联招聘全部支持多城轮转、共享全局黑名单、AI 打分拦截与企业微信实时播报 |
| **前端控制台体验** | 传统浅色表单页 | **曜石黑 3D 交互控制台**：Next.js 16 + Three.js 实时 3D 曜石魔方、AI 路由试跑沙盒、SSE 实时执行流、暗黑高对比度投递分析表 |

---

## 🧠 核心智能路由与防错架构

```mermaid
flowchart LR
    A["多方向 PDF 简历库<br/>(PDFBox 提取全文 + 180 DPI 拼接长图)"] --> D["AI 决策路由引擎<br/>(打分 + 选简历 + 写开场白)"]
    B["四平台多城轮转检索<br/>(BOSS / 猎聘 / 51job / 智联)"] --> C{"前置双层过滤<br/>全局黑名单 + 非研发硬门禁"}
    C -- 命中雷区 --> X["直接跳过 (0 Token)"]
    C -- 放行 --> D
    D -- "低于阈值 / 届别冲突 / 强行迁移" --> Y["未点立即沟通 · 直接拦截记入分析表"]
    D -- "≥ 阈值放行" --> Z["秒发定制开场白 + 发送对应方向长图简历<br/>(确认送达后关页 · 同步推送企业微信)"]
```

1. **多方向 PDF 简历资产库（`ResumeProfileService`）**：支持同时维护多个求职方向的 PDF/图片简历，PDF 上传后由 Apache PDFBox 自动提取完整正文供模型做精准检索与事实约束，并自动拼接为高清晰度单张长图以适配 BOSS 聊天框发送。
2. **三层漏斗 + 防幻觉护栏（`AiService`）**：
   - **第一层**：共享全局黑名单（公司 / 招聘者 / 岗位关键词）跨四平台生效；
   - **第二层**：0 Token 确定性标题硬门禁，直接拦截与工程研发无关的擦边岗（如数据标注、训练师、人工评测、讲师、项目管理、纯外呼销售等）；
   - **第三层**：大模型一票否决红线（禁止强行“暂无XX经历但可迁移”、校验在读/毕业证冲突、严格锁定选中简历全文为唯一事实源），并内置全角标点修复与防 JSON 泄露护栏。
3. **企业微信实时战报（`Bot`）**：任务启停、每条成功投递命中的方向/分数/简历名称/开场白摘要、异常告警及完成汇总均通过 Markdown 卡片实时推送到企业微信群。

---

## 📸 全新控制台实拍界面

### 1. 曜石黑 3D 指挥台首页
<img src="doc/imgs/dashboard-hero.png" alt="曜石黑 3D 指挥台首页" width="90%" />

### 2. 多简历智能路由试跑沙盒（实测评分 + 选简历 + 定制开场白）
<img src="doc/imgs/ai-route-sandbox.png" alt="多简历智能路由试跑沙盒" width="90%" />

### 3. BOSS 直聘多城轮转 & AI 过滤配置
<img src="doc/imgs/boss-config.png" alt="BOSS 直聘控制台" width="90%" />

### 4. 投递分析看板 & 暗黑高对比度岗位表（含 AI 匹配路由列）
<p>
  <img src="doc/imgs/boss-analytics-kpi.png" alt="投递分析 KPI 看板与分布图" width="49%" />
  <img src="doc/imgs/boss-analytics-table.png" alt="暗黑高对比度岗位表与 AI 匹配路由列" width="49%" />
</p>

### 5. 猎聘 / 前程无忧 / 智联招聘多城轮转与 AI 拦截对齐
<img src="doc/imgs/liepin-config.png" alt="猎聘多城与 AI 智能拦截配置" width="90%" />

---

## 🚀 快速启动指南

### 环境依赖
- **JDK 21**
- **Node.js 20+** 与 **pnpm**（仅首次构建前端静态资源时需要）
- **Chrome 浏览器**（本地已安装即可，后端通过 Patchright 接管持久化登录态）

### 1. 克隆项目
```bash
git clone https://github.com/daydayupliu666/smart-get-jobs.git
cd smart-get-jobs
```

### 2. 一键构建并启动（Windows PowerShell）
首次运行或修改前端后，带 `-PrebuildFrontend` 启动，会自动完成 Next.js 静态打包与 Spring Boot 启动：
```powershell
powershell -ExecutionPolicy Bypass -File .\start-local.ps1 -PrebuildFrontend
```
后续日常启动可直接运行：
```powershell
powershell -ExecutionPolicy Bypass -File .\start-local.ps1
```

启动完成后访问控制台：
- **Web 控制台**：`http://localhost:6866`
- **后端 API 服务**：`http://localhost:9527`

### 3. 初始化个人配置（全部在 Web 界面完成）
1. 进入 **环境**（`/env-config`）：填入兼容 OpenAI 接口的 `BASE_URL`、`API_KEY`、`MODEL`（如 `deepseek` / `qwen` / `gpt` 等，支持 Chat Completions 与 Responses API），按需填写企业微信群机器人 `HOOK_URL` 并点击「测企业微信」验证；
2. 进入 **AI 大脑**（`/ai-config`）：上传你的各方向 **PDF 简历**并设置标签（推荐匹配阈值 `75` 分），在底部沙盒用真实 JD 试跑预览；
3. 进入对应平台页（**BOSS 直聘 / 猎聘 / 前程无忧 / 智联招聘**）：勾选多个目标城市与关键词，在自动拉起的 Chrome 窗口完成一次扫码登录（Cookie 自动持久化至本地 SQLite），即可开始智能投递。

---

## 🔒 隐私与开源声明

- 本仓库**不包含任何个人隐私、简历文件、登录 Cookie、API 密钥、Webhook 地址或本地数据库文件**（`db/`、`data/`、`browser-data/`、`cookies/`、`.env`、`*.pdf` 均已加入 `.gitignore`）。
- 本项目基于 [`loks666/get_jobs`](https://github.com/loks666/get_jobs) 开源代码重构与扩展，仅供个人学习、效率研究与求职辅助使用，请遵守各招聘平台服务条款，合理控制投递频率，**严禁任何商业倒卖或恶意高频滥用**。
