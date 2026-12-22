package org.example.edushare.feature.quiz.service;

import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.springframework.stereotype.Component;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;
import org.xml.sax.SAXException;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@Component
public class DocxTextExtractor {

    private static final int MAX_ZIP_ENTRIES = 500;
    private static final int MAX_XML_BYTES = 20 * 1024 * 1024;
    private static final long RATIO_CHECK_MIN_BYTES = 1024L * 1024L;
    private static final long MAX_INFLATE_RATIO = 100L;
    private static final int BUFFER_SIZE = 8192;

    public ExtractedDocument extract(byte[] docxBytes) {
        if (!hasZipSignature(docxBytes)) {
            throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
        }

        byte[] documentXml = readDocumentXml(docxBytes);
        Document xmlDoc = parseXmlSafely(documentXml);

        List<ExtractedLine> lines = new ArrayList<>();
        boolean hasTables = false;

        Element root = xmlDoc.getDocumentElement();
        if (root == null) {
            throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
        }

        Node body = findDirectChild(root, "body");
        if (body == null) {
            throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
        }

        NodeList children = body.getChildNodes();
        for (int i = 0; i < children.getLength(); i++) {
            Node child = children.item(i);
            if (child.getNodeType() != Node.ELEMENT_NODE) {
                continue;
            }
            String localName = localName(child);
            if ("p".equals(localName)) {
                extractParagraph(child, lines);
            } else if ("tbl".equals(localName)) {
                hasTables = true;
            }
        }

        return new ExtractedDocument(lines, hasTables);
    }

    private boolean hasZipSignature(byte[] bytes) {
        return bytes != null
                && bytes.length >= 4
                && bytes[0] == 'P'
                && bytes[1] == 'K'
                && bytes[2] == 0x03
                && bytes[3] == 0x04;
    }

    private byte[] readDocumentXml(byte[] docxBytes) {
        long compressedSize = Math.max(docxBytes.length, 1);
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(docxBytes))) {
            int entryCount = 0;
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                entryCount++;
                if (entryCount > MAX_ZIP_ENTRIES) {
                    throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
                }
                String normalized = normalizeEntryName(entry.getName());
                if ("word/document.xml".equals(normalized) && !entry.isDirectory()) {
                    return readEntryLimited(zip, compressedSize);
                }
            }
        } catch (AppException exception) {
            throw exception;
        } catch (IOException | IllegalArgumentException exception) {
            throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
        }
        throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
    }

    private byte[] readEntryLimited(ZipInputStream zip, long archiveBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[BUFFER_SIZE];
        int totalRead = 0;
        int bytesRead;
        while ((bytesRead = zip.read(buffer)) != -1) {
            totalRead += bytesRead;
            if (totalRead > MAX_XML_BYTES) {
                throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_TOO_LARGE);
            }
            if (totalRead >= RATIO_CHECK_MIN_BYTES && (totalRead / archiveBytes) > MAX_INFLATE_RATIO) {
                throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
            }
            out.write(buffer, 0, bytesRead);
        }
        return out.toByteArray();
    }

    private Document parseXmlSafely(byte[] xmlBytes) {
        try {
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setNamespaceAware(true);
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
            factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
            factory.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
            factory.setXIncludeAware(false);
            factory.setExpandEntityReferences(false);

            DocumentBuilder builder = factory.newDocumentBuilder();
            return builder.parse(new ByteArrayInputStream(xmlBytes));
        } catch (ParserConfigurationException | SAXException | IOException exception) {
            throw new AppException(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
        }
    }

    private void extractParagraph(Node paragraph, List<ExtractedLine> output) {
        ParagraphCollector collector = new ParagraphCollector();
        collectParagraphNodes(paragraph, collector);
        collector.flushTo(output);
    }

    private void collectParagraphNodes(Node node, ParagraphCollector collector) {
        NodeList children = node.getChildNodes();
        for (int i = 0; i < children.getLength(); i++) {
            Node child = children.item(i);
            if (child.getNodeType() != Node.ELEMENT_NODE) {
                continue;
            }
            String name = localName(child);
            switch (name) {
                case "del", "delText", "instrText", "pPr", "rPr", "fldChar" -> {
                    // Ignore formatting metadata, field instructions, and deleted tracked changes.
                }
                case "t" -> collector.appendText(child.getTextContent());
                case "tab" -> collector.appendText(" ");
                case "br", "cr" -> collector.breakLine();
                case "drawing", "pict" -> collector.markEmbeddedImage();
                default -> collectParagraphNodes(child, collector);
            }
        }
    }

    private Node findDirectChild(Node parent, String targetLocalName) {
        NodeList children = parent.getChildNodes();
        for (int i = 0; i < children.getLength(); i++) {
            Node child = children.item(i);
            if (child.getNodeType() == Node.ELEMENT_NODE && targetLocalName.equals(localName(child))) {
                return child;
            }
        }
        return null;
    }

    private String localName(Node node) {
        String local = node.getLocalName();
        if (local != null) {
            return local;
        }
        String raw = node.getNodeName();
        int colon = raw.indexOf(':');
        return colon >= 0 ? raw.substring(colon + 1) : raw;
    }

    private String normalizeEntryName(String name) {
        if (name == null) {
            return "";
        }
        String normalized = name.replace('\\', '/');
        while (normalized.startsWith("/")) {
            normalized = normalized.substring(1);
        }
        return normalized;
    }

    private static final class ParagraphCollector {
        private final List<ExtractedLine> segments = new ArrayList<>();
        private final StringBuilder current = new StringBuilder();
        private boolean hasImage;

        void appendText(String text) {
            if (text != null) {
                current.append(text);
            }
        }

        void markEmbeddedImage() {
            hasImage = true;
        }

        void breakLine() {
            segments.add(new ExtractedLine(current.toString(), hasImage));
            current.setLength(0);
            hasImage = false;
        }

        void flushTo(List<ExtractedLine> output) {
            segments.add(new ExtractedLine(current.toString(), hasImage));
            output.addAll(segments);
        }
    }

    public record ExtractedDocument(List<ExtractedLine> lines, boolean hasTables) {}

    public record ExtractedLine(String text, boolean hasEmbeddedImage) {}
}
