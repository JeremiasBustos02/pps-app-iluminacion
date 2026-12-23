package com.security;

import com.entity.Usuario;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;

import java.util.List;

/** Usuario autenticado, con la versión de sesión que tiene que coincidir con la de su JWT. */
public class UsuarioSesion extends User {

    private final int versionSesion;

    public UsuarioSesion(Usuario usuario) {
        super(String.valueOf(usuario.getDni()), usuario.getPasswordHash(),
                List.of(new SimpleGrantedAuthority("ROLE_" + usuario.getRol().name())));
        this.versionSesion = usuario.getVersionSesion();
    }

    public int getVersionSesion() {
        return versionSesion;
    }
}