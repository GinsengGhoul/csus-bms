package com.csc131.binbackend.users;

import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {

    private final JdbcTemplate jdbcTemplate;

    public UserRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // Retrieve all accounts that have not been deleted.
    public List<User> getAllUsers() {
        String sql = """
                SELECT email, user_type, first_name, last_name,
                       nickname, phone, phone2
                FROM public.users
                WHERE deleted_at IS NULL
                ORDER BY last_name, first_name, email
                """;

        return jdbcTemplate.query(sql, (rs, rowNum) ->
                new User(
                        rs.getString("email"),
                        rs.getString("user_type"),
                        rs.getString("first_name"),
                        rs.getString("last_name"),
                        rs.getString("nickname"),
                        rs.getString("phone"),
                        rs.getString("phone2")
                ));
    }

    // Find an existing active account by its email.
    public Optional<User> getUserByEmail(String email) {
        String sql = """
                SELECT email, user_type, first_name, last_name,
                       nickname, phone, phone2
                FROM public.users
                WHERE email = ? AND deleted_at IS NULL
                """;

        return jdbcTemplate.query(sql, (rs, rowNum) ->
                new User(
                        rs.getString("email"),
                        rs.getString("user_type"),
                        rs.getString("first_name"),
                        rs.getString("last_name"),
                        rs.getString("nickname"),
                        rs.getString("phone"),
                        rs.getString("phone2")
                ), email).stream().findFirst();
    }
    // Used only by the authentication service, never returned by an API.
    public Optional<LoginAccount> getLoginAccount(String email) {
        String sql = """
                SELECT email, user_type, password_hash
                FROM public.users
                WHERE email = ? AND deleted_at IS NULL
                """;

        return jdbcTemplate.query(sql, (rs, rowNum) ->
                new LoginAccount(rs.getString("email"),
                        rs.getString("user_type"),
                        rs.getString("password_hash")), email)
                .stream().findFirst();
    }

    public User insertUser(User user, String passwordHash) {
        String sql = """
                INSERT INTO public.users (email, user_type, first_name, last_name,
                                          nickname, phone, phone2, password_hash)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """;
        jdbcTemplate.update(sql, user.email(), user.userType(), user.firstName(),
                user.lastName(), user.nickname(), user.phone(), user.phone2(), passwordHash);
        return user;
    }

    public void initializeEmployeePermissions(String email) {
        jdbcTemplate.update("""
                INSERT INTO public.employee_permissions (employee_email)
                VALUES (?)
                """, email);
    }

    public Optional<LoginAccount> lockLoginAccount(String email) {
        return jdbcTemplate.query("""
                SELECT email, user_type, password_hash FROM public.users
                WHERE email = ? AND deleted_at IS NULL FOR UPDATE
                """, (rs, rowNum) -> new LoginAccount(rs.getString("email"),
                rs.getString("user_type"), rs.getString("password_hash")), email)
                .stream().findFirst();
    }

    public void lockAdministratorsForDeletion() {
        jdbcTemplate.query("""
                SELECT email FROM public.users
                WHERE user_type = 'administrator' AND deleted_at IS NULL
                ORDER BY email FOR UPDATE
                """, (rs, rowNum) -> rs.getString("email"));
    }

    public long countAdministrators() {
        Long count = jdbcTemplate.queryForObject("""
                SELECT count(*) FROM public.users
                WHERE user_type = 'administrator' AND deleted_at IS NULL
                """, Long.class);
        return count == null ? 0 : count;
    }

    public int softDeleteUser(String email) {
        return jdbcTemplate.update("""
                UPDATE public.users SET deleted_at = CURRENT_TIMESTAMP
                WHERE email = ? AND deleted_at IS NULL
                """, email);
    }

    public int updateProfile(String email, String firstName, String lastName, String nickname) {
        return jdbcTemplate.update("""
                UPDATE public.users SET first_name = ?, last_name = ?, nickname = ?
                WHERE email = ? AND deleted_at IS NULL
                """, firstName, lastName, nickname, email);
    }

    public int updateProfile(String email, String firstName, String lastName, String nickname,
                             String phone, String phone2) {
        return jdbcTemplate.update("""
                UPDATE public.users
                SET first_name = ?, last_name = ?, nickname = ?,
                    sms_notifications = CASE WHEN phone IS DISTINCT FROM ? THEN FALSE ELSE sms_notifications END,
                    phone = ?, phone2 = ?
                WHERE email = ? AND deleted_at IS NULL
                """, firstName, lastName, nickname, phone, phone, phone2, email);
    }

    public int updateEmail(String oldEmail, String newEmail) {
        return jdbcTemplate.update("""
                UPDATE public.users SET email = ?
                WHERE email = ? AND deleted_at IS NULL
                """, newEmail, oldEmail);
    }

    public int updatePassword(String email, String passwordHash) {
        return jdbcTemplate.update("""
                UPDATE public.users SET password_hash = ?
                WHERE email = ? AND deleted_at IS NULL
                """, passwordHash, email);
    }

    public boolean lockEmployee(String email) {
        return !jdbcTemplate.query("""
                SELECT email FROM public.users
                WHERE email = ? AND user_type = 'employee' AND deleted_at IS NULL
                FOR UPDATE
                """, (rs, rowNum) -> rs.getString("email"), email).isEmpty();
    }

    public Optional<EmployeeAccess> getEmployeeAccess(String email) {
        List<String> zones = jdbcTemplate.query("""
                SELECT zone FROM public.employee_zones
                WHERE employee_email = ? ORDER BY zone
                """, (rs, rowNum) -> rs.getString("zone"), email);
        return jdbcTemplate.query("""
                SELECT u.email, COALESCE(p.can_collect, false) AS can_collect,
                       COALESCE(p.can_add, false) AS can_add,
                       COALESCE(p.can_edit, false) AS can_edit,
                       COALESCE(p.can_relocate, false) AS can_relocate,
                       COALESCE(p.can_delete, false) AS can_delete,
                       COALESCE(p.can_deactivate, false) AS can_deactivate,
                       COALESCE(p.allowed_pages, ARRAY['map','tasks']::text[]) AS allowed_pages
                FROM public.users u LEFT JOIN public.employee_permissions p
                    ON p.employee_email = u.email
                WHERE u.email = ? AND u.user_type = 'employee' AND u.deleted_at IS NULL
                """, (rs, rowNum) -> new EmployeeAccess(rs.getString("email"),
                rs.getBoolean("can_collect"), rs.getBoolean("can_add"),
                rs.getBoolean("can_edit"), rs.getBoolean("can_relocate"),
                rs.getBoolean("can_delete"), rs.getBoolean("can_deactivate"), zones,
                List.of((String[]) rs.getArray("allowed_pages").getArray())), email)
                .stream().findFirst();
    }

    public void replaceEmployeeAccess(EmployeeAccess access) {
        jdbcTemplate.update("""
                INSERT INTO public.employee_permissions (employee_email, can_collect, can_add,
                    can_edit, can_relocate, can_delete, can_deactivate, allowed_pages)
                VALUES (?, ?, ?, ?, ?, ?, ?, string_to_array(?, ','))
                ON CONFLICT (employee_email) DO UPDATE SET
                    can_collect = EXCLUDED.can_collect, can_add = EXCLUDED.can_add,
                    can_edit = EXCLUDED.can_edit, can_relocate = EXCLUDED.can_relocate,
                    can_delete = EXCLUDED.can_delete, can_deactivate = EXCLUDED.can_deactivate,
                    allowed_pages = EXCLUDED.allowed_pages
                """, access.email(), access.canCollect(), access.canAdd(), access.canEdit(),
                access.canRelocate(), access.canDelete(), access.canDeactivate(), String.join(",", access.pages()));
        jdbcTemplate.update("DELETE FROM public.employee_zones WHERE employee_email = ?", access.email());
        for (String zone : access.zones()) {
            jdbcTemplate.update("INSERT INTO public.employee_zones (employee_email, zone) VALUES (?, ?)",
                    access.email(), zone);
        }
    }

    public record EmployeeAccess(String email, boolean canCollect, boolean canAdd,
                                 boolean canEdit, boolean canRelocate, boolean canDelete,
                                 boolean canDeactivate, List<String> zones, List<String> pages) {}

    public record LoginAccount(String email, String userType, String passwordHash) {}
}
