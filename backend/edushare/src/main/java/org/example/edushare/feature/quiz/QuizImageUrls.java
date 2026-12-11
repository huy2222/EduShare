package org.example.edushare.feature.quiz;

public final class QuizImageUrls {
    private QuizImageUrls() {}

    public static String forUpload(String uploadReference) {
        return uploadReference == null ? null : "/api/quizzes/images/" + uploadReference + "/preview";
    }
}
