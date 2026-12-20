package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostVersionImage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PostVersionImageRepository extends JpaRepository<PostVersionImage, String> {
    void deleteAllByPostVersionId(String postVersionId);

    @Query("select i from PostVersionImage i join fetch i.postVersion v join fetch v.post p "
            + "where p.author.id = :ownerId and p.publishedVersion = v "
            + "and locate(:uploadId, i.imageUrl) > 0")
    List<PostVersionImage> findPublishedImageCandidates(@Param("ownerId") String ownerId,
                                                        @Param("uploadId") String uploadId);
}
