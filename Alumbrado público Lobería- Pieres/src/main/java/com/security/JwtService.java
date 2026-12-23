package com.security;

import com.entity.Usuario;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.util.Date;

@Service
public class JwtService {

    private static final String VERSION = "ver";

    @Value("${jwt.secret}")
    private String secret;

    @Value("${jwt.expiration}")
    private long expiration;

    private Key getSigningKey() {
        return Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    // Genera un token firmado usando el DNI como identificador (subject) y el rol como claim
    public String generarToken(Usuario usuario) {
        Date ahora = new Date();
        return Jwts.builder()
                .setSubject(String.valueOf(usuario.getDni()))
                .claim("rol", usuario.getRol().name())
                .claim("nombre", usuario.getNombre())
                .claim(VERSION, usuario.getVersionSesion())
                .setIssuedAt(ahora)
                .setExpiration(new Date(ahora.getTime() + expiration))
                .signWith(getSigningKey(), SignatureAlgorithm.HS256)
                .compact();
    }

    public String extraerDni(String token) {
        return parsearClaims(token).getSubject();
    }

    /** Versión de sesión con la que se emitió. Los tokens anteriores a este dato valen como 0. */
    public int extraerVersion(String token) {
        Integer version = parsearClaims(token).get(VERSION, Integer.class);
        return version == null ? 0 : version;
    }

    public boolean esValido(String token) {
        try {
            parsearClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    private Claims parsearClaims(String token) {
        return Jwts.parserBuilder()
                .setSigningKey(getSigningKey())
                .build()
                .parseClaimsJws(token)
                .getBody();
    }
}
