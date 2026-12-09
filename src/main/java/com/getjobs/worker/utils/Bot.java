package com.getjobs.worker.utils;

import com.getjobs.application.service.ConfigService;
import lombok.extern.slf4j.Slf4j;
import org.apache.hc.client5.http.fluent.Request;
import org.apache.hc.core5.http.ContentType;
import org.apache.hc.core5.util.Timeout;
import org.json.JSONObject;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;

/**
 * 企业微信群机器人推送服务（支持动态实时读取数据库配置、Markdown 富文本、JSON 安全转义与连通性测试）
 */
@Slf4j
@Service
public class Bot {

    private static volatile Bot INSTANCE;

    private final ConfigService configService;
    private volatile String hookUrl;
    private volatile boolean isSend;

    public record SendResult(boolean ok, int errcode, String detail) {}

    @Autowired
    public Bot(ConfigService configService) {
        this.configService = configService;
        INSTANCE = this;
        reloadConfig();
    }

    /**
     * 从数据库配置表实时刷新 HOOK_URL 与 BOT_IS_SEND
     */
    public void reloadConfig() {
        try {
            String rawUrl = configService.getConfigValue("HOOK_URL");
            this.hookUrl = rawUrl == null ? "" : rawUrl.trim();
            String sendFlag = configService.getConfigValue("BOT_IS_SEND");
            String normalized = sendFlag == null ? "" : sendFlag.trim();
            this.isSend = ("true".equalsIgnoreCase(normalized) || "1".equals(normalized));

            if (this.hookUrl.isBlank()) {
                this.isSend = false;
            }
        } catch (Exception e) {
            log.error("加载 Bot 配置失败: {}", e.getMessage());
            this.isSend = false;
        }
    }

    public static void sendMessageByTime(String message) {
        Bot inst = INSTANCE;
        if (inst == null) {
            log.warn("Bot 尚未初始化，忽略发送。");
            return;
        }
        inst.sendMessageByTimeInstance(message);
    }

    public static void sendMessage(String message) {
        Bot inst = INSTANCE;
        if (inst == null) {
            log.warn("Bot 尚未初始化，忽略发送。");
            return;
        }
        inst.sendMessageInstance(message);
    }

    public static void sendMarkdown(String markdown) {
        Bot inst = INSTANCE;
        if (inst == null) {
            log.warn("Bot 尚未初始化，忽略 Markdown 发送。");
            return;
        }
        inst.sendMarkdownInstance(markdown);
    }

    public void sendMessageByTimeInstance(String message) {
        reloadConfig();
        if (!isSend || hookUrl == null || hookUrl.isBlank()) {
            return;
        }
        String currentTime = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss").format(new Date());
        sendMessageInstance(currentTime + " " + message);
    }

    public void sendMessageInstance(String message) {
        reloadConfig();
        if (!isSend) {
            return;
        }
        if (hookUrl == null || hookUrl.isBlank()) {
            log.warn("HOOK_URL 未设置，无法推送企业微信消息。");
            return;
        }
        JSONObject payload = new JSONObject();
        payload.put("msgtype", "text");
        payload.put("text", new JSONObject().put("content", message == null ? "" : message));
        postWebhook(hookUrl, payload);
    }

    public void sendMarkdownInstance(String markdown) {
        reloadConfig();
        if (!isSend) {
            return;
        }
        if (hookUrl == null || hookUrl.isBlank()) {
            log.warn("HOOK_URL 未设置，无法推送企业微信 Markdown 消息。");
            return;
        }
        JSONObject payload = new JSONObject();
        payload.put("msgtype", "markdown");
        payload.put("markdown", new JSONObject().put("content", markdown == null ? "" : markdown));
        postWebhook(hookUrl, payload);
    }

    /**
     * 主动测试企业微信群机器人 Webhook 连通性（即使开关暂未打开也允许主动发测试消息）
     */
    public SendResult sendTestMessage(String overrideHookUrl) {
        reloadConfig();
        String targetUrl = (overrideHookUrl != null && !overrideHookUrl.isBlank())
                ? overrideHookUrl.trim()
                : this.hookUrl;
        if (targetUrl == null || targetUrl.isBlank()) {
            return new SendResult(false, -1, "请先填写企业微信群机器人 HOOK_URL");
        }
        String now = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss").format(new Date());
        String md = String.format("""
                ### 【一键投递】企业微信群机器人测试成功
                > 推送状态：<font color="info">通道正常</font>
                > 当前开关：%s
                > 测试时间：%s
                > 后续 BOSS 自动投递的每笔成功记录与任务汇总将实时同步至此群。""",
                this.isSend ? "已开启自动播报" : "当前开关未打开（请记得打开“企业微信实时推送”）",
                now
        );
        JSONObject payload = new JSONObject();
        payload.put("msgtype", "markdown");
        payload.put("markdown", new JSONObject().put("content", md));
        return postWebhook(targetUrl, payload);
    }

    private SendResult postWebhook(String url, JSONObject payload) {
        try {
            String response = Request.post(url)
                    .connectTimeout(Timeout.ofSeconds(10))
                    .responseTimeout(Timeout.ofSeconds(10))
                    .bodyString(
                            payload.toString(),
                            ContentType.APPLICATION_JSON.withCharset(StandardCharsets.UTF_8)
                    )
                    .execute()
                    .returnContent()
                    .asString(StandardCharsets.UTF_8);

            JSONObject respJson = new JSONObject(response);
            int errcode = respJson.optInt("errcode", -1);
            String errmsg = respJson.optString("errmsg", response);
            if (errcode == 0) {
                log.info("企业微信消息推送成功: {}", response);
                return new SendResult(true, 0, "企业微信群消息已送达（errcode=0）");
            } else {
                log.warn("企业微信接口返回异常: errcode={}, errmsg={}", errcode, errmsg);
                return new SendResult(false, errcode, "企业微信返回错误(" + errcode + "): " + errmsg);
            }
        } catch (Exception e) {
            log.error("企业微信消息推送失败: {}", e.getMessage());
            return new SendResult(false, -1, "请求企业微信 Webhook 失败: " + e.getMessage());
        }
    }
}
