package com.service;

import com.controller.CuadrillaController;
import com.controller.CuadrillaTecnicoController;
import com.dto.CuadrillaTecnicoRequest;
import com.entity.Cuadrilla;
import com.entity.CuadrillaTecnico;
import com.entity.Usuario;
import com.enums.Rol;
import com.repository.CuadrillaRepository;
import com.repository.CuadrillaTecnicoRepository;
import com.repository.UsuarioRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.repository.query.parser.PartTree;
import org.springframework.security.access.prepost.PreAuthorize;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Asignación de técnicos a cuadrillas")
class CuadrillaTecnicoServiceTest {

    @Mock private CuadrillaTecnicoRepository cuadrillaTecnicoRepository;
    @Mock private CuadrillaRepository cuadrillaRepository;
    @Mock private UsuarioRepository usuarioRepository;
    @InjectMocks private CuadrillaTecnicoService service;

    @Test
    @DisplayName("quitar un técnico elimina solo la asignación")
    void quitarTecnico() {
        CuadrillaTecnico asignacion = new CuadrillaTecnico();
        when(cuadrillaTecnicoRepository.findByCuadrillaIdAndUsuarioId(1L, 2L)).thenReturn(Optional.of(asignacion));

        service.quitarTecnico(1L, 2L);

        verify(cuadrillaTecnicoRepository).delete(asignacion);
        verify(usuarioRepository, never()).save(any());
    }

    @Test
    @DisplayName("quitar un técnico que no está en la cuadrilla falla")
    void quitarTecnicoInexistente() {
        when(cuadrillaTecnicoRepository.findByCuadrillaIdAndUsuarioId(1L, 2L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.quitarTecnico(1L, 2L)).hasMessageContaining("no pertenece");
        verify(cuadrillaTecnicoRepository, never()).delete(any());
    }

    @Test
    @DisplayName("asignar un técnico que estaba en otra cuadrilla lo mueve")
    void asignarMueveDeCuadrilla() {
        Cuadrilla destino = new Cuadrilla();
        destino.setId(5L);
        Usuario tecnico = new Usuario();
        tecnico.setId(2L);
        tecnico.setRol(Rol.TECNICO);
        CuadrillaTecnicoRequest req = new CuadrillaTecnicoRequest();
        req.setCuadrillaId(5L);
        req.setTecnicoId(2L);
        when(cuadrillaRepository.findById(5L)).thenReturn(Optional.of(destino));
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(tecnico));
        when(cuadrillaTecnicoRepository.findByUsuarioIdAndCuadrillaDeletedAtIsNullOrderByIdDesc(2L)).thenReturn(List.of());
        when(cuadrillaTecnicoRepository.save(any(CuadrillaTecnico.class))).thenAnswer(i -> i.getArgument(0));

        CuadrillaTecnico resultado = service.assignTecnico(req);

        InOrder orden = inOrder(cuadrillaTecnicoRepository);
        orden.verify(cuadrillaTecnicoRepository).deleteByUsuarioId(2L);
        orden.verify(cuadrillaTecnicoRepository).save(resultado);
        assertThat(resultado.getCuadrilla()).isSameAs(destino);
    }

    private CuadrillaTecnicoRequest pedido(Long cuadrillaId, Long tecnicoId) {
        CuadrillaTecnicoRequest req = new CuadrillaTecnicoRequest();
        req.setCuadrillaId(cuadrillaId);
        req.setTecnicoId(tecnicoId);
        return req;
    }

    private Usuario tecnico(Long id) {
        Usuario u = new Usuario();
        u.setId(id);
        u.setRol(Rol.TECNICO);
        return u;
    }

    @Test
    @DisplayName("no se puede asignar un técnico a una cuadrilla dada de baja")
    void asignarACuadrillaDeBaja() {
        Cuadrilla dadaDeBaja = new Cuadrilla();
        dadaDeBaja.setId(5L);
        dadaDeBaja.setDeletedAt(LocalDateTime.now());
        when(cuadrillaRepository.findById(5L)).thenReturn(Optional.of(dadaDeBaja));

        assertThatThrownBy(() -> service.assignTecnico(pedido(5L, 2L)))
                .hasMessageContaining("Cuadrilla no encontrada");
        verify(cuadrillaTecnicoRepository, never()).save(any());
        verify(cuadrillaTecnicoRepository, never()).deleteByUsuarioId(any());
    }

    @Test
    @DisplayName("una asignación vieja a una cuadrilla dada de baja no impide asignar y se limpia")
    void asignacionViejaNoBloquea() {
        Cuadrilla destino = new Cuadrilla();
        destino.setId(5L);
        Cuadrilla vieja = new Cuadrilla();
        vieja.setId(9L);
        vieja.setDeletedAt(LocalDateTime.now());
        Usuario t = tecnico(2L);
        when(cuadrillaRepository.findById(5L)).thenReturn(Optional.of(destino));
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(t));
        // El repositorio solo devuelve asignaciones vigentes: la de la cuadrilla 9 (de baja) no aparece
        when(cuadrillaTecnicoRepository.findByUsuarioIdAndCuadrillaDeletedAtIsNullOrderByIdDesc(2L))
                .thenReturn(List.of());
        when(cuadrillaTecnicoRepository.save(any(CuadrillaTecnico.class))).thenAnswer(i -> i.getArgument(0));

        CuadrillaTecnico resultado = service.assignTecnico(pedido(5L, 2L));

        verify(cuadrillaTecnicoRepository).deleteByUsuarioId(2L);
        assertThat(resultado.getCuadrilla()).isSameAs(destino);
    }

    @Test
    @DisplayName("asignar a la cuadrilla vigente donde ya está informa que ya pertenece")
    void yaPertenece() {
        Cuadrilla destino = new Cuadrilla();
        destino.setId(5L);
        CuadrillaTecnico existente = new CuadrillaTecnico();
        existente.setCuadrilla(destino);
        when(cuadrillaRepository.findById(5L)).thenReturn(Optional.of(destino));
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(tecnico(2L)));
        when(cuadrillaTecnicoRepository.findByUsuarioIdAndCuadrillaDeletedAtIsNullOrderByIdDesc(2L))
                .thenReturn(List.of(existente));

        assertThatThrownBy(() -> service.assignTecnico(pedido(5L, 2L))).hasMessageContaining("ya pertenece");
        verify(cuadrillaTecnicoRepository, never()).save(any());
    }

    @Test
    @DisplayName("la consulta por técnico ignora cuadrillas dadas de baja (nombre de método válido)")
    void consultaIgnoraBajas() {
        // Spring Data valida las rutas de propiedad al parsear el nombre: cuadrilla.deletedAt debe existir
        PartTree arbol = new PartTree(
                "findByUsuarioIdAndCuadrillaDeletedAtIsNullOrderByIdDesc", CuadrillaTecnico.class);
        assertThat(arbol.getParts()).extracting(p -> p.getProperty().toDotPath())
                .containsExactly("usuario.id", "cuadrilla.deletedAt");
    }

    @Test
    @DisplayName("los controllers de cuadrillas solo admiten ADMINISTRADOR")
    void controllersRestringidos() {
        for (Class<?> c : new Class<?>[] {CuadrillaController.class, CuadrillaTecnicoController.class}) {
            PreAuthorize pa = c.getAnnotation(PreAuthorize.class);
            assertThat(pa).as(c.getSimpleName()).isNotNull();
            assertThat(pa.value()).isEqualTo("hasRole('ADMINISTRADOR')");
        }
    }
}
