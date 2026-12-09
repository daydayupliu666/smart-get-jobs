package com.getjobs.application.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.getjobs.application.entity.ResumeProfileEntity;
import com.getjobs.application.mapper.ResumeProfileMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import javax.sql.DataSource;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.sql.Connection;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * 多方向简历资产库服务：
 * - 支持上传 PDF 与 PNG/JPG/GIF
 * - PDF 上传时使用 Apache PDFBox 自动提取全文 + 200DPI 纵向拼接为 1 张高清长图，供 BOSS 聊天窗直发
 * - 自动兼容迁移旧版单图简历（data/boss/resume/resume.*）
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class ResumeProfileService {

    public static final long MAX_FILE_SIZE = 15L * 1024 * 1024;
    private static final int MAX_RENDER_PAGES = 4;
    private static final float PDF_RENDER_DPI = 180f;
    private static final int MAX_EXTRACTED_CHARS = 5000;

    public static final List<String> PRESET_DIRECTIONS = List.of(
            "AI 应用开发",
            "Python 后端开发",
            "AI Agent 开发",
            "计算机视觉应用"
    );

    private final ResumeProfileMapper resumeProfileMapper;
    private final BossResumeImageService legacyResumeImageService;
    private final DataSource dataSource;

    private final Path storageRoot = Paths.get(System.getProperty("user.dir"), "data", "boss", "resumes")
            .toAbsolutePath()
            .normalize();

    @PostConstruct
    public void init() {
        ensureTable();
        migrateLegacyResumeIfEmpty();
    }

    private void ensureTable() {
        String ddl = """
                CREATE TABLE IF NOT EXISTS resume_profile (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    direction TEXT NOT NULL,
                    tags TEXT,
                    file_type TEXT NOT NULL,
                    original_file_name TEXT,
                    original_path TEXT,
                    render_image_path TEXT,
                    page_count INTEGER DEFAULT 1,
                    file_size INTEGER DEFAULT 0,
                    extracted_text TEXT,
                    highlights TEXT,
                    is_default INTEGER DEFAULT 0,
                    enabled INTEGER DEFAULT 1,
                    sort_order INTEGER DEFAULT 0,
                    created_at TEXT,
                    updated_at TEXT
                )
                """;
        try (Connection conn = dataSource.getConnection(); Statement stmt = conn.createStatement()) {
            stmt.execute(ddl);
        } catch (Exception e) {
            log.error("初始化 resume_profile 表失败", e);
        }
    }

    private void migrateLegacyResumeIfEmpty() {
        try {
            Long count = resumeProfileMapper.selectCount(null);
            if (count != null && count > 0) return;

            Optional<BossResumeImageService.ResumeImageInfo> legacy = legacyResumeImageService.getCurrentImage();
            if (legacy.isEmpty()) return;

            BossResumeImageService.ResumeImageInfo info = legacy.get();
            String folderName = "legacy-" + UUID.randomUUID().toString().substring(0, 8);
            Path targetDir = storageRoot.resolve(folderName);
            Files.createDirectories(targetDir);
            Path copied = targetDir.resolve(info.fileName());
            Files.copy(info.path(), copied, StandardCopyOption.REPLACE_EXISTING);

            LocalDateTime now = LocalDateTime.now();
            ResumeProfileEntity entity = new ResumeProfileEntity();
            entity.setName("默认通用简历（自动迁移）");
            entity.setDirection("AI 应用开发");
            entity.setTags("AI应用,Python,大模型");
            entity.setFileType("image");
            entity.setOriginalFileName(info.fileName());
            entity.setOriginalPath(copied.toString());
            entity.setRenderImagePath(copied.toString());
            entity.setPageCount(1);
            entity.setFileSize(info.size());
            entity.setExtractedText("");
            entity.setHighlights("");
            entity.setIsDefault(1);
            entity.setEnabled(1);
            entity.setSortOrder(0);
            entity.setCreatedAt(now);
            entity.setUpdatedAt(now);
            resumeProfileMapper.insert(entity);
            log.info("已将旧版图片简历自动迁移至多简历库，id={}, file={}", entity.getId(), info.fileName());
        } catch (Exception e) {
            log.warn("自动迁移旧版图片简历失败（不影响正常启动）：{}", e.getMessage());
        }
    }

    public List<ResumeProfileEntity> listAll() {
        return resumeProfileMapper.selectList(
                new LambdaQueryWrapper<ResumeProfileEntity>()
                        .orderByDesc(ResumeProfileEntity::getIsDefault)
                        .orderByAsc(ResumeProfileEntity::getSortOrder)
                        .orderByAsc(ResumeProfileEntity::getId)
        );
    }

    public List<ResumeProfileEntity> listEnabled() {
        return resumeProfileMapper.selectList(
                new LambdaQueryWrapper<ResumeProfileEntity>()
                        .eq(ResumeProfileEntity::getEnabled, 1)
                        .orderByDesc(ResumeProfileEntity::getIsDefault)
                        .orderByAsc(ResumeProfileEntity::getSortOrder)
                        .orderByAsc(ResumeProfileEntity::getId)
        );
    }

    public Optional<ResumeProfileEntity> getById(Long id) {
        if (id == null) return Optional.empty();
        return Optional.ofNullable(resumeProfileMapper.selectById(id));
    }

    public Optional<ResumeProfileEntity> getDefaultOrFirstEnabled() {
        List<ResumeProfileEntity> enabled = listEnabled();
        if (enabled.isEmpty()) return Optional.empty();
        return enabled.stream()
                .filter(r -> Integer.valueOf(1).equals(r.getIsDefault()))
                .findFirst()
                .or(() -> Optional.of(enabled.get(0)));
    }

    public synchronized ResumeProfileEntity upload(
            MultipartFile file,
            String name,
            String direction,
            String tags,
            String highlights,
            Boolean isDefault
    ) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("请选择要上传的 PDF 或图片简历");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new IllegalArgumentException("简历文件大小不能超过 15MB");
        }

        String originalName = file.getOriginalFilename() == null ? "resume" : file.getOriginalFilename().trim();
        String safeDirName = direction == null || direction.isBlank() ? "AI 应用开发" : direction.trim();
        String safeDisplayName = (name == null || name.isBlank())
                ? stripExtension(originalName)
                : name.trim();

        String folderId = "r-" + UUID.randomUUID().toString().substring(0, 12);
        Path dir = storageRoot.resolve(folderId);
        Files.createDirectories(dir);

        Path tempFile = dir.resolve("upload.tmp");
        try {
            file.transferTo(tempFile);
            boolean isPdf = looksLikePdf(tempFile, originalName, file.getContentType());

            String fileType;
            Path originalPath;
            Path renderImagePath;
            int pageCount;
            String extractedText = "";

            if (isPdf) {
                fileType = "pdf";
                originalPath = dir.resolve("original.pdf");
                Files.move(tempFile, originalPath, StandardCopyOption.REPLACE_EXISTING);

                PdfProcessResult pdfRes = processPdf(originalPath, dir.resolve("render.png"));
                renderImagePath = pdfRes.renderImagePath();
                pageCount = pdfRes.pageCount();
                extractedText = pdfRes.extractedText();
            } else {
                String ext = detectImageExtension(tempFile);
                fileType = "image";
                originalPath = dir.resolve("original." + ext);
                Files.move(tempFile, originalPath, StandardCopyOption.REPLACE_EXISTING);
                renderImagePath = originalPath;
                pageCount = 1;
            }

            List<ResumeProfileEntity> existing = listAll();
            boolean makeDefault = Boolean.TRUE.equals(isDefault) || existing.isEmpty();
            if (makeDefault) {
                clearDefaultFlag();
            }

            String effectiveHighlights = (highlights != null && !highlights.isBlank())
                    ? highlights.trim()
                    : buildAutoHighlights(extractedText, safeDirName);

            LocalDateTime now = LocalDateTime.now();
            ResumeProfileEntity entity = new ResumeProfileEntity();
            entity.setName(safeDisplayName);
            entity.setDirection(safeDirName);
            entity.setTags(tags == null ? "" : tags.trim());
            entity.setFileType(fileType);
            entity.setOriginalFileName(originalName);
            entity.setOriginalPath(originalPath.toString());
            entity.setRenderImagePath(renderImagePath.toString());
            entity.setPageCount(pageCount);
            entity.setFileSize(Files.size(originalPath));
            entity.setExtractedText(extractedText);
            entity.setHighlights(effectiveHighlights);
            entity.setIsDefault(makeDefault ? 1 : 0);
            entity.setEnabled(1);
            entity.setSortOrder(existing.size());
            entity.setCreatedAt(now);
            entity.setUpdatedAt(now);

            resumeProfileMapper.insert(entity);
            log.info("上传简历成功: id={}, name={}, direction={}, type={}, pages={}, extractedChars={}",
                    entity.getId(), entity.getName(), entity.getDirection(), fileType, pageCount, extractedText.length());
            return entity;
        } catch (IOException | RuntimeException e) {
            deleteDirectoryQuietly(dir);
            throw e;
        } finally {
            Files.deleteIfExists(tempFile);
        }
    }

    public synchronized ResumeProfileEntity updateMeta(
            Long id,
            String name,
            String direction,
            String tags,
            String highlights,
            Boolean enabled,
            Boolean isDefault
    ) {
        ResumeProfileEntity entity = resumeProfileMapper.selectById(id);
        if (entity == null) {
            throw new IllegalArgumentException("未找到指定的简历记录: " + id);
        }
        if (name != null && !name.isBlank()) entity.setName(name.trim());
        if (direction != null && !direction.isBlank()) entity.setDirection(direction.trim());
        if (tags != null) entity.setTags(tags.trim());
        if (highlights != null) entity.setHighlights(highlights.trim());
        if (enabled != null) entity.setEnabled(enabled ? 1 : 0);
        if (Boolean.TRUE.equals(isDefault)) {
            clearDefaultFlag();
            entity.setIsDefault(1);
            entity.setEnabled(1);
        } else if (Boolean.FALSE.equals(isDefault)) {
            entity.setIsDefault(0);
        }
        entity.setUpdatedAt(LocalDateTime.now());
        resumeProfileMapper.updateById(entity);
        return entity;
    }

    public synchronized boolean delete(Long id) {
        ResumeProfileEntity entity = resumeProfileMapper.selectById(id);
        if (entity == null) return false;

        boolean wasDefault = Integer.valueOf(1).equals(entity.getIsDefault());
        resumeProfileMapper.deleteById(id);

        if (entity.getOriginalPath() != null) {
            Path parent = Paths.get(entity.getOriginalPath()).getParent();
            if (parent != null && parent.startsWith(storageRoot)) {
                deleteDirectoryQuietly(parent);
            }
        }

        if (wasDefault) {
            List<ResumeProfileEntity> remaining = listEnabled();
            if (!remaining.isEmpty()) {
                ResumeProfileEntity next = remaining.get(0);
                next.setIsDefault(1);
                next.setUpdatedAt(LocalDateTime.now());
                resumeProfileMapper.updateById(next);
            }
        }
        return true;
    }

    public Optional<Path> resolveRenderImagePath(Long resumeId) {
        Optional<ResumeProfileEntity> opt = resumeId != null ? getById(resumeId) : getDefaultOrFirstEnabled();
        if (opt.isPresent() && opt.get().getRenderImagePath() != null) {
            Path p = Paths.get(opt.get().getRenderImagePath());
            if (Files.isRegularFile(p) && Files.isReadable(p)) {
                return Optional.of(p);
            }
        }
        // 回退至旧版单图路径
        return legacyResumeImageService.getCurrentImagePath();
    }

    public Optional<Path> resolveOriginalPath(Long resumeId) {
        return getById(resumeId)
                .map(ResumeProfileEntity::getOriginalPath)
                .map(Paths::get)
                .filter(p -> Files.isRegularFile(p) && Files.isReadable(p));
    }

    public Map<String, Object> toDto(ResumeProfileEntity e) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", e.getId());
        m.put("name", e.getName());
        m.put("direction", e.getDirection());
        m.put("tags", e.getTags() == null ? "" : e.getTags());
        m.put("fileType", e.getFileType());
        m.put("originalFileName", e.getOriginalFileName());
        m.put("pageCount", e.getPageCount() == null ? 1 : e.getPageCount());
        m.put("fileSize", e.getFileSize() == null ? 0L : e.getFileSize());
        m.put("extractedText", e.getExtractedText() == null ? "" : e.getExtractedText());
        m.put("highlights", e.getHighlights() == null ? "" : e.getHighlights());
        m.put("isDefault", Integer.valueOf(1).equals(e.getIsDefault()));
        m.put("enabled", Integer.valueOf(1).equals(e.getEnabled()));
        m.put("previewUrl", "/api/resumes/" + e.getId() + "/preview");
        m.put("originalUrl", "/api/resumes/" + e.getId() + "/original");
        m.put("updatedAt", e.getUpdatedAt() == null ? null : e.getUpdatedAt().toString());
        return m;
    }

    private void clearDefaultFlag() {
        resumeProfileMapper.update(
                null,
                new LambdaUpdateWrapper<ResumeProfileEntity>().set(ResumeProfileEntity::getIsDefault, 0)
        );
    }

    private record PdfProcessResult(Path renderImagePath, int pageCount, String extractedText) {}

    /**
     * 使用 Apache PDFBox 提取 PDF 纯文本，并将多页纵向拼接为 1 张高清 PNG 长图
     */
    private PdfProcessResult processPdf(Path pdfPath, Path outputPngPath) throws IOException {
        try (PDDocument doc = Loader.loadPDF(pdfPath.toFile())) {
            int totalPages = doc.getNumberOfPages();
            if (totalPages <= 0) {
                throw new IllegalArgumentException("PDF 文件没有有效页面");
            }

            // 1. 提取全文
            PDFTextStripper stripper = new PDFTextStripper();
            String rawText = stripper.getText(doc);
            String cleaned = cleanExtractedText(rawText);

            // 2. 按 180 DPI 渲染并纵向拼接高清长图（最多拼接 4 页防超限）
            int pagesToRender = Math.min(totalPages, MAX_RENDER_PAGES);
            PDFRenderer renderer = new PDFRenderer(doc);
            List<BufferedImage> pageImages = new ArrayList<>(pagesToRender);
            int maxWidth = 0;
            int totalHeight = 0;
            int dividerHeight = 2;

            for (int i = 0; i < pagesToRender; i++) {
                BufferedImage img = renderer.renderImageWithDPI(i, PDF_RENDER_DPI, ImageType.RGB);
                pageImages.add(img);
                maxWidth = Math.max(maxWidth, img.getWidth());
                totalHeight += img.getHeight();
                if (i > 0) totalHeight += dividerHeight;
            }

            BufferedImage stitched = new BufferedImage(maxWidth, totalHeight, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = stitched.createGraphics();
            try {
                g.setColor(Color.WHITE);
                g.fillRect(0, 0, maxWidth, totalHeight);
                int y = 0;
                for (int i = 0; i < pageImages.size(); i++) {
                    BufferedImage pageImg = pageImages.get(i);
                    if (i > 0) {
                        g.setColor(new Color(230, 232, 236));
                        g.fillRect(0, y, maxWidth, dividerHeight);
                        y += dividerHeight;
                    }
                    int x = (maxWidth - pageImg.getWidth()) / 2;
                    g.drawImage(pageImg, x, y, null);
                    y += pageImg.getHeight();
                }
            } finally {
                g.dispose();
            }

            ImageIO.write(stitched, "png", outputPngPath.toFile());
            return new PdfProcessResult(outputPngPath, totalPages, cleaned);
        }
    }

    private String cleanExtractedText(String raw) {
        if (raw == null) return "";
        String normalized = raw.replace("\r\n", "\n")
                .replaceAll("[ \\t]+", " ")
                .replaceAll("\\n{3,}", "\n\n")
                .trim();
        if (normalized.length() > MAX_EXTRACTED_CHARS) {
            return normalized.substring(0, MAX_EXTRACTED_CHARS);
        }
        return normalized;
    }

    private String buildAutoHighlights(String extractedText, String direction) {
        if (extractedText == null || extractedText.isBlank()) {
            return "";
        }
        String compact = extractedText.replaceAll("\\s+", " ").trim();
        int maxLen = 650;
        if (compact.length() <= maxLen) return compact;
        return compact.substring(0, maxLen) + "…";
    }

    private boolean looksLikePdf(Path file, String fileName, String contentType) throws IOException {
        byte[] header = new byte[5];
        try (var in = Files.newInputStream(file)) {
            int n = in.read(header);
            if (n >= 4 && header[0] == '%' && header[1] == 'P' && header[2] == 'D' && header[3] == 'F') {
                return true;
            }
        }
        if (fileName != null && fileName.toLowerCase(Locale.ROOT).endsWith(".pdf")) {
            throw new IllegalArgumentException("文件扩展名为 PDF，但文件头不是有效的 PDF 文档");
        }
        if (contentType != null && contentType.toLowerCase(Locale.ROOT).contains("pdf")) {
            throw new IllegalArgumentException("无法解析 PDF 文档，请确认文件未加密或损坏");
        }
        return false;
    }

    private String detectImageExtension(Path image) throws IOException {
        try (ImageInputStream input = ImageIO.createImageInputStream(image.toFile())) {
            if (input == null) {
                throw new IllegalArgumentException("仅支持 PDF、PNG、JPG 或 GIF 格式简历");
            }
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw new IllegalArgumentException("文件不是有效的 PDF、PNG、JPG 或 GIF 简历");
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(input, true, true);
                if (reader.getWidth(0) <= 0 || reader.getHeight(0) <= 0) {
                    throw new IllegalArgumentException("图片尺寸无效");
                }
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                return switch (format) {
                    case "png" -> "png";
                    case "jpeg", "jpg" -> "jpg";
                    case "gif" -> "gif";
                    default -> throw new IllegalArgumentException("仅支持 PDF、PNG、JPG 或 GIF 格式");
                };
            } finally {
                reader.dispose();
            }
        }
    }

    private String stripExtension(String filename) {
        int dot = filename.lastIndexOf('.');
        return dot > 0 ? filename.substring(0, dot) : filename;
    }

    private void deleteDirectoryQuietly(Path dir) {
        if (dir == null || !Files.exists(dir)) return;
        try (var walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> {
                try {
                    Files.deleteIfExists(p);
                } catch (IOException ignored) {}
            });
        } catch (IOException ignored) {}
    }
}
