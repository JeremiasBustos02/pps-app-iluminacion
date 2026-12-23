package com.dto;

/** RF-17: qué contestó EDEA. {@code resuelto} no tiene valor por defecto: si falta, el pedido se rechaza. */
public record RespuestaEdeaRequest(Boolean resuelto, String detalle) {
}
