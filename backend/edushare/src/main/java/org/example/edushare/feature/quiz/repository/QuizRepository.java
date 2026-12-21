package org.example.edushare.feature.quiz.repository;

import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizDifficulty;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface QuizRepository extends JpaRepository<Quiz, String> {

    @EntityGraph(attributePaths = {
            "creator",
            "creator.profile",
            "subject",
            "subject.faculty",
            "sourceDocument",
            "sourceDocument.publishedVersion",
            "sourceDocument.latestVersion"
    })
    @Query(value = """
            select q from Quiz q
            join q.subject s
            left join s.faculty f
            left join q.sourceDocument sd
            where q.status = :publishedStatus
              and q.visibility = :publicVisibility
              and (:search = '' or lower(q.title) like concat('%', :search, '%')
                   or lower(coalesce(q.description, '')) like concat('%', :search, '%')
                   or lower(s.name) like concat('%', :search, '%')
                   or lower(s.code) like concat('%', :search, '%'))
              and (:facultyId is null or f.id = :facultyId)
              and (:majorId is null or exists (
                   select m.id from Major m join m.subjects ms where ms.id = s.id and m.id = :majorId))
              and (:subjectId is null or s.id = :subjectId)
              and (:sourceDocumentId is null or sd.id = :sourceDocumentId)
              and (:difficulty is null or q.difficulty = :difficulty)
            """, countQuery = """
            select count(q) from Quiz q
            join q.subject s
            left join s.faculty f
            left join q.sourceDocument sd
            where q.status = :publishedStatus
              and q.visibility = :publicVisibility
              and (:search = '' or lower(q.title) like concat('%', :search, '%')
                   or lower(coalesce(q.description, '')) like concat('%', :search, '%')
                   or lower(s.name) like concat('%', :search, '%')
                   or lower(s.code) like concat('%', :search, '%'))
              and (:facultyId is null or f.id = :facultyId)
              and (:majorId is null or exists (
                   select m.id from Major m join m.subjects ms where ms.id = s.id and m.id = :majorId))
              and (:subjectId is null or s.id = :subjectId)
              and (:sourceDocumentId is null or sd.id = :sourceDocumentId)
              and (:difficulty is null or q.difficulty = :difficulty)
            """)
    Page<Quiz> browsePublished(
            @Param("publishedStatus") QuizStatus publishedStatus,
            @Param("publicVisibility") QuizVisibility publicVisibility,
            @Param("search") String search,
            @Param("facultyId") String facultyId,
            @Param("majorId") String majorId,
            @Param("subjectId") String subjectId,
            @Param("sourceDocumentId") String sourceDocumentId,
            @Param("difficulty") QuizDifficulty difficulty,
            Pageable pageable);

    @EntityGraph(attributePaths = {
            "creator",
            "creator.profile",
            "subject",
            "subject.faculty",
            "sourceDocument",
            "sourceDocument.publishedVersion",
            "sourceDocument.latestVersion"
    })
    @Query(value = """
            select q from Quiz q
            join q.subject s
            where q.creator.id = :creatorId
              and q.status <> :deletedStatus
              and (:status is null or q.status = :status)
              and (:search = '' or lower(q.title) like concat('%', :search, '%')
                   or lower(s.name) like concat('%', :search, '%')
                   or lower(s.code) like concat('%', :search, '%'))
            """, countQuery = """
            select count(q) from Quiz q
            join q.subject s
            where q.creator.id = :creatorId
              and q.status <> :deletedStatus
              and (:status is null or q.status = :status)
              and (:search = '' or lower(q.title) like concat('%', :search, '%')
                   or lower(s.name) like concat('%', :search, '%')
                   or lower(s.code) like concat('%', :search, '%'))
            """)
    Page<Quiz> findMine(
            @Param("creatorId") String creatorId,
            @Param("deletedStatus") QuizStatus deletedStatus,
            @Param("status") QuizStatus status,
            @Param("search") String search,
            Pageable pageable);

    @EntityGraph(attributePaths = {
            "creator",
            "creator.profile",
            "subject",
            "subject.faculty",
            "sourceDocument",
            "sourceDocument.publishedVersion",
            "sourceDocument.latestVersion"
    })
    @Query("select q from Quiz q where q.id = :id and q.status <> :deletedStatus")
    Optional<Quiz> findDetailedById(@Param("id") String id, @Param("deletedStatus") QuizStatus deletedStatus);

    @EntityGraph(attributePaths = {
            "creator",
            "creator.profile",
            "subject",
            "subject.faculty",
            "sourceDocument",
            "sourceDocument.publishedVersion",
            "sourceDocument.latestVersion"
    })
    @Query("""
            select q from Quiz q
            where q.creator.id = :creatorId
              and q.status = :publishedStatus
              and q.visibility = :publicVisibility
            order by coalesce(q.publishedAt, q.createdAt) desc
            """)
    Page<Quiz> findPublishedPublicByCreatorId(
            @Param("creatorId") String creatorId,
            @Param("publishedStatus") QuizStatus publishedStatus,
            @Param("publicVisibility") QuizVisibility publicVisibility,
            Pageable pageable);

    long countByCreatorIdAndStatusAndVisibility(
            String creatorId, QuizStatus status, QuizVisibility visibility);

    boolean existsBySubjectId(String subjectId);

    long countByStatus(QuizStatus status);

    long countByStatusNot(QuizStatus status);

    @EntityGraph(attributePaths = {
            "creator",
            "creator.profile",
            "subject",
            "subject.faculty",
            "hiddenBy",
            "hiddenBy.profile",
            "sourceDocument",
            "sourceDocument.publishedVersion",
            "sourceDocument.latestVersion"
    })
    @Query(value = """
            select q from Quiz q
            join q.creator c
            left join c.profile cp
            join q.subject s
            where q.status <> :deletedStatus
              and (:status is null or q.status = :status)
              and (:subjectId is null or s.id = :subjectId)
              and (:search is null
                   or lower(q.title) like lower(concat('%', :search, '%'))
                   or lower(coalesce(q.description, '')) like lower(concat('%', :search, '%'))
                   or lower(s.name) like lower(concat('%', :search, '%'))
                   or lower(s.code) like lower(concat('%', :search, '%'))
                   or lower(c.email) like lower(concat('%', :search, '%'))
                   or lower(coalesce(cp.fullName, '')) like lower(concat('%', :search, '%')))
            """, countQuery = """
            select count(q) from Quiz q
            join q.creator c
            left join c.profile cp
            join q.subject s
            where q.status <> :deletedStatus
              and (:status is null or q.status = :status)
              and (:subjectId is null or s.id = :subjectId)
              and (:search is null
                   or lower(q.title) like lower(concat('%', :search, '%'))
                   or lower(coalesce(q.description, '')) like lower(concat('%', :search, '%'))
                   or lower(s.name) like lower(concat('%', :search, '%'))
                   or lower(s.code) like lower(concat('%', :search, '%'))
                   or lower(c.email) like lower(concat('%', :search, '%'))
                   or lower(coalesce(cp.fullName, '')) like lower(concat('%', :search, '%')))
            """)
    Page<Quiz> searchForAdministration(
            @Param("deletedStatus") QuizStatus deletedStatus,
            @Param("search") String search,
            @Param("status") QuizStatus status,
            @Param("subjectId") String subjectId,
            Pageable pageable);
}
