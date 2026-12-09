package com.getjobs.application.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 多方向简历资产实体（支持 PDF 与图片上传，PDF 自动提取文本并拼接高清长图）
 */
@Data
@TableName("resume_profile")
public class ResumeProfileEntity {

    @TableId(value = "id", type = IdType.AUTO)
    private Long id;

    /** 展示名称，例如：AI Agent 开发实习简历 */
    @TableField("name")
    private String name;

    /** 所属投递方向，例如：AI 应用开发 / Python 后端开发 / AI Agent 开发 / 计算机视觉应用 */
    @TableField("direction")
    private String direction;

    /** 关键词标签（逗号分隔），辅助路由识别 */
    @TableField("tags")
    private String tags;

    /** 原始文件类型：pdf / image */
    @TableField("file_type")
    private String fileType;

    /** 原始文件名 */
    @TableField("original_file_name")
    private String originalFileName;

    /** 原始文件磁盘路径 */
    @TableField("original_path")
    private String originalPath;

    /** 用于聊天窗发送的高清渲染图路径（PDF 为 200DPI 纵向拼接长图；图片为原图） */
    @TableField("render_image_path")
    private String renderImagePath;

    /** PDF 页数（图片为 1） */
    @TableField("page_count")
    private Integer pageCount;

    /** 原始文件字节大小 */
    @TableField("file_size")
    private Long fileSize;

    /** PDF 自动提取的纯文本全文（用于 AI 路由理解简历细节） */
    @TableField("extracted_text")
    private String extractedText;

    /** 用户可精修的核心经历亮点（为空时自动使用 extractedText 摘要） */
    @TableField("highlights")
    private String highlights;

    /** 是否默认兜底简历：1=是 0=否 */
    @TableField("is_default")
    private Integer isDefault;

    /** 是否参与 AI 智能路由：1=启用 0=停用 */
    @TableField("enabled")
    private Integer enabled;

    @TableField("sort_order")
    private Integer sortOrder;

    @TableField("created_at")
    private LocalDateTime createdAt;

    @TableField("updated_at")
    private LocalDateTime updatedAt;
}
