package com.parttimejob.authservice;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.data.domain.PageRequest;

import java.util.Locale;
import java.util.Map;
import java.util.HashMap;
import java.util.List;
import java.util.ArrayList;
import java.util.Optional;
import java.util.UUID;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;

@Service
public class AuthService {
    private final UserRepository userRepository;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final SecretKey jwtKey;
    private final long accessTokenSeconds = 86_400;

    public AuthService(
            UserRepository userRepository,
            @Value("${app.jwt.secret}") String jwtSecret
    ) {
        this.userRepository = userRepository;
        this.jwtKey = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
    }

    public boolean register(RegisterRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmail(email)) {
            return false;
        }
        User user = new User();
        user.setId("user-" + UUID.randomUUID());
        user.setDisplayName(request.displayName().trim());
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setBio("");
        user.setSkills(new ArrayList<>());
        user.setProfileComplete(false);
        user.setStatus("ACTIVE");
        userRepository.save(user);
        return true;
    }

    public Optional<User> findByCredentials(LoginRequest request) {
        return userRepository.findByEmail(request.email().trim().toLowerCase(Locale.ROOT))
                .filter(user -> "ACTIVE".equals(user.getStatus()))
                .filter(user -> passwordEncoder.matches(request.password(), user.getPasswordHash()));
    }

    public Optional<User> findByEmail(String email) {
        return userRepository.findByEmail(email.trim().toLowerCase(Locale.ROOT));
    }

    public Optional<User> findById(String id) {
        return userRepository.findById(id);
    }

    public User updateProfile(User user, UpdateProfileRequest request) {
        if (request.displayName() != null) user.setDisplayName(request.displayName().trim());
        if (request.phone() != null) user.setPhone(request.phone().trim());
        if (request.avatarUrl() != null) user.setAvatarUrl(request.avatarUrl().trim());
        if (request.bio() != null) user.setBio(request.bio().trim());
        if (request.headline() != null) user.setHeadline(request.headline().trim());
        if (request.location() != null) user.setLocation(request.location().trim());
        if (request.education() != null) user.setEducation(request.education().trim());
        if (request.institution() != null) user.setInstitution(request.institution().trim());
        if (request.experience() != null) user.setExperience(request.experience().trim());
        if (request.skills() != null) {
            user.setSkills(request.skills().stream()
                    .map(String::trim)
                    .filter(skill -> !skill.isBlank())
                    .distinct()
                    .limit(50)
                    .toList());
        }
        user.setProfileComplete(isProfileComplete(user));
        return userRepository.save(user);
    }

    private boolean isProfileComplete(User user) {
        return !user.getDisplayName().isBlank()
                && user.getHeadline() != null && !user.getHeadline().isBlank()
                && user.getLocation() != null && !user.getLocation().isBlank()
                && user.getSkills() != null && !user.getSkills().isEmpty();
    }

    public List<User> findByIds(List<String> ids) {
        if (ids == null || ids.isEmpty()) return List.of();
        return userRepository.findAllById(ids.stream().distinct().limit(100).toList());
    }

    public List<Map<String, Object>> searchActiveUsers(String name, int requestedLimit) {
        String query = name == null ? "" : name.trim();
        if (query.length() < 2) return List.of();
        query = query.substring(0, Math.min(query.length(), 100));
        int limit = Math.max(1, Math.min(requestedLimit, 50));
        return userRepository.searchActiveByName(query, PageRequest.of(0, limit)).stream()
                .map(this::publicDirectoryProfile)
                .toList();
    }

    public Map<String, Object> issueAuth(User user) {
        Instant now = Instant.now();
        String accessToken = Jwts.builder()
                .subject(user.getId())
                .id(UUID.randomUUID().toString())
                .claim("display_name", user.getDisplayName())
                .claim("email", user.getEmail())
                .claim("avatar_url", user.getAvatarUrl())
                .claim("bio", user.getBio())
                .claim("skills", user.getSkills())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(accessTokenSeconds)))
                .signWith(jwtKey)
                .compact();

        Map<String, Object> auth = new HashMap<>();
        auth.put("access_token", accessToken);
        auth.put("token_type", "Bearer");
        auth.put("expires_in", accessTokenSeconds);

        Map<String, Object> userData = publicProfile(user);
        userData.put("email", user.getEmail());
        userData.put("password_hash", null);

        Map<String, Object> data = new HashMap<>();
        data.put("user", userData);
        data.put("auth", auth);

        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("data", data);
        return response;
    }

    public Map<String, Object> publicProfile(User user) {
        Map<String, Object> profile = new HashMap<>();
        profile.put("id", user.getId());
        profile.put("display_name", user.getDisplayName());
        profile.put("phone", user.getPhone());
        profile.put("avatar_url", user.getAvatarUrl());
        profile.put("bio", user.getBio());
        profile.put("headline", user.getHeadline());
        profile.put("location", user.getLocation());
        profile.put("education", user.getEducation());
        profile.put("institution", user.getInstitution());
        profile.put("experience", user.getExperience());
        profile.put("skills", user.getSkills());
        profile.put("profile_complete", user.isProfileComplete());
        profile.put("status", user.getStatus());
        return profile;
    }

    public Map<String, Object> publicDirectoryProfile(User user) {
        Map<String, Object> profile = new HashMap<>();
        profile.put("id", user.getId());
        profile.put("display_name", user.getDisplayName());
        profile.put("avatar_url", user.getAvatarUrl());
        profile.put("bio", user.getBio());
        profile.put("headline", user.getHeadline());
        profile.put("location", user.getLocation());
        profile.put("education", user.getEducation());
        profile.put("institution", user.getInstitution());
        profile.put("experience", user.getExperience());
        profile.put("skills", user.getSkills());
        profile.put("profile_complete", user.isProfileComplete());
        return profile;
    }

    public Map<String, Object> publicProfileWithEmail(User user) {
        Map<String, Object> profile = publicProfile(user);
        profile.put("email", user.getEmail());
        return profile;
    }
}
