package com.csc131.binbackend.security;

import java.util.List;
import com.csc131.binbackend.users.User;
import org.springframework.web.bind.annotation.PutMapping;
import com.csc131.binbackend.users.UserService;
import com.csc131.binbackend.users.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserService userService;

    public AuthController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/profile")
    public User myProfile(Authentication authentication) {
        return userService.getUser(authentication.getName());
    }

    @PutMapping("/profile")
    public User updateProfile(Authentication authentication, @Valid @RequestBody ProfileRequest body) {
        if (body.phone() == null && body.phone2() == null) {
            return userService.updateProfile(authentication.getName(), body.firstName(), body.lastName(), body.nickname());
        }
        return userService.updateProfile(authentication.getName(), body.firstName(), body.lastName(),
                body.nickname(), body.phone(), body.phone2());
    }

    public record ProfileRequest(@NotBlank @Size(max = 64) String firstName,
                                 @NotBlank @Size(max = 64) String lastName,
                                 @Size(max = 64) String nickname,
                                 @Size(max = 32) String phone,
                                 @Size(max = 26) String phone2) {
        public ProfileRequest(String firstName, String lastName, String nickname) {
            this(firstName, lastName, nickname, null, null);
        }
    }

    @PostMapping("/email")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changeEmail(Authentication authentication, @Valid @RequestBody EmailRequest body,
            HttpServletRequest request, HttpServletResponse response) {
        userService.changeEmail(authentication.getName(), body.newEmail(), body.currentPassword());
        new SecurityContextLogoutHandler().logout(request, response, authentication);
    }

    public record EmailRequest(@NotBlank @Size(max = 254) String newEmail,
                               @NotBlank @Size(max = 72) String currentPassword) {
        @Override public String toString() { return "EmailRequest[REDACTED]"; }
    }

    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(Authentication authentication,
            @Valid @RequestBody PasswordRequest body,
            HttpServletRequest request, HttpServletResponse response) {
        userService.changePassword(authentication.getName(), body.currentPassword(), body.newPassword());
        new SecurityContextLogoutHandler().logout(request, response, authentication);
    }

    @GetMapping("/access")
    public UserRepository.EmployeeAccess myAccess(Authentication authentication) {
        if (authentication.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()))) {
            return new UserRepository.EmployeeAccess(authentication.getName(), true, true, true,
                    true, true, true, List.of("Zone 1", "Zone 2"),
                    List.of("overview", "map", "bins", "alerts", "analytics", "tasks"));
        }
        return userService.getEmployeeAccess(authentication.getName());
    }

    public record PasswordRequest(@NotBlank @Size(max = 72) String currentPassword,
                                  @NotBlank @Size(min = 12, max = 72) String newPassword) {
        @Override
        public String toString() { return "PasswordRequest[REDACTED]"; }
    }

    @GetMapping("/csrf")
    public CsrfResponse csrf(CsrfToken token) {
        return new CsrfResponse(token.getHeaderName(), token.getParameterName(), token.getToken());
    }

    @GetMapping("/me")
    public SessionUser currentUser(Authentication authentication) {
        return new SessionUser(authentication.getName(), authentication.getAuthorities()
                .stream().map(GrantedAuthority::getAuthority).toList());
    }

    public record CsrfResponse(String headerName, String parameterName, String token) {}
    public record SessionUser(String email, List<String> roles) {}
}
