package com.csc131.binbackend.users;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.LinkedHashSet;
import java.util.Locale;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public List<User> getAllUsers() {
        return userRepository.getAllUsers();
    }

    @Transactional
    public User createUser(String email, String userType, String firstName,
                           String lastName, String nickname, String phone,
                           String phone2, String password) {
        if (!"administrator".equals(userType) && !"employee".equals(userType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid user type");
        }
        validateNewPassword(password);
        email = email.trim().toLowerCase(Locale.ROOT);
        firstName = firstName.trim();
        lastName = lastName.trim();
        nickname = optionalValue(nickname);
        phone = optionalValue(phone);
        phone2 = optionalValue(phone2);
        if (phone == null && phone2 == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "At least one contact phone is required");
        }
        if ((phone != null && (phone.length() < 10 || phone.length() > 15)) ||
                (phone2 != null && (phone2.length() < 3 || phone2.length() > 26))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid contact phone length");
        }
        if (email.length() < 9 || email.length() > 254 || firstName.isBlank() || lastName.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid account information");
        }
        User user = new User(email, userType, firstName, lastName, nickname, phone, phone2);
        String hash = passwordEncoder.encode(password);
        try {
            userRepository.insertUser(user, hash);
        } catch (DuplicateKeyException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already exists");
        }
        if ("employee".equals(userType)) {
            userRepository.initializeEmployeePermissions(email);
        }
        return user;
    }

    public User getUser(String email) {
        return userRepository.getUserByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }

    @Transactional
    public void deleteUser(String email, String actingEmail) {
        if (email.equals(actingEmail)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot delete your own account");
        }
        userRepository.lockAdministratorsForDeletion();
        User actor = getUser(actingEmail);
        if (!actor.isAdministrator()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Administrator required");
        }
        User target = getUser(email);
        if (target.isAdministrator() && userRepository.countAdministrators() <= 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot delete the last administrator");
        }
        if (userRepository.softDeleteUser(email) != 1) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found");
        }
    }

    @Transactional(readOnly = true)
    public UserRepository.EmployeeAccess getEmployeeAccess(String email) {
        return userRepository.getEmployeeAccess(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found"));
    }

    @Transactional
    public UserRepository.EmployeeAccess setEmployeeAccess(String email, boolean canCollect,
            boolean canAdd, boolean canEdit, boolean canRelocate, boolean canDelete,
            boolean canDeactivate, List<String> zones, List<String> pages) {
        if (pages == null || pages.stream().anyMatch(p -> p == null || !List.of("overview", "map", "bins", "alerts", "analytics", "tasks").contains(p))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid dashboard page");
        }
        if (zones == null || zones.stream().anyMatch(z -> !"Zone 1".equals(z) && !"Zone 2".equals(z))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only Zone 1 and Zone 2 are valid");
        }
        if (!userRepository.lockEmployee(email)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found");
        }
        List<String> uniqueZones = List.copyOf(new LinkedHashSet<>(zones));
        UserRepository.EmployeeAccess access = new UserRepository.EmployeeAccess(email, canCollect,
                canAdd, canEdit, canRelocate, canDelete, canDeactivate, uniqueZones, List.copyOf(new LinkedHashSet<>(pages)));
        userRepository.replaceEmployeeAccess(access);
        return access;
    }

    @Transactional
    public User updateProfile(String email, String firstName, String lastName, String nickname) {
        firstName = firstName == null ? "" : firstName.trim();
        lastName = lastName == null ? "" : lastName.trim();
        nickname = optionalValue(nickname);
        if (firstName.isBlank() || lastName.isBlank() || firstName.length() > 64 ||
                lastName.length() > 64 || (nickname != null && nickname.length() > 64)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Names must be 1–64 characters");
        }
        if (userRepository.updateProfile(email, firstName, lastName, nickname) != 1) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account unavailable");
        }
        return getUser(email);
    }

    @Transactional
    public User updateProfile(String email, String firstName, String lastName, String nickname,
                              String phone, String phone2) {
        firstName = firstName == null ? "" : firstName.trim();
        lastName = lastName == null ? "" : lastName.trim();
        nickname = optionalValue(nickname);
        if (firstName.isBlank() || lastName.isBlank() || firstName.length() > 64 ||
                lastName.length() > 64 || (nickname != null && nickname.length() > 64)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Names must be 1–64 characters");
        }
        // An omitted field preserves the existing number; an empty string clears it.
        userRepository.lockLoginAccount(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account unavailable"));
        User existing = getUser(email);
        phone = phone == null ? existing.phone() : normalizeMobilePhone(phone);
        phone2 = phone2 == null ? existing.phone2() : optionalValue(phone2);
        if (phone == null && phone2 == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one contact phone is required");
        }
        if (phone2 != null && (phone2.length() < 3 || phone2.length() > 26)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Secondary phone must be 3–26 characters");
        }
        if (userRepository.updateProfile(email, firstName, lastName, nickname, phone, phone2) != 1) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account unavailable");
        }
        return getUser(email);
    }

    private String normalizeMobilePhone(String value) {
        value = optionalValue(value);
        if (value == null) return null;
        String phone = value.replaceAll("[\\s().-]", "");
        if (phone.matches("[0-9]{10}")) phone = "+1" + phone;
        else if (phone.matches("1[0-9]{10}")) phone = "+" + phone;
        // The existing primary phone column permits up to 15 characters including '+'.
        if (!phone.matches("\\+[1-9][0-9]{8,13}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Enter a 10-digit US mobile number or an international number with country code (max 14 digits)");
        }
        return phone;
    }

    @Transactional
    public User changeEmail(String email, String newEmail, String currentPassword) {
        String target = newEmail == null ? "" : newEmail.trim().toLowerCase(Locale.ROOT);
        if (target.length() < 9 || target.length() > 254 || !target.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid email address");
        }
        UserRepository.LoginAccount account = userRepository.lockLoginAccount(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account unavailable"));
        if (currentPassword == null || currentPassword.getBytes(StandardCharsets.UTF_8).length > 72 ||
                !passwordEncoder.matches(currentPassword, account.passwordHash())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Current password is incorrect");
        }
        if (target.equals(email)) return getUser(email);
        try {
            if (userRepository.updateEmail(email, target) != 1) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account unavailable");
            }
            // Rotate the salt to ensure old sessions cannot be reused even if the old email is recreated.
            userRepository.updatePassword(target, passwordEncoder.encode(currentPassword));
        } catch (DuplicateKeyException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already exists");
        }
        return getUser(target);
    }

    @Transactional
    public void changePassword(String email, String currentPassword, String newPassword) {
        validateNewPassword(newPassword);
        UserRepository.LoginAccount account = userRepository.lockLoginAccount(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account unavailable"));
        if (currentPassword == null || currentPassword.getBytes(StandardCharsets.UTF_8).length > 72 ||
                !passwordEncoder.matches(currentPassword, account.passwordHash())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Current password is incorrect");
        }
        if (passwordEncoder.matches(newPassword, account.passwordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a different password");
        }
        if (userRepository.updatePassword(email, passwordEncoder.encode(newPassword)) != 1) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account unavailable");
        }
    }

    private void validateNewPassword(String password) {
        if (password == null || password.isBlank() || password.length() < 12 ||
                password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Password must have at least 12 characters and at most 72 UTF-8 bytes");
        }
    }

    private String optionalValue(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
