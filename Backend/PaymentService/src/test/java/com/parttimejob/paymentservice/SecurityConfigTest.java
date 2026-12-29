package com.parttimejob.paymentservice;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.cors.CorsConfiguration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SecurityConfigTest {
    @Test
    void corsAllowsOnlyConfiguredExactOrigins() {
        SecurityConfig config = new SecurityConfig(null, "https://app.example, https://admin.example");
        CorsConfiguration cors = config.corsConfigurationSource()
                .getCorsConfiguration(new MockHttpServletRequest("GET", "/api/payments"));

        assertThat(cors.getAllowedOrigins()).containsExactly(
                "https://app.example",
                "https://admin.example"
        );
        assertThat(cors.checkOrigin("https://untrusted.example")).isNull();
    }

    @Test
    void rejectsWildcardOrigins() {
        assertThatThrownBy(() -> new SecurityConfig(null, "*"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("must not contain wildcard origins");
    }

    @Test
    void disablesCrossOriginAccessWhenNoOriginsAreConfigured() {
        SecurityConfig config = new SecurityConfig(null, "");
        CorsConfiguration cors = config.corsConfigurationSource()
                .getCorsConfiguration(new MockHttpServletRequest("GET", "/api/payments"));

        assertThat(cors.getAllowedOrigins()).isEmpty();
    }
}
