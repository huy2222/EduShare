package org.example.edushare.feature.quiz.repository;

import org.example.edushare.feature.quiz.entity.QuizImageUpload;
import org.example.edushare.feature.quiz.entity.QuizImageUploadStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface QuizImageUploadRepository extends JpaRepository<QuizImageUpload, String> {
    Optional<QuizImageUpload> findByIdAndOwnerIdAndStatus(String id, String ownerId, QuizImageUploadStatus status);
}
