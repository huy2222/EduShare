package org.example.edushare.feature.social.repository;

import org.example.edushare.feature.social.entity.Friendship;
import org.example.edushare.feature.social.entity.FriendshipStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface FriendshipRepository extends JpaRepository<Friendship, String> {

    Optional<Friendship> findByPairKey(String pairKey);

    @Query("""
            select f from Friendship f
            where (f.requester.id = :userId and f.addressee.id in :otherIds)
               or (f.addressee.id = :userId and f.requester.id in :otherIds)
            """)
    List<Friendship> findAllInvolvingPairWith(
            @Param("userId") String userId,
            @Param("otherIds") Collection<String> otherIds);

    @Query("""
            select case when f.requester.id = :userId then f.addressee.id else f.requester.id end
            from Friendship f
            where f.status = :status
              and (f.requester.id = :userId or f.addressee.id = :userId)
            """)
    List<String> findAcceptedFriendIds(
            @Param("userId") String userId,
            @Param("status") FriendshipStatus status);

    @Query("""
            select count(f) from Friendship f
            where f.status = :status
              and (f.requester.id = :userId or f.addressee.id = :userId)
            """)
    long countAcceptedByUserId(
            @Param("userId") String userId,
            @Param("status") FriendshipStatus status);

    long countByAddresseeIdAndStatus(String addresseeId, FriendshipStatus status);

    long countByRequesterIdAndStatus(String requesterId, FriendshipStatus status);

    @EntityGraph(attributePaths = {
            "requester", "requester.profile", "requester.profile.major", "requester.profile.major.faculty",
            "addressee", "addressee.profile", "addressee.profile.major", "addressee.profile.major.faculty"
    })
    @Query("""
            select f from Friendship f
            join f.requester r left join r.profile rp
            join f.addressee a left join a.profile ap
            where f.status = :status
              and (
                   (r.id = :userId and (:search = '' or lower(coalesce(ap.fullName, '')) like concat('%', :search, '%')
                        or lower(a.email) like concat('%', :search, '%')))
                or (a.id = :userId and (:search = '' or lower(coalesce(rp.fullName, '')) like concat('%', :search, '%')
                        or lower(r.email) like concat('%', :search, '%')))
              )
            order by f.acceptedAt desc, f.createdAt desc
            """)
    Page<Friendship> findAcceptedFriendships(
            @Param("userId") String userId,
            @Param("status") FriendshipStatus status,
            @Param("search") String search,
            Pageable pageable);

    @EntityGraph(attributePaths = {
            "requester", "requester.profile", "requester.profile.major", "requester.profile.major.faculty"
    })
    @Query("""
            select f from Friendship f
            where f.addressee.id = :addresseeId and f.status = :status
            order by f.createdAt desc
            """)
    Page<Friendship> findIncomingRequests(
            @Param("addresseeId") String addresseeId,
            @Param("status") FriendshipStatus status,
            Pageable pageable);

    @EntityGraph(attributePaths = {
            "addressee", "addressee.profile", "addressee.profile.major", "addressee.profile.major.faculty"
    })
    @Query("""
            select f from Friendship f
            where f.requester.id = :requesterId and f.status = :status
            order by f.createdAt desc
            """)
    Page<Friendship> findOutgoingRequests(
            @Param("requesterId") String requesterId,
            @Param("status") FriendshipStatus status,
            Pageable pageable);

    @Query("""
            select f.requester.id as requesterId, f.addressee.id as addresseeId
            from Friendship f
            where f.status = :status
              and ((f.requester.id in :candidateIds and f.addressee.id in :viewerFriendIds)
                   or (f.addressee.id in :candidateIds and f.requester.id in :viewerFriendIds))
            """)
    List<MutualEdge> findMutualEdges(
            @Param("status") FriendshipStatus status,
            @Param("candidateIds") Collection<String> candidateIds,
            @Param("viewerFriendIds") Collection<String> viewerFriendIds);

    interface MutualEdge {
        String getRequesterId();
        String getAddresseeId();
    }
}
