package org.example.edushare.feature.quiz.service;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.quiz.dto.response.QuizImportPreviewResponse;
import org.example.edushare.feature.quiz.dto.response.QuizImportPreviewResponse.ImportWarning;
import org.example.edushare.feature.quiz.dto.response.QuizImportPreviewResponse.ImportedOption;
import org.example.edushare.feature.quiz.dto.response.QuizImportPreviewResponse.ImportedQuestion;
import org.example.edushare.feature.quiz.entity.QuizQuestionType;
import org.example.edushare.feature.quiz.service.DocxTextExtractor.ExtractedDocument;
import org.example.edushare.feature.quiz.service.DocxTextExtractor.ExtractedLine;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class QuizDocxImportService {

    public static final long MAX_FILE_SIZE = 5L * 1024 * 1024;
    private static final int MAX_QUESTIONS = 100;
    private static final int MIN_CHOICE_OPTIONS = 2;
    private static final int MAX_CHOICE_OPTIONS = 6;
    private static final int MAX_TITLE_LENGTH = 200;
    private static final int MAX_DESCRIPTION_LENGTH = 2000;
    private static final int MAX_QUESTION_CONTENT_LENGTH = 5000;
    private static final int MAX_EXPLANATION_LENGTH = 5000;
    private static final int MAX_OPTION_CONTENT_LENGTH = 1000;
    private static final int MIN_POINTS = 1;
    private static final int MAX_POINTS = 100;
    private static final String TEMPLATE_CLASSPATH = "quiz/edushare-quiz-template.docx";

    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/octet-stream",
            "application/zip",
            "application/x-zip-compressed"
    );

    private static final Pattern TITLE_PATTERN = Pattern.compile(
            "^(?:tiêu\\s*đề|title)\\s*[:：]\\s*(.*)$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final Pattern DESCRIPTION_PATTERN = Pattern.compile(
            "^(?:mô\\s*tả|description)\\s*[:：]\\s*(.*)$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final Pattern QUESTION_START_PATTERN = Pattern.compile(
            "^(?:câu(?:\\s+hỏi)?|question|q)\\s*(\\d+)\\s*[:.)\\-]\\s*(.*)$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final Pattern OPTION_PATTERN = Pattern.compile(
            "^(\\*?)\\s*([A-Fa-f])\\s*(\\*?)\\s*[.)]\\s*(.*)$"
    );
    private static final Pattern ANSWER_PATTERN = Pattern.compile(
            "^(?:đáp\\s*án(?:\\s+đúng)?|answer)\\s*[:：]\\s*(.*)$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final Pattern EXPLANATION_PATTERN = Pattern.compile(
            "^(?:giải\\s*thích|explanation)\\s*[:：]\\s*(.*)$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final Pattern POINTS_PATTERN = Pattern.compile(
            "^(?:điểm|points?)\\s*[:：]\\s*(.*)$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final Pattern TYPE_PATTERN = Pattern.compile(
            "^(?:loại(?:\\s+câu\\s*hỏi)?|type)\\s*[:：]\\s*(.*)$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private final QuizSupport support;
    private final DocxTextExtractor extractor;

    @PreAuthorize("@adminAuthorization.hasUserRight('QUIZ_CREATE')")
    public QuizImportPreviewResponse parseUpload(MultipartFile file) {
        support.currentUser();
        byte[] bytes = validateAndReadFile(file);
        return parseBytes(bytes);
    }

    @PreAuthorize("@adminAuthorization.hasUserRight('QUIZ_CREATE')")
    public byte[] loadTemplateBytes() {
        support.currentUser();
        ClassPathResource resource = new ClassPathResource(TEMPLATE_CLASSPATH);
        try (InputStream stream = resource.getInputStream()) {
            return stream.readAllBytes();
        } catch (IOException exception) {
            throw new IllegalStateException("Không thể tải tệp Word mẫu cho quiz.", exception);
        }
    }

    QuizImportPreviewResponse parseBytes(byte[] bytes) {
        ExtractedDocument extracted = extractor.extract(bytes);
        List<ImportWarning> warnings = new ArrayList<>();
        if (extracted.hasTables()) {
            warnings.add(new ImportWarning(
                    "Tệp nguồn",
                    "Tệp Word có chứa bảng biểu. Nội dung trong bảng chưa được hỗ trợ tự động — vui lòng dùng định dạng đoạn văn theo tệp mẫu."
            ));
        }

        String suggestedTitle = null;
        StringBuilder descriptionBuilder = new StringBuilder();
        boolean collectingDescription = false;

        List<RawQuestion> rawQuestions = new ArrayList<>();
        RawQuestion current = null;
        QuestionSection section = QuestionSection.CONTENT;

        for (ExtractedLine extractedLine : extracted.lines()) {
            String line = normalizeLine(extractedLine.text());

            if (line.isEmpty()) {
                if (current != null && extractedLine.hasEmbeddedImage()) {
                    current.hasEmbeddedImage = true;
                }
                if (current == null) {
                    collectingDescription = false;
                }
                continue;
            }

            Matcher questionMatcher = QUESTION_START_PATTERN.matcher(line);
            if (questionMatcher.matches()) {
                collectingDescription = false;
                String label = "Câu " + questionMatcher.group(1);
                current = new RawQuestion(label);
                String firstLine = questionMatcher.group(2).trim();
                if (!firstLine.isEmpty()) {
                    current.contentLines.add(firstLine);
                }
                if (extractedLine.hasEmbeddedImage()) {
                    current.hasEmbeddedImage = true;
                }
                rawQuestions.add(current);
                section = QuestionSection.CONTENT;
                continue;
            }

            if (current == null) {
                Matcher titleMatcher = TITLE_PATTERN.matcher(line);
                if (titleMatcher.matches() && suggestedTitle == null) {
                    collectingDescription = false;
                    String candidate = titleMatcher.group(1).trim();
                    if (!candidate.isEmpty()) {
                        suggestedTitle = truncateWithWarning(
                                candidate, MAX_TITLE_LENGTH, "Tiêu đề", warnings);
                    }
                    continue;
                }
                Matcher descMatcher = DESCRIPTION_PATTERN.matcher(line);
                if (descMatcher.matches()) {
                    collectingDescription = true;
                    String candidate = descMatcher.group(1).trim();
                    if (!candidate.isEmpty()) {
                        if (!descriptionBuilder.isEmpty()) {
                            descriptionBuilder.append('\n');
                        }
                        descriptionBuilder.append(candidate);
                    }
                    continue;
                }
                if (collectingDescription) {
                    if (!descriptionBuilder.isEmpty()) {
                        descriptionBuilder.append('\n');
                    }
                    descriptionBuilder.append(line);
                }
                continue;
            }

            if (extractedLine.hasEmbeddedImage()) {
                current.hasEmbeddedImage = true;
            }

            Matcher answerMatcher = ANSWER_PATTERN.matcher(line);
            if (answerMatcher.matches()) {
                current.answerSpecs.add(answerMatcher.group(1).trim());
                section = QuestionSection.AFTER_OPTIONS;
                continue;
            }

            Matcher explanationMatcher = EXPLANATION_PATTERN.matcher(line);
            if (explanationMatcher.matches()) {
                String value = explanationMatcher.group(1).trim();
                if (!value.isEmpty()) {
                    current.explanationLines.add(value);
                }
                section = QuestionSection.EXPLANATION;
                continue;
            }

            Matcher pointsMatcher = POINTS_PATTERN.matcher(line);
            if (pointsMatcher.matches()) {
                current.pointsRaw = pointsMatcher.group(1).trim();
                section = QuestionSection.AFTER_OPTIONS;
                continue;
            }

            Matcher typeMatcher = TYPE_PATTERN.matcher(line);
            if (typeMatcher.matches()) {
                current.typeRaw = typeMatcher.group(1).trim();
                continue;
            }

            Matcher optionMatcher = OPTION_PATTERN.matcher(line);
            if (optionMatcher.matches() && section != QuestionSection.EXPLANATION) {
                boolean starred = !optionMatcher.group(1).isEmpty() || !optionMatcher.group(3).isEmpty();
                char letter = Character.toUpperCase(optionMatcher.group(2).charAt(0));
                String optText = optionMatcher.group(4).trim();
                current.rawOptions.add(new RawOption(letter, optText, starred));
                section = QuestionSection.OPTIONS;
                continue;
            }

            if (section == QuestionSection.EXPLANATION) {
                current.explanationLines.add(line);
            } else if (section == QuestionSection.OPTIONS && !current.rawOptions.isEmpty()) {
                RawOption last = current.rawOptions.get(current.rawOptions.size() - 1);
                last.content = last.content.isEmpty() ? line : last.content + "\n" + line;
            } else if (section == QuestionSection.CONTENT) {
                current.contentLines.add(line);
            }
        }

        if (rawQuestions.isEmpty()) {
            throw new AppException(ErrorCode.QUIZ_IMPORT_EMPTY_RESULT);
        }

        String suggestedDescription = null;
        if (!descriptionBuilder.isEmpty()) {
            suggestedDescription = truncateWithWarning(
                    descriptionBuilder.toString().trim(), MAX_DESCRIPTION_LENGTH, "Mô tả", warnings);
        }

        List<ImportedQuestion> validQuestions = new ArrayList<>();
        int skippedCount = 0;
        int truncatedOverLimit = 0;

        for (RawQuestion raw : rawQuestions) {
            ImportedQuestion converted = convertQuestion(raw, warnings);
            if (converted == null) {
                skippedCount++;
                continue;
            }
            if (validQuestions.size() >= MAX_QUESTIONS) {
                truncatedOverLimit++;
                skippedCount++;
                continue;
            }
            validQuestions.add(converted);
        }

        if (truncatedOverLimit > 0) {
            warnings.add(new ImportWarning(
                    "Giới hạn bộ quiz",
                    "Tệp có thêm " + truncatedOverLimit + " câu hợp lệ vượt giới hạn tối đa "
                            + MAX_QUESTIONS + " câu/bộ quiz và đã được bỏ qua."
            ));
        }

        return new QuizImportPreviewResponse(
                suggestedTitle,
                suggestedDescription,
                rawQuestions.size(),
                validQuestions.size(),
                skippedCount,
                validQuestions,
                warnings
        );
    }

    private byte[] validateAndReadFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
        }
        String originalName = file.getOriginalFilename();
        if (StringUtils.hasText(originalName)) {
            String lowerName = originalName.trim().toLowerCase(Locale.ROOT);
            if (lowerName.endsWith(".doc")) {
                throw new AppException(ErrorCode.QUIZ_IMPORT_LEGACY_DOC_UNSUPPORTED);
            }
            if (!lowerName.endsWith(".docx")) {
                throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
            }
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_TOO_LARGE);
        }
        String contentType = file.getContentType();
        if (StringUtils.hasText(contentType)
                && !ALLOWED_CONTENT_TYPES.contains(contentType.trim().toLowerCase(Locale.ROOT))) {
            throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
        }
        try {
            byte[] bytes = file.getBytes();
            if (bytes.length == 0) {
                throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
            }
            if (bytes.length > MAX_FILE_SIZE) {
                throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_TOO_LARGE);
            }
            return bytes;
        } catch (IOException exception) {
            throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
        }
    }

    private ImportedQuestion convertQuestion(RawQuestion raw, List<ImportWarning> warnings) {
        String content = String.join("\n", raw.contentLines).trim();
        if (content.isEmpty()) {
            warnings.add(new ImportWarning(raw.label, "Thiếu nội dung câu hỏi."));
            return null;
        }
        if (content.length() > MAX_QUESTION_CONTENT_LENGTH) {
            warnings.add(new ImportWarning(
                    raw.label,
                    "Nội dung câu hỏi vượt quá " + MAX_QUESTION_CONTENT_LENGTH + " ký tự."
            ));
            return null;
        }

        if (raw.rawOptions.size() < MIN_CHOICE_OPTIONS) {
            warnings.add(new ImportWarning(
                    raw.label,
                    "Cần ít nhất " + MIN_CHOICE_OPTIONS + " đáp án (A, B, ...)."
            ));
            return null;
        }
        if (raw.rawOptions.size() > MAX_CHOICE_OPTIONS) {
            warnings.add(new ImportWarning(
                    raw.label,
                    "Mỗi câu hỏi tối đa " + MAX_CHOICE_OPTIONS + " đáp án (A đến F)."
            ));
            return null;
        }

        Map<Character, RawOption> optionsByLetter = new LinkedHashMap<>();
        for (RawOption option : raw.rawOptions) {
            if (optionsByLetter.containsKey(option.letter)) {
                warnings.add(new ImportWarning(
                        raw.label,
                        "Bị trùng ký hiệu đáp án " + option.letter + "."
                ));
                return null;
            }
            String trimmedOption = option.content.trim();
            if (trimmedOption.isEmpty()) {
                warnings.add(new ImportWarning(
                        raw.label,
                        "Đáp án " + option.letter + " đang để trống."
                ));
                return null;
            }
            if (trimmedOption.length() > MAX_OPTION_CONTENT_LENGTH) {
                warnings.add(new ImportWarning(
                        raw.label,
                        "Đáp án " + option.letter + " vượt quá " + MAX_OPTION_CONTENT_LENGTH + " ký tự."
                ));
                return null;
            }
            option.content = trimmedOption;
            optionsByLetter.put(option.letter, option);
        }

        Set<Character> correctLetters = new LinkedHashSet<>();
        for (RawOption option : optionsByLetter.values()) {
            if (option.starred) {
                correctLetters.add(option.letter);
            }
        }

        for (String answerSpec : raw.answerSpecs) {
            if (!parseAnswerSpec(answerSpec, optionsByLetter, correctLetters, raw.label, warnings)) {
                return null;
            }
        }

        if (correctLetters.isEmpty()) {
            warnings.add(new ImportWarning(
                    raw.label,
                    "Chưa đánh dấu đáp án đúng (thiếu dòng \"Đáp án:\" hoặc dấu * trước đáp án)."
            ));
            return null;
        }

        QuizQuestionType questionType = resolveQuestionType(raw, optionsByLetter, correctLetters, warnings);
        if (questionType == null) {
            return null;
        }

        String explanation = raw.explanationLines.isEmpty()
                ? null
                : String.join("\n", raw.explanationLines).trim();
        if (explanation != null && explanation.isEmpty()) {
            explanation = null;
        }
        if (explanation != null && explanation.length() > MAX_EXPLANATION_LENGTH) {
            warnings.add(new ImportWarning(
                    raw.label,
                    "Giải thích vượt quá " + MAX_EXPLANATION_LENGTH + " ký tự."
            ));
            return null;
        }

        int points = parsePoints(raw.pointsRaw, raw.label, warnings);

        List<ImportedOption> options = new ArrayList<>();
        for (RawOption option : optionsByLetter.values()) {
            String optionContent = questionType == QuizQuestionType.TRUE_FALSE
                    ? normalizeTrueFalseLabel(option.content)
                    : option.content;
            options.add(new ImportedOption(optionContent, correctLetters.contains(option.letter)));
        }

        if (raw.hasEmbeddedImage) {
            warnings.add(new ImportWarning(
                    raw.label,
                    "Câu hỏi có ảnh nhúng trong Word chưa thể nhập tự động. Bạn có thể thêm ảnh trực tiếp trong trình soạn thảo."
            ));
        }

        return new ImportedQuestion(questionType, content, explanation, points, options);
    }

    private boolean parseAnswerSpec(
            String rawSpec,
            Map<Character, RawOption> optionsByLetter,
            Set<Character> correctLetters,
            String questionLabel,
            List<ImportWarning> warnings) {
        if (!StringUtils.hasText(rawSpec)) {
            return true;
        }
        String trimmed = rawSpec.trim();

        Character trueFalseMatch = matchTrueFalseAnswerText(trimmed, optionsByLetter);
        if (trueFalseMatch != null) {
            correctLetters.add(trueFalseMatch);
            return true;
        }

        String normalized = trimmed
                .replaceAll("(?i)\\b(?:và|and)\\b", ",")
                .replaceAll("[.;/|&]+", ",");
        String[] tokens = normalized.split("[,\\s]+");
        boolean foundAny = false;
        for (String token : tokens) {
            if (token.isEmpty()) {
                continue;
            }
            if (token.length() == 1) {
                char letter = Character.toUpperCase(token.charAt(0));
                if (letter >= 'A' && letter <= 'F') {
                    if (!optionsByLetter.containsKey(letter)) {
                        warnings.add(new ImportWarning(
                                questionLabel,
                                "Đáp án đúng \"" + letter + "\" không nằm trong các lựa chọn đã khai báo."
                        ));
                        return false;
                    }
                    correctLetters.add(letter);
                    foundAny = true;
                    continue;
                }
            }
            warnings.add(new ImportWarning(
                    questionLabel,
                    "Không hiểu giá trị đáp án \"" + rawSpec + "\". Hãy ghi ký hiệu đáp án như \"Đáp án: B\" hoặc \"Đáp án: A, C\"."
            ));
            return false;
        }

        if (!foundAny) {
            warnings.add(new ImportWarning(
                    questionLabel,
                    "Dòng \"Đáp án:\" chưa chứa ký hiệu đáp án hợp lệ."
            ));
            return false;
        }
        return true;
    }

    private Character matchTrueFalseAnswerText(String answerText, Map<Character, RawOption> optionsByLetter) {
        Boolean target = parseTrueFalseBoolean(answerText);
        if (target == null) {
            return null;
        }
        for (RawOption option : optionsByLetter.values()) {
            Boolean optionBool = parseTrueFalseBoolean(option.content);
            if (target.equals(optionBool)) {
                return option.letter;
            }
        }
        return null;
    }

    private QuizQuestionType resolveQuestionType(
            RawQuestion raw,
            Map<Character, RawOption> optionsByLetter,
            Set<Character> correctLetters,
            List<ImportWarning> warnings) {
        if (StringUtils.hasText(raw.typeRaw)) {
            QuizQuestionType explicit = parseExplicitType(raw.typeRaw);
            if (explicit == null) {
                warnings.add(new ImportWarning(
                        raw.label,
                        "Loại câu hỏi \"" + raw.typeRaw + "\" không hợp lệ (hỗ trợ: Một đáp án, Nhiều đáp án, Đúng/Sai)."
                ));
                return null;
            }
            if (explicit == QuizQuestionType.TRUE_FALSE
                    && (optionsByLetter.size() != 2 || correctLetters.size() != 1)) {
                warnings.add(new ImportWarning(
                        raw.label,
                        "Câu Đúng/Sai cần đúng 2 lựa chọn và 1 đáp án đúng."
                ));
                return null;
            }
            if (explicit == QuizQuestionType.SINGLE_CHOICE && correctLetters.size() != 1) {
                warnings.add(new ImportWarning(
                        raw.label,
                        "Câu một đáp án đúng chỉ được chọn đúng 1 đáp án."
                ));
                return null;
            }
            return explicit;
        }

        if (optionsByLetter.size() == 2 && correctLetters.size() == 1 && isTrueFalseOptionPair(optionsByLetter)) {
            return QuizQuestionType.TRUE_FALSE;
        }
        if (correctLetters.size() > 1) {
            return QuizQuestionType.MULTIPLE_CHOICE;
        }
        return QuizQuestionType.SINGLE_CHOICE;
    }

    private QuizQuestionType parseExplicitType(String value) {
        String normalized = value.trim().toLowerCase(Locale.ROOT);
        if (normalized.equals("single_choice") || normalized.equals("single")
                || normalized.contains("một đáp án") || normalized.contains("1 đáp án")) {
            return QuizQuestionType.SINGLE_CHOICE;
        }
        if (normalized.equals("multiple_choice") || normalized.equals("multiple")
                || normalized.contains("nhiều đáp án")) {
            return QuizQuestionType.MULTIPLE_CHOICE;
        }
        if (normalized.equals("true_false") || normalized.equals("true/false")
                || normalized.contains("đúng/sai") || normalized.contains("đúng - sai")
                || normalized.contains("đúng sai")) {
            return QuizQuestionType.TRUE_FALSE;
        }
        return null;
    }

    private boolean isTrueFalseOptionPair(Map<Character, RawOption> optionsByLetter) {
        if (optionsByLetter.size() != 2) {
            return false;
        }
        List<RawOption> list = new ArrayList<>(optionsByLetter.values());
        Boolean first = parseTrueFalseBoolean(list.get(0).content);
        Boolean second = parseTrueFalseBoolean(list.get(1).content);
        return first != null && second != null && !first.equals(second);
    }

    private Boolean parseTrueFalseBoolean(String value) {
        if (value == null) {
            return null;
        }
        String normalized = value.trim().toLowerCase(Locale.ROOT);
        if (normalized.equals("đúng") || normalized.equals("true")) {
            return Boolean.TRUE;
        }
        if (normalized.equals("sai") || normalized.equals("false")) {
            return Boolean.FALSE;
        }
        return null;
    }

    private String normalizeTrueFalseLabel(String value) {
        Boolean parsed = parseTrueFalseBoolean(value);
        if (Boolean.TRUE.equals(parsed)) {
            return "Đúng";
        }
        if (Boolean.FALSE.equals(parsed)) {
            return "Sai";
        }
        return value;
    }

    private int parsePoints(String pointsRaw, String questionLabel, List<ImportWarning> warnings) {
        if (!StringUtils.hasText(pointsRaw)) {
            return 1;
        }
        try {
            int parsed = Integer.parseInt(pointsRaw.trim());
            if (parsed >= MIN_POINTS && parsed <= MAX_POINTS) {
                return parsed;
            }
        } catch (NumberFormatException ignored) {
            // Handled below with a clear warning.
        }
        warnings.add(new ImportWarning(
                questionLabel,
                "Giá trị điểm \"" + pointsRaw + "\" không hợp lệ (cần số nguyên từ 1 đến 100). Đã đặt mặc định 1 điểm."
        ));
        return 1;
    }

    private String truncateWithWarning(String value, int maxLength, String fieldLabel, List<ImportWarning> warnings) {
        if (value.length() <= maxLength) {
            return value;
        }
        warnings.add(new ImportWarning(
                fieldLabel,
                fieldLabel + " trong tệp vượt quá " + maxLength + " ký tự và đã được rút gọn."
        ));
        return value.substring(0, maxLength);
    }

    private String normalizeLine(String raw) {
        if (raw == null) {
            return "";
        }
        return raw.replace("\uFEFF", "").replace('\u00A0', ' ').trim();
    }

    private enum QuestionSection {
        CONTENT,
        OPTIONS,
        AFTER_OPTIONS,
        EXPLANATION
    }

    private static final class RawQuestion {
        private final String label;
        private final List<String> contentLines = new ArrayList<>();
        private final List<RawOption> rawOptions = new ArrayList<>();
        private final List<String> answerSpecs = new ArrayList<>();
        private final List<String> explanationLines = new ArrayList<>();
        private String pointsRaw;
        private String typeRaw;
        private boolean hasEmbeddedImage;

        private RawQuestion(String label) {
            this.label = label;
        }
    }

    private static final class RawOption {
        private final char letter;
        private String content;
        private final boolean starred;

        private RawOption(char letter, String content, boolean starred) {
            this.letter = letter;
            this.content = content;
            this.starred = starred;
        }
    }
}
