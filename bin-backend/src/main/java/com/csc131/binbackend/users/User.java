package com.csc131.binbackend.users;

public record User(
        String email,
        String userType,
        String firstName,
        String lastName,
        String nickname,
        String phone,
        String phone2
) {
    public boolean isAdministrator() {
        return "administrator".equals(userType);
    }
}
