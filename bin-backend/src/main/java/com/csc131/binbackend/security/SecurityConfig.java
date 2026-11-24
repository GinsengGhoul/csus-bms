package com.csc131.binbackend.security;

import com.csc131.binbackend.users.UserRepository;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public UserDetailsService userDetailsService(UserRepository repository) {
        return email -> {
            UserRepository.LoginAccount account = repository.getLoginAccount(email)
                    .orElseThrow(() -> new UsernameNotFoundException("Invalid credentials"));

            String role = switch (account.userType()) {
                case "administrator" -> "ADMIN";
                case "employee" -> "EMPLOYEE";
                default -> throw new UsernameNotFoundException("Invalid credentials");
            };

            return new SessionPrincipal(account, role);
        };
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, UserRepository repository) throws Exception {
        http.authorizeHttpRequests(auth -> auth
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                .requestMatchers(HttpMethod.GET, "/api/auth/csrf", "/actuator/health").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/auth/me", "/api/auth/access", "/api/auth/profile").authenticated()
                .requestMatchers(HttpMethod.POST, "/api/auth/password", "/api/auth/email").authenticated()
                .requestMatchers(HttpMethod.PUT, "/api/auth/profile").authenticated()
                .requestMatchers(HttpMethod.PATCH, "/api/bins/dashboard/*/zone").hasRole("ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/alerts", "/api/analytics/**").hasAnyRole("ADMIN", "EMPLOYEE")
                .requestMatchers("/api/alerts/**").hasRole("ADMIN")
                .requestMatchers("/api/bins/dashboard", "/api/bins/dashboard/**").hasAnyRole("ADMIN", "EMPLOYEE")
                .requestMatchers("/api/users", "/api/users/**").hasRole("ADMIN")
                .requestMatchers("/api/bins", "/api/bins/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/auth/notifications").authenticated()
                        .requestMatchers(HttpMethod.PUT, "/api/auth/notifications").authenticated()
                .anyRequest().denyAll())
                .formLogin(form -> form
                        .loginProcessingUrl("/api/auth/login")
                        .usernameParameter("email")
                        .successHandler((request, response, authentication) -> response.setStatus(204))
                        .failureHandler((request, response, exception) -> response.setStatus(401)))
                .logout(logout -> logout
                        .logoutUrl("/api/auth/logout")
                        .logoutSuccessHandler((request, response, authentication) -> response.setStatus(204)))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, exception) -> response.setStatus(401))
                        .accessDeniedHandler((request, response, exception) -> response.setStatus(403)));

        // Revalidate sessions against the database before granting access.
        http.addFilterBefore(new AccountSessionFilter(repository), AuthorizationFilter.class);
        // Keep Spring Security's default CSRF protection and session fixation protection.
        return http.build();
    }

    private static final class SessionPrincipal extends User {
        private static final long serialVersionUID = 1L;
        private final byte[] credentialVersion;
        private final String userType;

        private SessionPrincipal(UserRepository.LoginAccount account, String role) {
            super(account.email(), account.passwordHash(), AuthorityUtils.createAuthorityList("ROLE_" + role));
            credentialVersion = fingerprint(account.passwordHash());
            userType = account.userType();
        }

        private boolean matches(UserRepository.LoginAccount account) {
            return userType.equals(account.userType()) &&
                    MessageDigest.isEqual(credentialVersion, fingerprint(account.passwordHash()));
        }
    }

    private static byte[] fingerprint(String hash) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(hash.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 unavailable", exception);
        }
    }

    private static final class AccountSessionFilter extends OncePerRequestFilter {
        private final UserRepository repository;

        private AccountSessionFilter(UserRepository repository) {
            this.repository = repository;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                FilterChain chain) throws ServletException, IOException {
            Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
            if (authentication != null && authentication.getPrincipal() instanceof SessionPrincipal principal) {
                boolean valid = repository.getLoginAccount(principal.getUsername())
                        .map(principal::matches).orElse(false);
                if (!valid) {
                    new SecurityContextLogoutHandler().logout(request, response, authentication);
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    return;
                }
            }
            chain.doFilter(request, response);
        }
    }
}
