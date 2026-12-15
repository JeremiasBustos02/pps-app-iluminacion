package com.service;

import com.entity.Cuadrilla;
import com.repository.CuadrillaRepository;
import com.repository.CuadrillaTecnicoRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("CuadrillaService: alta, edición y baja de cuadrillas")
class CuadrillaServiceTest {

    @Mock private CuadrillaRepository cuadrillaRepository;
    @Mock private CuadrillaTecnicoRepository cuadrillaTecnicoRepository;
    @InjectMocks private CuadrillaService service;

    private Cuadrilla cuadrilla(Long id, String nombre) {
        Cuadrilla c = new Cuadrilla();
        c.setId(id);
        c.setNombre(nombre);
        return c;
    }

    @Test
    @DisplayName("el alta rechaza un nombre vacío")
    void altaNombreVacio() {
        assertThatThrownBy(() -> service.save(cuadrilla(null, "   ")))
                .hasMessageContaining("obligatorio");
        verify(cuadrillaRepository, never()).save(any());
    }

    @Test
    @DisplayName("el alta rechaza un nombre repetido (sin distinguir mayúsculas)")
    void altaNombreDuplicado() {
        when(cuadrillaRepository.existsByNombreIgnoreCaseAndDeletedAtIsNull("Norte")).thenReturn(true);
        assertThatThrownBy(() -> service.save(cuadrilla(null, " Norte ")))
                .hasMessageContaining("Ya existe");
        verify(cuadrillaRepository, never()).save(any());
    }

    @Test
    @DisplayName("el alta guarda el nombre sin espacios sobrantes")
    void altaNormalizaNombre() {
        when(cuadrillaRepository.save(any(Cuadrilla.class))).thenAnswer(i -> i.getArgument(0));
        assertThat(service.save(cuadrilla(null, "  Norte  ")).getNombre()).isEqualTo("Norte");
    }

    @Test
    @DisplayName("la edición rechaza el nombre de otra cuadrilla")
    void edicionNombreDuplicado() {
        when(cuadrillaRepository.findById(1L)).thenReturn(Optional.of(cuadrilla(1L, "Sur")));
        when(cuadrillaRepository.existsByNombreIgnoreCaseAndDeletedAtIsNullAndIdNot("Norte", 1L)).thenReturn(true);
        assertThatThrownBy(() -> service.update(1L, cuadrilla(null, "Norte")))
                .hasMessageContaining("Ya existe");
        verify(cuadrillaRepository, never()).save(any());
    }

    @Test
    @DisplayName("la baja es lógica y libera a los técnicos de la cuadrilla")
    void bajaLiberaTecnicos() {
        Cuadrilla c = cuadrilla(1L, "Sur");
        when(cuadrillaRepository.findById(1L)).thenReturn(Optional.of(c));

        service.delete(1L);

        verify(cuadrillaTecnicoRepository).deleteByCuadrillaId(1L);
        assertThat(c.getDeletedAt()).isNotNull();
        verify(cuadrillaRepository).save(c);
    }
}
