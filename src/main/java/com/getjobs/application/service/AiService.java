package com.getjobs.application.service;

import com.getjobs.application.entity.AiEntity;
import com.getjobs.application.entity.ResumeProfileEntity;
import com.getjobs.application.mapper.AiMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.json.JSONArray;
import org.json.JSONObject;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * AI 服务（Spring 管理）
 * 从数据库配置获取 BASE_URL、API_KEY、MODEL 并发起 AI 请求。
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class AiService {
    private final ConfigService configService;
    private final AiMapper aiMapper;
    private final ResumeProfileService resumeProfileService;
    private final DataSource dataSource;

    public static final int DEFAULT_MIN_MATCH_SCORE = 75;

    /**
     * 明显属于非代码研发/劳动密集型/教培管理类的岗位标题硬拦截词（前置 0 Token 精准拒投）
     */
    private static final List<String> HARD_REJECT_TITLE_KEYWORDS = List.of(
            "训练师", "数据标注", "提示词标注", "标注员", "标注专员", "标注质检",
            "gsb", "评测专员", "评测人员", "数据审核", "内容审核", "质量审核", "审核专员",
            "讲师", "助教", "老师", "教研", "课程顾问",
            "项目经理", "产品经理", "编导", "剪辑", "后期", "美工",
            "销售", "电销", "客服", "售前", "售后", "实施", "人事", "招聘专员"
    );

    private static final List<String> ADAPTIVE_ANGLES = List.of(
            "痛点直击：先精准回应 JD 里最核心的 1 个工程或业务难点，再亮出选中简历中同类型项目的架构解法与实测结果",
            "硬核实证：开篇简明点出与岗位最对口的核心方向，直接用选中简历里的真实项目细节与量化数据建立专业信任感",
            "技术栈深匹配：抓出 JD 中 2-3 个关键技术要求，结合选中简历中的真实落地场景说明自己不仅会用，而且跑通过完整闭环",
            "工程闭环视角：强调从需求拆解、核心实现、容错安全到评估测试/容器部署的端到端交付能力，展现靠谱的工程素养",
            "克制专业同行风：像认真研究过 JD 的候选人与团队同事平视沟通，信息高密度、措辞克制真诚，无简历复读感"
    );

    private final AtomicInteger angleCursor = new AtomicInteger(0);
    private final Deque<String> recentOpeningSnippets = new ArrayDeque<>();

    @PostConstruct
    public void ensureAiSchema() {
        try (Connection conn = dataSource.getConnection(); Statement stmt = conn.createStatement()) {
            boolean hasCol = false;
            try (ResultSet rs = stmt.executeQuery("PRAGMA table_info('ai')")) {
                while (rs.next()) {
                    if ("min_match_score".equalsIgnoreCase(rs.getString("name"))) {
                        hasCol = true;
                        break;
                    }
                }
            }
            if (!hasCol) {
                stmt.execute("ALTER TABLE ai ADD COLUMN min_match_score INTEGER DEFAULT " + DEFAULT_MIN_MATCH_SCORE);
                log.info("ai 表自动补齐 min_match_score 字段（默认 {} 分）", DEFAULT_MIN_MATCH_SCORE);
            }
        } catch (Exception e) {
            log.warn("检查 ai 表 min_match_score 字段跳过: {}", e.getMessage());
        }
    }

    /**
     * 结构化智能路由与开场白决策结果
     */
    public record SmartDeliveryDecision(
            boolean shouldDeliver,
            int score,
            int threshold,
            Long resumeId,
            String resumeName,
            String matchedDirection,
            String angle,
            String reason,
            String greeting
    ) {}

    public int getMinMatchScore() {
        AiEntity cfg = getAiConfig();
        if (cfg == null || cfg.getMinMatchScore() == null) return DEFAULT_MIN_MATCH_SCORE;
        return Math.max(0, Math.min(100, cfg.getMinMatchScore()));
    }

    @Transactional
    public int saveMinMatchScore(int score) {
        int clamped = Math.max(0, Math.min(100, score));
        AiEntity cfg = getAiConfig();
        cfg.setMinMatchScore(clamped);
        cfg.setUpdatedAt(LocalDateTime.now());
        aiMapper.updateById(cfg);
        return clamped;
    }

    /**
     * 单次结构化 AI 决策路由引擎：
     * 结合多份简历（PDF/图片）与岗位 JD，一次调用完成：
     * 1) 相关性打分与阈值拦截
     * 2) 自动择优路由最契合的简历 ID
     * 3) 按选中简历亮点 + 随机轮换切入角度 + 防重复句式生成真人感开场白
     */
    public SmartDeliveryDecision routeAndGenerateGreeting(
            String keyword,
            String jobName,
            String companyName,
            String jd,
            String fallbackSayHi,
            String forcedAngle,
            boolean recordOpening
    ) {
        return routeAndGenerateGreeting(keyword, jobName, companyName, jd, fallbackSayHi, forcedAngle, recordOpening, null);
    }

    /**
     * 单次结构化 AI 决策路由引擎（支持受众角色感知：HR vs 技术负责人）：
     * 结合多份简历（PDF/图片）与岗位 JD，一次调用完成：
     * 1) 相关性打分与阈值拦截
     * 2) 自动择优路由最契合的简历 ID
     * 3) 按选中简历真实项目与量化指标 + 受众视角 + 轮换切入角度 + 防重复句式生成高专业度开场白
     */
    public SmartDeliveryDecision routeAndGenerateGreeting(
            String keyword,
            String jobName,
            String companyName,
            String jd,
            String fallbackSayHi,
            String forcedAngle,
            boolean recordOpening,
            String hrPosition
    ) {
        AiEntity aiConfig = getAiConfig();
        int threshold = getMinMatchScore();
        List<ResumeProfileEntity> enabledResumes = resumeProfileService.listEnabled();
        ResumeProfileEntity defaultResume = resumeProfileService.getDefaultOrFirstEnabled().orElse(null);

        // 0. 确定性前置硬门禁：标题明确属于非代码研发/标注/训练师/讲师/项目经理等雷区岗时，直接 0 Token 拦截
        String hardRejectHit = matchHardRejectTitle(jobName);
        if (hardRejectHit != null) {
            return new SmartDeliveryDecision(
                    false, 20, threshold,
                    defaultResume != null ? defaultResume.getId() : null,
                    defaultResume != null ? defaultResume.getName() : "",
                    "非目标研发职能（命中硬拦截词：" + hardRejectHit + "）",
                    "前置拦截",
                    "岗位标题包含非目标研发职能关键词「" + hardRejectHit + "」，与四方向工程/算法研发目标不符，已前置拦截",
                    ""
            );
        }

        String preferredAngle = (forcedAngle != null && !forcedAngle.isBlank())
                ? forcedAngle.trim()
                : ADAPTIVE_ANGLES.get(Math.floorMod(angleCursor.getAndIncrement(), ADAPTIVE_ANGLES.size()));
        String angleShort = preferredAngle.contains("：")
                ? preferredAngle.substring(0, preferredAngle.indexOf('：'))
                : preferredAngle;

        String prompt = buildStructuredRoutingPrompt(
                aiConfig,
                enabledResumes,
                keyword,
                jobName,
                companyName,
                jd,
                threshold,
                preferredAngle,
                hrPosition
        );

        try {
            String raw = sendRequest(prompt);
            if (raw == null || raw.isBlank()) {
                return fallbackDecision(defaultResume, threshold, angleShort, "AI 返回为空，已降级使用默认简历与兜底招呼语", fallbackSayHi);
            }
            if (raw.trim().matches("(?i)^[*`'\"\\s]*false[*`'\"。.!！\\s]*$")) {
                return new SmartDeliveryDecision(
                        false, 0, threshold,
                        defaultResume != null ? defaultResume.getId() : null,
                        defaultResume != null ? defaultResume.getName() : "",
                        "", angleShort, "AI 判定当前岗位与求职方向不匹配", ""
                );
            }

            JSONObject parsed = tryExtractJsonObject(raw);
            if (parsed == null) {
                // 绝对禁止把残缺 JSON 当作开场白发给 HR：先尝试正则抢救 greeting 字段
                String rescued = rescueGreetingFromRaw(raw);
                if (!rescued.isBlank()) {
                    if (recordOpening) rememberOpening(rescued);
                    return new SmartDeliveryDecision(
                            true, Math.max(threshold, 75), threshold,
                            defaultResume != null ? defaultResume.getId() : null,
                            defaultResume != null ? defaultResume.getName() : "",
                            defaultResume != null ? defaultResume.getDirection() : "",
                            angleShort, "AI 返回非标准结构，已安全提取开场白并匹配默认简历", rescued
                    );
                }
                return fallbackDecision(defaultResume, threshold, angleShort, "AI 返回格式异常，已安全降级使用兜底招呼语（拦截了非法 JSON）", fallbackSayHi);
            }

            boolean matchFlag = parsed.optBoolean("match", true);
            int score = parsed.optInt("score", matchFlag ? Math.max(threshold, 75) : 30);
            score = Math.max(0, Math.min(100, score));
            String matchedDir = parsed.optString("matchedDirection", "").trim();
            String reason = parsed.optString("reason", "").trim();
            String respAngle = parsed.optString("angle", angleShort).trim();
            String rawGreeting = firstNonBlank(
                    parsed.optString("greeting", ""),
                    parsed.optString("sayHi", ""),
                    parsed.optString("message", ""),
                    parsed.optString("opening", "")
            );
            String greeting = sanitizeGreeting(rawGreeting);

            // 解析并校验选中的 resumeId
            ResumeProfileEntity chosen = resolveChosenResume(parsed, matchedDir, enabledResumes, defaultResume);
            if (matchedDir.isBlank() && chosen != null) {
                matchedDir = chosen.getDirection();
            }

            boolean shouldDeliver = matchFlag && score >= threshold;
            // 若模型判为可投递但漏填 greeting，追加一次轻量纯文本补写，绝不发出空消息
            if (shouldDeliver && greeting.isBlank()) {
                String retryGreeting = generateDirectGreetingFallback(chosen, jobName, companyName, jd, hrPosition, preferredAngle);
                if (!retryGreeting.isBlank()) {
                    greeting = retryGreeting;
                } else {
                    greeting = fallbackSayHi == null ? "" : fallbackSayHi;
                }
            }
            if (shouldDeliver && recordOpening && !greeting.isBlank()) {
                rememberOpening(greeting);
            }

            return new SmartDeliveryDecision(
                    shouldDeliver,
                    score,
                    threshold,
                    chosen != null ? chosen.getId() : null,
                    chosen != null ? chosen.getName() : "",
                    matchedDir,
                    respAngle.isBlank() ? angleShort : respAngle,
                    reason.isBlank() ? (shouldDeliver ? "符合目标方向要求" : "匹配度低于阈值") : reason,
                    shouldDeliver ? greeting : ""
            );
        } catch (Exception e) {
            log.warn("AI 智能路由调用异常，降级使用默认简历与兜底招呼语: {}", e.getMessage());
            return fallbackDecision(defaultResume, threshold, angleShort, "AI 异常降级: " + e.getMessage(), fallbackSayHi);
        }
    }

    private SmartDeliveryDecision fallbackDecision(
            ResumeProfileEntity defaultResume,
            int threshold,
            String angle,
            String reason,
            String fallbackSayHi
    ) {
        return new SmartDeliveryDecision(
                true,
                threshold,
                threshold,
                defaultResume != null ? defaultResume.getId() : null,
                defaultResume != null ? defaultResume.getName() : "",
                defaultResume != null ? defaultResume.getDirection() : "",
                angle,
                reason,
                fallbackSayHi == null ? "" : fallbackSayHi
        );
    }

    private ResumeProfileEntity resolveChosenResume(
            JSONObject parsed,
            String matchedDirection,
            List<ResumeProfileEntity> enabledResumes,
            ResumeProfileEntity defaultResume
    ) {
        if (enabledResumes == null || enabledResumes.isEmpty()) return defaultResume;
        long idVal = parsed.optLong("resumeId", -1L);
        if (idVal > 0) {
            for (ResumeProfileEntity r : enabledResumes) {
                if (r.getId() != null && r.getId() == idVal) return r;
            }
        }
        if (matchedDirection != null && !matchedDirection.isBlank()) {
            String target = matchedDirection.toLowerCase();
            for (ResumeProfileEntity r : enabledResumes) {
                String d = r.getDirection() == null ? "" : r.getDirection().toLowerCase();
                if (!d.isEmpty() && (d.contains(target) || target.contains(d))) return r;
            }
        }
        return defaultResume;
    }

    private String classifyAudienceGuidance(String hrPosition) {
        if (hrPosition == null || hrPosition.isBlank()) {
            return "对方职位未知（兼顾 HR 与技术面试官双重视角）：用清晰克制的专业表达，先亮出核心背景与技术栈契合点，再给出 1-2 个可验证的项目架构与量化成果，让非技术 HR 能快速抓到匹配度，技术面试官也能一眼看出工程深度。";
        }
        String lower = hrPosition.toLowerCase();
        boolean isTechLead = lower.contains("技术") || lower.contains("研发") || lower.contains("算法")
                || lower.contains("架构") || lower.contains("工程") || lower.contains("开发")
                || lower.contains("cto") || lower.contains("科学家") || lower.contains("负责人")
                || lower.contains("总监") || lower.contains("经理") || lower.contains("主管")
                || lower.contains("leader") || lower.contains("lead") || lower.contains("tech");
        boolean isHr = lower.contains("hr") || lower.contains("招聘") || lower.contains("人事")
                || lower.contains("校招") || lower.contains("猎头") || lower.contains("recruiter")
                || lower.contains("talent") || lower.contains("bp");
        if (isTechLead && !isHr) {
            return "对方是业务/技术负责人（职位：" + hrPosition.trim() + "）：采用「工程师同行平视视角」，跳过客套，直击 JD 最关键的 1 个技术难点或模块，展示你在选中简历中的真实架构选型、边界处理与量化验证指标，体现独立排查问题和工程落地深度。";
        }
        if (isHr) {
            return "对方是招聘 HR（职位：" + hrPosition.trim() + "）：采用「高通过率初筛视角」，前 30 字内让对方快速确认你的届别/专业与目标岗位匹配度，用简明、高可读性的表达串联与 JD 强对齐的核心技术栈、企业生产实习与代表性落地结果，避免堆砌过多生僻底层术语，方便 HR 秒懂并转发给业务面试官。";
        }
        return "对方职位为「" + hrPosition.trim() + "」：兼顾清晰度与专业度，用真实项目成果与技术栈一一对应 JD 核心诉求，礼貌克制。";
    }

    private String buildStructuredRoutingPrompt(
            AiEntity aiConfig,
            List<ResumeProfileEntity> resumes,
            String keyword,
            String jobName,
            String companyName,
            String jd,
            int threshold,
            String preferredAngle,
            String hrPosition
    ) {
        boolean hasVaultResumes = resumes != null && !resumes.isEmpty();
        StringBuilder sb = new StringBuilder();
        sb.append("你是资深科技公司招聘策略官与技术求职顾问。请基于候选人的多方向真实简历库与目标岗位 JD，完成「相关性打分 + 选出最契合的一份简历 + 撰写高专业度、高简历关通过率的开场白」。\n\n");

        if (!hasVaultResumes) {
            sb.append("## 一、候选人基础背景\n");
            String baseIntro = (aiConfig != null && aiConfig.getIntroduce() != null) ? aiConfig.getIntroduce().trim() : "";
            sb.append(baseIntro.isEmpty() ? "（请谨慎评估）" : baseIntro).append("\n\n");
        } else {
            sb.append("## 一、唯一事实来源约束（极重要）\n");
            sb.append("下方已提供候选人各方向的完整精修 PDF 简历全文。你**必须严格以选中的 resumeId 简历全文作为唯一技术事实来源**，绝对禁止混用其他方向简历或编造简历中未出现的技术栈（如简历没写 Golang/Java/K8s/Oracle/Redis 等就绝对不能提）、工作年限或虚假指标！\n\n");
        }

        sb.append("## 二、候选人多方向简历库（必须从中选择 1 份最契合的 resumeId）\n");
        if (!hasVaultResumes) {
            sb.append("（暂未上传分方向简历，请将 resumeId 设为 null，直接基于基础背景评估与撰写）\n\n");
        } else {
            for (ResumeProfileEntity r : resumes) {
                sb.append("### resumeId=").append(r.getId())
                        .append(" | 方向：").append(r.getDirection())
                        .append(" | 名称：").append(r.getName()).append("\n");
                if (r.getTags() != null && !r.getTags().isBlank()) {
                    sb.append("- 标签：").append(r.getTags()).append("\n");
                }
                if (r.getHighlights() != null && !r.getHighlights().isBlank()) {
                    sb.append("- 补充亮点：").append(r.getHighlights().trim().replace("\n", " ")).append("\n");
                }
                String fullText = r.getExtractedText() != null ? r.getExtractedText().trim() : "";
                if (!fullText.isBlank()) {
                    String clip = fullText.length() > 3000 ? fullText.substring(0, 3000) + "…" : fullText;
                    sb.append("- 完整简历正文：").append(clip.replace("\r", "").replace("\n", " ")).append("\n");
                }
                sb.append("\n");
            }
        }

        sb.append("## 三、目标岗位与沟通对象信息\n");
        sb.append("- 搜索关键词：").append(keyword == null ? "" : keyword).append("\n");
        sb.append("- 公司名称：").append(companyName == null ? "" : companyName).append("\n");
        sb.append("- 职位名称：").append(jobName == null ? "" : jobName).append("\n");
        if (hrPosition != null && !hrPosition.isBlank()) {
            sb.append("- 沟通对象职位：").append(hrPosition.trim()).append("\n");
        }
        String clipJd = jd == null ? "" : (jd.length() > 1800 ? jd.substring(0, 1800) + "…" : jd);
        sb.append("- 岗位职责与要求：\n").append(clipJd).append("\n\n");

        sb.append("## 四、岗位资格硬否决门、精准路由与专业开场白铁律\n");
        sb.append("1. 【一票否决硬门禁 — 命中以下任一条，必须设 match=false 且 score <= 35，宁缺毋滥】：\n");
        sb.append("   - A. 非工程研发类 AI 擦边岗：凡实际职责为大模型训练师、AI 影视/视频生成、数据标注、提示词标注/维护、数据/代码审核、人工 GSB 评测、内容审核、教培讲师/课程研发、项目经理/产品经理、编导/剪辑/3D美术、售前/售后/实施/运维/客服/销售/运营，一律判 match=false！**严禁因为候选人简历里有“24条评测集/LLM-as-Judge/标注复检”就把标注/数据审核/训练师/评测员/讲师/项目经理当成可迁移岗给高分！**\n");
        sb.append("   - B. 学历届别与社招门槛冲突：候选人是 **2027 届在校本科生（2027年6月毕业，目前尚未取得毕业证）**。凡 JD 明确要求「已毕业/持有毕业证/需先占名额拿毕业证后面试/统招本科已毕业/1年以上全职工作经验/3年+社招且不接受在读实习/汉语言文学等非理工专业」的岗位，必须判 match=false！\n");
        sb.append("   - C. 核心技术栈明显错位：凡要求纯 Java / C++ / Go / PHP / 嵌入式 / 移动端 / 纯前端（无 Python / AI 应用 / Agent / CV 研发核心职责）的岗位，必须判 match=false！\n");
        sb.append("   - D. 严禁强行“自曝其短式迁移”：如果你发现必须写出“我暂无 XX 经历，但可以把 YY 迁移到 ZZ”才能勉强沾边，说明该岗位根本不匹配，**必须直接设 match=false（score <= 45）**，绝对不要硬凑一段牛头不对马嘴的开场白发出去！\n");
        sb.append("2. 【严格打分标准（0-100，当前投递阈值 ").append(threshold).append(" 分）】：\n");
        sb.append("   - 85-100：真实工程/算法研发岗（实习或校招），核心技术栈与选中简历方向直接对口；\n");
        sb.append("   - 75-84：真研发岗，核心职责与选中简历 70%+ 直接吻合（如 AI 全栈、Python 异步后端、大模型应用研发、YOLO 视觉研发）；\n");
        sb.append("   - <75：职责泛化、偏非研发或仅靠牵强“可迁移”沾边 → 低于阈值，一律拦截（match=false）。\n");
        sb.append("3. 【四方向精准选简历 + 专业术语严格对齐（绝不发错简历、绝不串味）】：\n");
        sb.append("   - 必须根据 JD 的主职责选出唯一最对口的 resumeId，开场白**只引用该份简历的真实项目、架构词与量化数据**，且术语必须严格匹配该岗位领域：\n");
        sb.append("     · AI 应用开发简历 → LLM 应用 / RAG / FastAPI 流式全栈开发岗；\n");
        sb.append("     · Python 后端开发简历 → Python 后端 / 异步并发 / API 工程 / 数据平台后端开发岗；\n");
        sb.append("     · AI Agent 开发简历 → AI Agent 智能体编排 / Function Calling / MCP / 工作流研发岗；\n");
        sb.append("     · 计算机视觉应用简历 → 计算机视觉 / 目标检测 / YOLO / OpenCV / 图像算法工程岗。\n");
        sb.append("4. 受众分众策略：").append(classifyAudienceGuidance(hrPosition)).append("\n");
        sb.append("5. 本次随机应变切入角度：【").append(preferredAngle).append("】。\n");
        sb.append("6. 高通过率三段式结构（自然揉成一段，不要分段或加序号）：\n");
        sb.append("   - ① 开篇锚点：自然称呼（如“您好，”）后一句话点出你关注到本岗位的核心研发方向，并简明亮出匹配身份（27 届人工智能本科）；\n");
        sb.append("   - ② 核心实证：结合选中简历中 1-2 个与本 JD 直接咬合的真实项目架构与量化结果，证明工程/算法落地实力（严禁说“我暂无XX经历但可以迁移”）；\n");
        sb.append("   - ③ 低摩擦收尾：克制专业地收尾，自然带出“简历已附上，期待进一步交流”。\n");
        synchronized (recentOpeningSnippets) {
            if (!recentOpeningSnippets.isEmpty()) {
                sb.append("7. 防重复句式约束：最近刚发过以下开头，**本次请换一种全新句式开头，不要雷同**：")
                        .append(String.join(" / ", recentOpeningSnippets)).append("\n");
            }
        }
        sb.append("8. 去 AI 味与绝对红线：\n");
        sb.append("   - 严禁出现套话、浮夸词、油滑口语或自曝短板句式：禁用「贵司」「深耕」「赋能」「非常荣幸」「无缝衔接」「完美匹配」「全能」「直接接活」「细节可以聊」「敬请垂询」「我暂无」「可迁移到」；\n");
        sb.append("   - 严禁编造任何简历未提及的技术栈、证书、大厂经历或工作年限；\n");
        sb.append("   - 长度严格控制在 **90-140 字**（手机端 BOSS 聊天框一屏 4-5 行读完最佳），纯文本单段，禁止 Markdown 符号、emoji 或列表。\n");

        if (aiConfig != null && aiConfig.getPrompt() != null && !aiConfig.getPrompt().isBlank()) {
            String rawPrompt = aiConfig.getPrompt().trim();
            // 忽略旧版 %s 占位符模板噪声，只采纳用户真实自定义风格指引
            boolean isLegacyTemplate = rawPrompt.contains("%s") || rawPrompt.contains("直接返回false给我");
            if (!isLegacyTemplate) {
                String toneClip = rawPrompt.length() > 360 ? rawPrompt.substring(0, 360) : rawPrompt;
                sb.append("9. 用户自定义风格补充：").append(toneClip).append("\n");
            }
        }

        sb.append("\n## 五、严格输出格式（仅返回合法 JSON，所有结构逗号/冒号/引号必须用英文半角符号，不要代码块包裹；match=true 时 greeting 必填且为 90-140 字）\n");
        sb.append("{\"match\":true,\"score\":88,\"matchedDirection\":\"AI Agent 开发\",\"resumeId\":5,\"angle\":\"痛点直击\",\"reason\":\"一句话说明匹配度与选此简历的原因\",\"greeting\":\"90-140字高专业度纯文本单段开场白\"}");
        return sb.toString();
    }

    private String matchHardRejectTitle(String jobName) {
        if (jobName == null || jobName.isBlank()) return null;
        String lower = jobName.toLowerCase();
        for (String kw : HARD_REJECT_TITLE_KEYWORDS) {
            if (lower.contains(kw)) {
                return kw;
            }
        }
        return null;
    }

    private JSONObject tryExtractJsonObject(String raw) {
        if (raw == null) return null;
        String cleaned = raw.trim()
                .replaceAll("(?s)<think>.*?</think>", "")
                .replaceAll("(?s)^```(?:json)?\\s*", "")
                .replaceAll("(?s)\\s*```$", "")
                .trim();
        JSONObject direct = parseJsonWithRepair(cleaned);
        if (direct != null) return direct;

        int start = cleaned.indexOf('{');
        int end = cleaned.lastIndexOf('}');
        if (start >= 0 && end > start) {
            return parseJsonWithRepair(cleaned.substring(start, end + 1));
        }
        return null;
    }

    private JSONObject parseJsonWithRepair(String candidate) {
        if (candidate == null || candidate.isBlank()) return null;
        try {
            return new JSONObject(candidate);
        } catch (Exception ignore) {
        }
        // 修复中文模型偶发在 JSON 字段间误输出全角逗号/冒号的问题（如 "...","greeting" 误写成 "..."，"greeting"）
        String repaired = candidate
                .replaceAll("\"\\s*，\\s*\"", "\",\"")
                .replaceAll("(true|false|null|\\d)\\s*，\\s*\"", "$1,\"")
                .replaceAll("\"\\s*：\\s*\"", "\":\"")
                .replaceAll("\"\\s*：\\s*(true|false|null|-?\\d)", "\":$1")
                .replaceAll(",\\s*}", "}");
        try {
            return new JSONObject(repaired);
        } catch (Exception ignore) {
            return null;
        }
    }

    private String rescueGreetingFromRaw(String raw) {
        if (raw == null || raw.isBlank()) return "";
        String cleaned = raw.replaceAll("(?s)<think>.*?</think>", "").trim();
        // 1) 若包含 JSON 风格的 "greeting" 字段，直接正则提取其值
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("\"(?:greeting|sayHi|message|opening)\"\\s*[:：]\\s*\"((?:\\\\.|[^\"\\\\])*)\"")
                .matcher(cleaned);
        if (m.find()) {
            String val = m.group(1)
                    .replace("\\n", " ")
                    .replace("\\\"", "\"")
                    .replace("\\\\", "\\");
            return sanitizeGreeting(val);
        }
        // 2) 若整段看起来像 JSON，则绝不把它当普通招呼语发出
        if (cleaned.startsWith("{") || cleaned.contains("\"match\"") || cleaned.contains("\"resumeId\"")) {
            return "";
        }
        return sanitizeGreeting(cleaned);
    }

    private String firstNonBlank(String... values) {
        if (values == null) return "";
        for (String v : values) {
            if (v != null && !v.isBlank()) return v;
        }
        return "";
    }

    private String generateDirectGreetingFallback(
            ResumeProfileEntity chosen,
            String jobName,
            String companyName,
            String jd,
            String hrPosition,
            String preferredAngle
    ) {
        try {
            StringBuilder p = new StringBuilder();
            p.append("请直接输出一段 90-135 字的中文纯文本 BOSS 直聘开场白（不要 JSON，不要引号，不要任何前后缀说明）。\n");
            p.append("沟通对象：").append(hrPosition == null || hrPosition.isBlank() ? "HR/技术面试官" : hrPosition).append("\n");
            p.append("目标岗位：").append(companyName == null ? "" : companyName).append(" - ").append(jobName == null ? "" : jobName).append("\n");
            if (jd != null && !jd.isBlank()) {
                p.append("JD要点：").append(jd.length() > 900 ? jd.substring(0, 900) : jd).append("\n");
            }
            if (chosen != null && chosen.getExtractedText() != null && !chosen.getExtractedText().isBlank()) {
                String txt = chosen.getExtractedText().trim();
                p.append("候选人真实简历：").append(txt.length() > 2200 ? txt.substring(0, 2200) : txt).append("\n");
            }
            p.append("切入角度：").append(preferredAngle).append("\n");
            p.append("要求：严格只引用上面简历里的真实项目与量化指标，禁用「贵司」「深耕」「赋能」「非常荣幸」「直接接活」等套话，结尾自然说明简历已附上并期待沟通。");
            String reply = sendRequest(p.toString());
            return rescueGreetingFromRaw(reply);
        } catch (Exception e) {
            log.warn("补写纯文本开场白失败: {}", e.getMessage());
            return "";
        }
    }

    private String sanitizeGreeting(String text) {
        if (text == null) return "";
        String cleaned = text.replaceAll("(?s)<think>.*?</think>", "")
                .replaceAll("[*`#]", "")
                .replaceAll("\\s*\\n+\\s*", " ")
                .trim();
        // 安全兜底：防止任何 JSON 片段渗入开场白
        if (cleaned.startsWith("{") && (cleaned.contains("\"match\"") || cleaned.contains("\"resumeId\""))) {
            return "";
        }
        return cleaned;
    }

    private void rememberOpening(String greeting) {
        if (greeting == null || greeting.isBlank()) return;
        String snippet = greeting.length() > 22 ? greeting.substring(0, 22) : greeting;
        synchronized (recentOpeningSnippets) {
            recentOpeningSnippets.addLast(snippet);
            while (recentOpeningSnippets.size() > 4) {
                recentOpeningSnippets.removeFirst();
            }
        }
    }

    /**
     * 发送 AI 请求（非流式）并返回回复内容。
     * @param content 用户消息内容
     * @return AI 回复文本
     */
    public String sendRequest(String content) {
        // 读取并校验配置
        var cfg = configService.getAiConfigs();
        String baseUrl = cfg.get("BASE_URL");
        String apiKey = cfg.get("API_KEY");
        String model = cfg.get("MODEL");
        // 根据模型类型选择兼容的端点（部分“推理/Reasoning”模型需要使用 Responses API）
        String endpoint = isResponsesModel(model)
                ? buildResponsesEndpoint(baseUrl)
                : buildChatCompletionsEndpoint(baseUrl);

        int timeoutInSeconds = 60;

        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(timeoutInSeconds))
                .build();

        // 构建 JSON 请求体
        JSONObject requestData = new JSONObject();
        requestData.put("model", model);
        requestData.put("temperature", 0.5);
        if (endpoint.endsWith("/responses")) {
            // Responses API 采用 input 字段
            requestData.put("input", content);
            // 如需显式控制推理强度，可按需开启：
            // JSONObject reasoning = new JSONObject();
            // reasoning.put("effort", "medium");
            // requestData.put("reasoning", reasoning);
        } else {
            // Chat Completions API 使用 messages
            JSONArray messages = new JSONArray();
            JSONObject message = new JSONObject();
            message.put("role", "user");
            message.put("content", content);
            messages.put(message);
            requestData.put("messages", messages);
        }

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(endpoint))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .header("Authorization", "Bearer " + apiKey)
                // 某些服务（例如 Azure OpenAI）需要 api-key 头，额外加一层兼容
                .header("api-key", apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(requestData.toString()))
                .build();

        try {
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 200) {
                JSONObject responseObject = new JSONObject(response.body());

                String requestId = responseObject.optString("id");
                long created = responseObject.optLong("created", 0);
                String usedModel = responseObject.optString("model");

                String responseContent = extractResponseText(responseObject);
                if (responseContent == null || responseContent.isBlank()) {
                    throw new RuntimeException("AI响应中未解析出有效文本内容: " + response.body());
                }

                JSONObject usageObject = responseObject.optJSONObject("usage");
                int promptTokens = usageObject != null ? usageObject.optInt("prompt_tokens", -1) : -1;
                int completionTokens = usageObject != null ? usageObject.optInt("completion_tokens", -1) : -1;
                int totalTokens = usageObject != null ? usageObject.optInt("total_tokens", -1) : -1;

                LocalDateTime createdTime = created > 0
                        ? Instant.ofEpochSecond(created).atZone(ZoneId.systemDefault()).toLocalDateTime()
                        : LocalDateTime.now();
                DateTimeFormatter formatter = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

                log.info("AI响应: id={}, time={}, model={}, promptTokens={}, completionTokens={}, totalTokens={}",
                        requestId, createdTime.format(formatter), usedModel, promptTokens, completionTokens, totalTokens);

                return responseContent;
            } else {
                // 更详细的错误日志，便于定位 400 问题
                log.error("AI请求失败: status={}, endpoint={}, body={}", response.statusCode(), endpoint, response.body());
                // 针对 Responses-only 模型误用 Chat Completions 的常见错误做一次自动重试
                if (!endpoint.endsWith("/responses") && containsReasoningParamError(response.body())) {
                    String fallbackEndpoint = buildResponsesEndpoint(baseUrl);
                    log.warn("检测到 reasoning 相关参数错误，自动切换到 Responses API 重试: {}", fallbackEndpoint);
                    return sendRequestViaResponses(content, apiKey, model, fallbackEndpoint);
                }
                throw new RuntimeException("AI请求失败，状态码: " + response.statusCode() + ", 详情: " + response.body());
            }
        } catch (Exception e) {
            log.error("调用AI服务异常", e);
            throw e instanceof RuntimeException ? (RuntimeException) e : new RuntimeException(e);
        }
    }

    private String normalizeBaseUrl(String baseUrl) {
        if (baseUrl == null) return "";
        String trimmed = baseUrl.trim();
        return trimmed.endsWith("/") ? trimmed.substring(0, trimmed.length() - 1) : trimmed;
    }

    /**
     * 根据配置构造 chat/completions 端点，避免重复拼接 /v1
     */
    private String buildChatCompletionsEndpoint(String baseUrl) {
        String normalized = normalizeBaseUrl(baseUrl);
        // 如果 baseUrl 已经包含 /v1（常见配置为 https://api.openai.com/v1），则只拼接 /chat/completions
        if (normalized.endsWith("/v1") || normalized.contains("/v1/")) {
            return normalized + "/chat/completions";
        }
        return normalized + "/v1/chat/completions";
    }

    /**
     * 构造 Responses API 端点
     */
    private String buildResponsesEndpoint(String baseUrl) {
        String normalized = normalizeBaseUrl(baseUrl);
        if (normalized.endsWith("/v1") || normalized.contains("/v1/")) {
            return normalized + "/responses";
        }
        return normalized + "/v1/responses";
    }

    /**
     * 粗略识别需要使用 Responses API 的模型（o-系列、4.1、reasoner 等）
     */
    private boolean isResponsesModel(String model) {
        if (model == null) return false;
        String m = model.toLowerCase();
        return m.contains("o1") || m.contains("o3") || m.contains("o4")
                || m.contains("4.1") || m.contains("reasoner")
                || m.contains("4o-mini") || m.contains("gpt-4o-mini");
    }

    /**
     * 检查错误响应中是否包含 reasoning 相关参数错误（如 reasoning.summary unsupported_value）
     */
    private boolean containsReasoningParamError(String body) {
        if (body == null) return false;
        String s = body.toLowerCase();
        return (s.contains("reasoning") && s.contains("unsupported_value"))
                || s.contains("reasoning.summary");
    }

    /**
     * 使用 Responses API 发送一次请求（用于自动降级/重试）
     */
    private String sendRequestViaResponses(String content, String apiKey, String model, String endpoint) {
        int timeoutInSeconds = 60;
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(timeoutInSeconds))
                .build();

        JSONObject requestData = new JSONObject();
        requestData.put("model", model);
        requestData.put("temperature", 0.5);
        requestData.put("input", content);

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(endpoint))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .header("Authorization", "Bearer " + apiKey)
                .header("api-key", apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(requestData.toString()))
                .build();

        try {
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 200) {
                JSONObject resp = new JSONObject(response.body());
                String outputText = extractResponseText(resp);
                if (outputText != null && !outputText.isBlank()) {
                    return outputText;
                }
                throw new RuntimeException("Responses API 响应中未解析出有效文本内容: " + response.body());
            }
            log.error("Responses API 调用失败: status={}, endpoint={}, body={}", response.statusCode(), endpoint, response.body());
            throw new RuntimeException("AI请求失败，状态码: " + response.statusCode() + ", 详情: " + response.body());
        } catch (Exception e) {
            log.error("Responses API 调用异常", e);
            throw e instanceof RuntimeException ? (RuntimeException) e : new RuntimeException(e);
        }
    }

    /**
     * 统一解析 OpenAI Responses API（output_text / output[].content[].text）
     * 与标准 Chat Completions API（choices[0].message.content）的纯文本回复，
     * 过滤掉 reasoning 思考块，严禁将原始 JSON 报文直接透传给招聘方。
     */
    private String extractResponseText(JSONObject resp) {
        if (resp == null) return null;

        // 1. 顶层 output_text 快捷字段
        String direct = resp.optString("output_text", "");
        if (!direct.isBlank()) {
            return stripThinkingTags(direct);
        }

        // 2. 标准 Responses API: output[].type == "message" -> content[].text
        JSONArray outputArr = resp.optJSONArray("output");
        if (outputArr != null) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < outputArr.length(); i++) {
                JSONObject item = outputArr.optJSONObject(i);
                if (item == null) continue;
                String itemType = item.optString("type", "");
                if ("reasoning".equalsIgnoreCase(itemType)) continue;
                JSONArray contents = item.optJSONArray("content");
                if (contents != null) {
                    for (int j = 0; j < contents.length(); j++) {
                        JSONObject part = contents.optJSONObject(j);
                        if (part == null) continue;
                        String partType = part.optString("type", "");
                        if ("reasoning_text".equalsIgnoreCase(partType)) continue;
                        String text = part.optString("text", "");
                        if (!text.isBlank()) {
                            if (sb.length() > 0) sb.append("\n");
                            sb.append(text.trim());
                        }
                    }
                }
            }
            if (sb.length() > 0) {
                return stripThinkingTags(sb.toString());
            }
        }

        // 3. 标准 Chat Completions API: choices[0].message.content
        JSONArray choices = resp.optJSONArray("choices");
        if (choices != null && choices.length() > 0) {
            JSONObject first = choices.optJSONObject(0);
            if (first != null) {
                JSONObject message = first.optJSONObject("message");
                if (message != null) {
                    String content = message.optString("content", "");
                    if (!content.isBlank()) {
                        return stripThinkingTags(content);
                    }
                }
                String text = first.optString("text", "");
                if (!text.isBlank()) {
                    return stripThinkingTags(text);
                }
            }
        }
        return null;
    }

    private String stripThinkingTags(String text) {
        if (text == null) return null;
        return text.replaceAll("(?s)<think>.*?</think>", "").trim();
    }

    // ================= 合并的 AI 配置管理方法 =================

    /**
     * 获取AI配置（获取最新一条，如果不存在则创建默认配置）
     */
    @Transactional(readOnly = true)
    public AiEntity getAiConfig() {
        var list = aiMapper.selectList(null);
        AiEntity aiEntity = (list == null || list.isEmpty()) ? null : list.get(list.size() - 1);
        if (aiEntity == null) {
            aiEntity = createDefaultConfig();
        }
        return aiEntity;
    }

    /**
     * 获取所有AI配置
     */
    @Transactional(readOnly = true)
    public java.util.List<AiEntity> getAllAiConfigs() {
        return aiMapper.selectList(null);
    }

    /**
     * 根据ID获取AI配置
     */
    @Transactional(readOnly = true)
    public AiEntity getAiConfigById(Long id) {
        return aiMapper.selectById(id);
    }

    /**
     * 保存或更新AI配置（introduce/prompt）
     */
    @Transactional
    public AiEntity saveOrUpdateAiConfig(String introduce, String prompt) {
        var list = aiMapper.selectList(null);
        AiEntity aiEntity = (list == null || list.isEmpty()) ? null : list.get(list.size() - 1);

        if (aiEntity == null) {
            aiEntity = new AiEntity();
            aiEntity.setIntroduce(introduce);
            aiEntity.setPrompt(prompt);
            aiEntity.setCreatedAt(java.time.LocalDateTime.now());
            aiEntity.setUpdatedAt(java.time.LocalDateTime.now());
            aiMapper.insert(aiEntity);
            log.info("创建新的AI配置，ID: {}", aiEntity.getId());
        } else {
            aiEntity.setIntroduce(introduce);
            aiEntity.setPrompt(prompt);
            aiEntity.setUpdatedAt(java.time.LocalDateTime.now());
            aiMapper.updateById(aiEntity);
            log.info("更新AI配置，ID: {}", aiEntity.getId());
        }

        return aiEntity;
    }

    /**
     * 删除AI配置
     */
    @Transactional
    public boolean deleteAiConfig(Long id) {
        int result = aiMapper.deleteById(id);
        if (result > 0) {
            log.info("删除AI配置成功，ID: {}", id);
            return true;
        }
        return false;
    }

    /**
     * 创建默认配置
     */
    @Transactional
    protected AiEntity createDefaultConfig() {
        AiEntity aiEntity = new AiEntity();
        aiEntity.setIntroduce("请在此填写您的技能介绍");
        aiEntity.setPrompt("请在此填写AI提示词模板");
        aiEntity.setCreatedAt(java.time.LocalDateTime.now());
        aiEntity.setUpdatedAt(java.time.LocalDateTime.now());
        aiMapper.insert(aiEntity);
        log.info("创建默认AI配置，ID: {}", aiEntity.getId());
        return aiEntity;
    }
}