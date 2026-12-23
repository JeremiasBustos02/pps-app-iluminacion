package com.enums;

public enum OrdenReclamos {
    /** Primero los que llevan más tiempo cargados. */
    ANTIGUEDAD,
    /** Primero los que vencen antes; al final, los que no tienen un plazo corriendo. */
    VENCIMIENTO,
    /** De mayor a menor prioridad y, a igual prioridad, por antigüedad. */
    PRIORIDAD,
    /** Primero los que esperan a EDEA hace más tiempo. */
    ESPERA_EDEA
}
