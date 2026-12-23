package com.service;

import com.dto.PreferenciasAvisosDTO;
import com.entity.Usuario;
import com.notificacion.CanalNotificacion;
import com.notificacion.NotificacionService;
import com.notificacion.Telefono;
import com.repository.UsuarioRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;

/** RF-12: el vecino elige por dónde recibir avisos y se da de baja cuando quiere. */
@Service
public class PreferenciasAvisosService {

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private NotificacionService notificacionService;

    @Transactional(readOnly = true)
    public PreferenciasAvisosDTO obtener(Long dni) {
        return new PreferenciasAvisosDTO(buscar(dni));
    }

    @Transactional
    public PreferenciasAvisosDTO actualizar(Long dni, PreferenciasAvisosDTO dto) {
        Usuario usuario = buscar(dni);
        String celular = Telefono.normalizar(dto.getCelular());
        if (dto.isAvisosWhatsapp() && celular == null) {
            throw new IllegalArgumentException("Para recibir avisos por WhatsApp cargá tu celular");
        }

        if (!Objects.equals(celular, usuario.getCelular())) {
            // El consentimiento es para un número: si cambia, se vuelve a registrar con la fecha de hoy
            usuario.consentirAvisos(CanalNotificacion.WHATSAPP, false);
            usuario.setCelular(celular);
        }
        aplicar(usuario, CanalNotificacion.EMAIL, dto.isAvisosEmail());
        aplicar(usuario, CanalNotificacion.WHATSAPP, dto.isAvisosWhatsapp());

        return new PreferenciasAvisosDTO(usuarioRepository.save(usuario));
    }

    private void aplicar(Usuario usuario, CanalNotificacion canal, boolean acepta) {
        usuario.consentirAvisos(canal, acepta);
        if (!acepta) {
            notificacionService.cancelarPendientes(usuario.getId(), canal);
        }
    }

    private Usuario buscar(Long dni) {
        return usuarioRepository.findByDni(dni)
                .filter(u -> u.getDeletedAt() == null)
                .orElseThrow(() -> new RuntimeException("Usuario autenticado no encontrado"));
    }
}
