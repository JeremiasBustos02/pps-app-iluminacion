# Notificaciones al vecino (RF-12)

Avisos por mail y por WhatsApp cuando se crea un reclamo, cuando cambia de estado y cuando se registra la
reparación. **Los dos canales vienen apagados**: los avisos se escriben en el log y no sale nada.

## Cómo funciona

1. En la misma transacción que crea o cambia el reclamo se guarda una fila en `notificacion` por cada
   canal que el vecino aceptó (migración V17). Si el reclamo no se guarda, el aviso tampoco.
2. Cada 30 segundos un proceso aparte envía las pendientes. Un fallo de mail o de WhatsApp nunca afecta al
   reclamo: se reintenta a 1 min, 5 min, 30 min y 2 h, y al quinto fallo queda `FALLIDA`.
3. Antes de cada envío se vuelve a mirar el consentimiento. Si el vecino se dio de baja, queda `CANCELADA`.

- Al pasar a `RESUELTO` sale solo el aviso de reparación realizada, no también el de cambio de estado.
- Si hay un aviso sin enviar de un reclamo y llega otro, sale solo el último.
- El envío es "al menos una vez": si el servidor se corta justo después de enviar, ese aviso se puede repetir.
- `notificacion.enviada_por` dice con qué salió. `LOG` significa que fue simulado, así que al activar un
  canal no se mandan los avisos viejos.

Los textos están todos en `TextosNotificacion.java`.

## Privacidad

- El consentimiento es por canal, arranca sin marcar y guarda su fecha. Solo lo da el vecino, al registrarse o
  desde su perfil. Si el administrador le cambia el mail o el celular, el consentimiento de ese canal se borra.
- La baja se hace desde el perfil y cancela lo pendiente.
- Los avisos llevan solo el número de seguimiento y el estado.
- La tabla `notificacion` no guarda mails ni teléfonos, y en los logs y errores salen enmascarados.
- El consentimiento de WhatsApp habilita solo estos avisos: no usarlo para difusión ni para otro fin.

## Variables de entorno

Los secretos van solo en variables de entorno, nunca en el repositorio.

| Variable | Para qué | Por defecto |
|----------|----------|-------------|
| `NOTIFICACIONES_EMAIL_ENABLED` | Activa el envío real por mail | `false` |
| `NOTIFICACIONES_EMAIL_REMITENTE` | Dirección que figura como remitente | — |
| `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT` | Servidor SMTP | — |
| `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` | Credenciales SMTP (**secreto**) | — |
| `SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH`, `SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE` | `true` si el servidor lo pide | — |
| `NOTIFICACIONES_WHATSAPP_ENABLED` | Activa el envío real por WhatsApp | `false` |
| `NOTIFICACIONES_WHATSAPP_PHONE_NUMBER_ID` | Identificador del número en Meta (no es el teléfono) | — |
| `NOTIFICACIONES_WHATSAPP_TOKEN` | Token de acceso (**secreto**) | — |
| `NOTIFICACIONES_WHATSAPP_PLANTILLA_RECLAMO_CREADO` | Nombre de la plantilla de ese evento | — |
| `NOTIFICACIONES_WHATSAPP_PLANTILLA_ESTADO_CAMBIADO` | Nombre de la plantilla de ese evento | — |
| `NOTIFICACIONES_WHATSAPP_PLANTILLA_REPARACION_REALIZADA` | Nombre de la plantilla de ese evento | — |
| `NOTIFICACIONES_WHATSAPP_IDIOMA` | Código de idioma de las plantillas | `es_AR` |
| `NOTIFICACIONES_WHATSAPP_API_URL` | URL y versión de la API de Meta | `https://graph.facebook.com/v26.0` |
| `NOTIFICACIONES_INTERVALO_MS` | Cada cuánto se envían las pendientes | `30000` |

Si se activa un canal y falta un dato obligatorio, la aplicación no arranca y el error dice cuál.

## Pasar a producción

Conviene activar un canal por vez, primero en un entorno de prueba.

### Mail

1. Conseguir una cuenta SMTP del municipio y configurar SPF y DKIM en el dominio, para no caer en spam.
2. Cargar las variables, activar `NOTIFICACIONES_EMAIL_ENABLED=true` y probar con una cuenta propia.

### WhatsApp

> ⚠️ **El cliente de WhatsApp está probado solo contra un servidor simulado. Nunca se conectó con Meta.**
> Hay que validarlo con la cuenta real antes de activarlo para los vecinos.

1. Crear la cuenta de WhatsApp Business del municipio en Meta, con un número dedicado y un token permanente.
2. Registrar las tres plantillas y esperar a que Meta las apruebe: sin plantilla aprobada no se puede
   escribir primero a un vecino. Tienen que decir lo mismo que `TextosNotificacion.java`:

   | Evento | Texto |
   |--------|-------|
   | Reclamo creado | Recibimos tu reclamo de alumbrado {{1}}. Te vamos a avisar cuando haya novedades. Podés dejar de recibir estos avisos desde tu perfil. |
   | Cambio de estado | Tu reclamo de alumbrado {{1}} cambió de estado: {{2}}. Podés dejar de recibir estos avisos desde tu perfil. |
   | Reparación realizada | Se realizó la reparación de tu reclamo de alumbrado {{1}}. Podés dejar de recibir estos avisos desde tu perfil. |

   `{{1}}` es el número de seguimiento y `{{2}}`, el estado. Si cambia un texto, hay que cambiar los dos lados.
3. Revisar en la documentación de Meta que la versión de la API configurada siga vigente.
4. Validar con la cuenta real y teléfonos propios: que llegue cada una de las tres plantillas, que el formato
   `549…` del destinatario sea aceptado y que un token inválido deje la notificación en reintento.
5. Recién entonces activar `NOTIFICACIONES_WHATSAPP_ENABLED=true` en producción.

### Seguimiento

```sql
SELECT canal, estado, enviada_por, count(*) FROM notificacion GROUP BY 1, 2, 3 ORDER BY 1, 2;
```

Que figure `ENVIADA` significa que el servidor de mail o Meta aceptó el mensaje, no que el vecino lo recibió.

## Pendiente

- Confirmación de entrega y respuesta "BAJA" por WhatsApp (requieren un webhook).
- Link de baja directo en el mail.
- Política de retención de la tabla `notificacion`.
