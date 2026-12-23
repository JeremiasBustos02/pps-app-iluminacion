package com.dto;

import java.util.List;

/** Una página de un listado. La primera página es la 1. */
public record PaginaDTO<T>(List<T> items, int pagina, int tamano, long total, int totalPaginas) {

    public static final int TAMANO_MAXIMO = 100;

    public static <T> PaginaDTO<T> de(List<T> items, int pagina, int tamano, long total) {
        return new PaginaDTO<>(items, pagina, tamano, total, (int) Math.ceilDiv(total, (long) tamano));
    }

    /** Valida lo que pidió el cliente y devuelve cuántas filas hay que saltear. */
    public static int desplazamiento(int pagina, int tamano) {
        if (tamano < 1 || tamano > TAMANO_MAXIMO) {
            throw new IllegalArgumentException("El tamaño de página tiene que estar entre 1 y " + TAMANO_MAXIMO);
        }
        long saltear = (pagina - 1L) * tamano;
        if (pagina < 1 || saltear > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("El número de página no es válido");
        }
        return (int) saltear;
    }
}
