package com.csc131.binbackend.users;

import java.util.List;
import java.security.Principal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping
    public List<User> getAllUsers() {
        return userService.getAllUsers();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public User createUser(@Valid @RequestBody CreateUserRequest request) {
        return userService.createUser(request.email(), request.userType(),
                request.firstName(), request.lastName(), request.nickname(),
                request.phone(), request.phone2(), request.password());
    }

    @GetMapping("/{email}")
    public User getUser(@PathVariable("email") String email) {
        return userService.getUser(email);
    }

    @DeleteMapping("/{email}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUser(@PathVariable("email") String email, Principal principal) {
        userService.deleteUser(email, principal.getName());
    }

    @GetMapping("/{email}/access")
    public UserRepository.EmployeeAccess getEmployeeAccess(@PathVariable("email") String email) {
        return userService.getEmployeeAccess(email);
    }

    @PutMapping("/{email}/access")
    public UserRepository.EmployeeAccess setEmployeeAccess(@PathVariable("email") String email,
            @Valid @RequestBody EmployeeAccessRequest request) {
        return userService.setEmployeeAccess(email, request.canCollect(), request.canAdd(),
                request.canEdit(), request.canRelocate(), request.canDelete(),
                request.canDeactivate(), request.zones(), request.pages());
    }

    public record EmployeeAccessRequest(
            @NotNull Boolean canCollect,
            @NotNull Boolean canAdd,
            @NotNull Boolean canEdit,
            @NotNull Boolean canRelocate,
            @NotNull Boolean canDelete,
            @NotNull Boolean canDeactivate,
            @NotNull @Size(max = 2) List<@NotBlank String> zones,
            @NotNull @Size(max = 6) List<@NotBlank String> pages
    ) {}

    public record CreateUserRequest(
            @NotBlank @Email @Size(min = 9, max = 254) String email,
            @NotBlank String userType,
            @NotBlank @Size(max = 64) String firstName,
            @NotBlank @Size(max = 64) String lastName,
            @Size(max = 64) String nickname,
            @Size(max = 15) String phone,
            @Size(max = 26) String phone2,
            @NotBlank @Size(min = 12, max = 72) String password
    ) {
        @Override
        public String toString() {
            return "CreateUserRequest[password=REDACTED]";
        }
    }
}
