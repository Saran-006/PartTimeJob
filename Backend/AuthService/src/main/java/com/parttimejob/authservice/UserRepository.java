package com.parttimejob.authservice;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface UserRepository extends JpaRepository<User, String> {
    boolean existsByEmail(String email);
    java.util.Optional<User> findByEmail(String email);

    @Query("""
            select u from User u
            where u.status = 'ACTIVE'
              and lower(u.displayName) like lower(concat('%', :name, '%'))
            order by lower(u.displayName), u.id
            """)
    List<User> searchActiveByName(@Param("name") String name, Pageable pageable);
}
