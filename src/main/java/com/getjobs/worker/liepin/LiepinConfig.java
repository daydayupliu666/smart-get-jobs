package com.getjobs.worker.liepin;

import lombok.Data;

import java.util.List;

/**
 * @author loks666
 * 项目链接: <a href="https://github.com/loks666/get_jobs">https://github.com/loks666/get_jobs</a>
 */
@Data
public class LiepinConfig {
    /**
     * 搜索关键词列表
     */
    private List<String> keywords;

    /**
     * 城市编码（兼容旧字段，取多选列表首项）
     */
    private String cityCode;

    /**
     * 多选城市编码列表（空字符串表示全国/不限）
     */
    private List<String> cityCodes;

    /**
     * 薪资范围
     */
    private String salary;

    /**
     * 是否启用 AI 智能匹配拦截
     */
    private Boolean enableAi;

}
