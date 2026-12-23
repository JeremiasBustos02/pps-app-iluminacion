package com.dto;

public record RestablecerPasswordRequest(String token, String password) {

    // El toString de un record incluye todos los campos: acá los dos son secretos
    @Override
    public String toString() {
        return "RestablecerPasswordRequest[***]";
    }
}