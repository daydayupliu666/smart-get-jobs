package com.getjobs.application.controller;

import com.getjobs.application.entity.ResumeProfileEntity;
import com.getjobs.application.service.AiService;
import com.getjobs.application.service.ResumeProfileService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 多方向简历库管理接口（支持 PDF 自动解析/长图渲染 + 图片上传 + 智能路由配置）
 */
@RestController
@RequestMapping("/api/resumes")
@CrossOrigin(origins = "*")
@Slf4j
@RequiredArgsConstructor
public class ResumeProfileController {

    private final ResumeProfileService resumeProfileService;
    private final AiService aiService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> listResumes() {
        List<Map<String, Object>> items = resumeProfileService.listAll()
                .stream()
                .map(resumeProfileService::toDto)
                .toList();
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("success", true);
        resp.put("items", items);
        resp.put("directions", ResumeProfileService.PRESET_DIRECTIONS);
        resp.put("minMatchScore", aiService.getMinMatchScore());
        return ResponseEntity.ok(resp);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> uploadResume(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "name", required = false) String name,
            @RequestParam(value = "direction", required = false) String direction,
            @RequestParam(value = "tags", required = false) String tags,
            @RequestParam(value = "highlights", required = false) String highlights,
            @RequestParam(value = "isDefault", required = false) Boolean isDefault
    ) {
        try {
            ResumeProfileEntity saved = resumeProfileService.upload(file, name, direction, tags, highlights, isDefault);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "message", "pdf".equals(saved.getFileType())
                            ? "PDF 简历上传成功，已自动提取要点并渲染高清长图"
                            : "图片简历上传成功",
                    "item", resumeProfileService.toDto(saved)
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", e.getMessage()));
        } catch (Exception e) {
            log.error("上传简历失败", e);
            return ResponseEntity.internalServerError().body(Map.of("success", false, "message", "上传失败: " + e.getMessage()));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<Map<String, Object>> updateResume(
            @PathVariable("id") Long id,
            @RequestBody Map<String, Object> body
    ) {
        try {
            String name = body.get("name") != null ? String.valueOf(body.get("name")) : null;
            String direction = body.get("direction") != null ? String.valueOf(body.get("direction")) : null;
            String tags = body.get("tags") != null ? String.valueOf(body.get("tags")) : null;
            String highlights = body.get("highlights") != null ? String.valueOf(body.get("highlights")) : null;
            Boolean enabled = body.get("enabled") instanceof Boolean b ? b : null;
            Boolean isDefault = body.get("isDefault") instanceof Boolean b ? b : null;

            ResumeProfileEntity updated = resumeProfileService.updateMeta(
                    id, name, direction, tags, highlights, enabled, isDefault);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "message", "简历信息已更新",
                    "item", resumeProfileService.toDto(updated)
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", e.getMessage()));
        } catch (Exception e) {
            log.error("更新简历失败", e);
            return ResponseEntity.internalServerError().body(Map.of("success", false, "message", e.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteResume(@PathVariable("id") Long id) {
        boolean ok = resumeProfileService.delete(id);
        return ResponseEntity.ok(Map.of(
                "success", ok,
                "message", ok ? "简历已删除" : "简历不存在"
        ));
    }

    @PutMapping("/settings")
    public ResponseEntity<Map<String, Object>> updateRoutingSettings(@RequestBody Map<String, Object> body) {
        Object raw = body.get("minMatchScore");
        if (raw == null) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", "缺少 minMatchScore 参数"));
        }
        int score;
        try {
            score = Integer.parseInt(String.valueOf(raw).trim());
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", "minMatchScore 必须为数字"));
        }
        int saved = aiService.saveMinMatchScore(score);
        return ResponseEntity.ok(Map.of(
                "success", true,
                "minMatchScore", saved,
                "message", "AI 智能匹配阈值已更新为 " + saved + " 分"
        ));
    }

    @GetMapping("/{id}/preview")
    public ResponseEntity<Resource> previewImage(@PathVariable("id") Long id) {
        return resumeProfileService.resolveRenderImagePath(id)
                .map(path -> buildFileResponse(path, false))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}/original")
    public ResponseEntity<Resource> originalFile(@PathVariable("id") Long id) {
        return resumeProfileService.resolveOriginalPath(id)
                .map(path -> buildFileResponse(path, true))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private ResponseEntity<Resource> buildFileResponse(Path path, boolean allowPdf) {
        String name = path.getFileName().toString().toLowerCase(Locale.ROOT);
        MediaType mt = MediaType.IMAGE_PNG;
        if (allowPdf && name.endsWith(".pdf")) {
            mt = MediaType.APPLICATION_PDF;
        } else if (name.endsWith(".jpg") || name.endsWith(".jpeg")) {
            mt = MediaType.IMAGE_JPEG;
        } else if (name.endsWith(".gif")) {
            mt = MediaType.IMAGE_GIF;
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(mt)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + path.getFileName() + "\"")
                .body(new FileSystemResource(path));
    }
}
