package com.service;

import com.entity.Reclamo;
import com.entity.ReclamoFoto;
import com.repository.ReclamoFotoRepository;
import com.repository.ReclamoRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;

/**
 * Fotos de un reclamo. Las sube solo quien cargó el reclamo; las ven esa persona, los técnicos y los
 * administradores. No se borran automáticamente: la política de retención está por definir.
 */
@Service
public class ReclamoFotoService {

    static final int MAX_FOTOS = 3;
    static final long MAX_BYTES = 5 * 1024 * 1024;

    @Autowired
    private ReclamoFotoRepository fotoRepository;

    @Autowired
    private ReclamoRepository reclamoRepository;

    @Value("${fotos.directorio}")
    private String directorio;

    /** Contenido de una foto ya autorizada. */
    public record Archivo(byte[] datos, String tipoMime) {
    }

    @Transactional
    public ReclamoFoto guardar(Long reclamoId, MultipartFile archivo, Authentication auth) {
        // El bloqueo pone en fila las subidas simultáneas y así el tope se cumple
        Reclamo reclamo = reclamoRepository.bloquearPorId(reclamoId).orElseThrow(ReclamoFotoService::noEncontrado);
        if (!esAutor(reclamo, auth)) {
            throw new AccessDeniedException("Solo quien cargó el reclamo puede agregarle fotos");
        }
        if (archivo.getSize() > MAX_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "La foto no puede superar los 5 MB");
        }
        if (fotoRepository.countByReclamoId(reclamoId) >= MAX_FOTOS) {
            throw new IllegalArgumentException("El reclamo ya tiene el máximo de " + MAX_FOTOS + " fotos");
        }

        ImagenSegura imagen = ImagenSegura.desde(bytesDe(archivo));

        ReclamoFoto foto = new ReclamoFoto();
        foto.setReclamo(reclamo);
        foto.setNombreArchivo(UUID.randomUUID() + "." + imagen.extension());
        foto.setTipoMime(imagen.tipoMime());
        foto.setTamanioBytes((long) imagen.datos().length);

        Path destino = rutaDe(foto);
        try {
            Files.createDirectories(destino.getParent());
            Files.write(destino, imagen.datos());
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo guardar la foto", e);
        }
        try {
            return fotoRepository.saveAndFlush(foto);
        } catch (RuntimeException e) {
            destino.toFile().delete(); // la subida falló: no dejar el archivo suelto
            throw e;
        }
    }

    @Transactional(readOnly = true)
    public List<ReclamoFoto> listar(Long reclamoId, Authentication auth) {
        verificarAcceso(reclamoId, auth);
        return fotoRepository.findByReclamoIdOrderById(reclamoId);
    }

    @Transactional(readOnly = true)
    public Archivo leer(Long reclamoId, Long fotoId, Authentication auth) {
        verificarAcceso(reclamoId, auth);
        ReclamoFoto foto = fotoRepository.findByIdAndReclamoId(fotoId, reclamoId)
                .orElseThrow(ReclamoFotoService::noEncontrado);
        try {
            return new Archivo(Files.readAllBytes(rutaDe(foto)), foto.getTipoMime());
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "El archivo de la foto no está disponible");
        }
    }

    private void verificarAcceso(Long reclamoId, Authentication auth) {
        Reclamo reclamo = reclamoRepository.findById(reclamoId).orElseThrow(ReclamoFotoService::noEncontrado);
        boolean esPersonal = auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_TECNICO")
                        || a.getAuthority().equals("ROLE_ADMINISTRADOR"));
        if (!esPersonal && !esAutor(reclamo, auth)) {
            throw new AccessDeniedException("No podés ver las fotos de este reclamo");
        }
    }

    // El "username" autenticado es el DNI
    private static boolean esAutor(Reclamo reclamo, Authentication auth) {
        return reclamo.getUsuario() != null
                && String.valueOf(reclamo.getUsuario().getDni()).equals(auth.getName());
    }

    private Path rutaDe(ReclamoFoto foto) {
        return Path.of(directorio).resolve(foto.getNombreArchivo());
    }

    private static byte[] bytesDe(MultipartFile archivo) {
        try {
            return archivo.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo recibir la foto", e);
        }
    }

    private static ResponseStatusException noEncontrado() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró el recurso solicitado");
    }
}
