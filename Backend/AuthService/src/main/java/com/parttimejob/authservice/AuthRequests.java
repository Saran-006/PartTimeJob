package com.parttimejob.authservice;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import com.fasterxml.jackson.annotation.JsonAlias;

import java.util.List;

record RegisterRequest(
        @JsonAlias({"name", "display_name", "displayName"})
        @NotBlank @Size(max = 100) String displayName,
        @NotBlank @Email @Size(max = 320) String email,
        @NotBlank @Size(min = 8, max = 200) String password
) {}

record LoginRequest(
        @NotBlank @Email @Size(max = 320) String email,
        @NotBlank String password
) {}

record UpdateProfileRequest(
        @JsonAlias({"display_name", "displayName"})
        @Size(max = 100) String displayName,
        @Size(max = 30) String phone,
        @JsonAlias({"avatar_url", "avatarUrl"})
        @Size(max = 2048) String avatarUrl,
        @Size(max = 300) String bio,
        @Size(max = 150) String headline,
        @Size(max = 150) String location,
        @Size(max = 200) String education,
        @Size(max = 200) String institution,
        @Size(max = 500) String experience,
        @Size(max = 50) List<@Size(max = 100) String> skills
) {}

record UserIdsRequest(
        @Size(max = 100) List<String> ids
) {}
