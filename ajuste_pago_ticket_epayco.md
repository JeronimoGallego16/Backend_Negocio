# Ajuste del plan de implementación — pagos de Ticket con ePayco

## Objetivo evaluable

Implementar un flujo real de pago electrónico de un boleto usando ePayco (o una pasarela equivalente), en ambiente de pruebas/sandbox. La demostración debe evidenciar que:

1. El backend envía a ePayco el valor exacto que debe pagar el aficionado.
2. El usuario es redirigido al flujo de pago de ePayco y utiliza una tarjeta de prueba/ficticia proporcionada por la plataforma.
3. La pasarela procesa la transacción de prueba.
4. ePayco informa el resultado del pago y se genera el correo de confirmación correspondiente, según las capacidades y configuración del entorno de pruebas.
5. El backend verifica la confirmación de la pasarela y actualiza la base de datos del proyecto para dejar registrado el pago y el boleto adquirido.

**No basta con cambiar el estado del boleto desde Angular ni con mostrar un mensaje de pago exitoso.** La base de datos solo puede registrar `PAID` después de una confirmación auténtica y verificable de ePayco.

## Flujo obligatorio

```text
Angular
  │ solicita comprar boleto
  ▼
Backend_Negocio (NestJS)
  │ valida usuario, partido, localidad, cupo y precio
  │ crea boleto/orden en estado pendiente
  │ solicita/inicia transacción por el valor calculado en backend
  ▼
ePayco (sandbox)
  │ presenta checkout/formulario de pago
  │ usuario usa tarjeta de prueba de ePayco
  │ procesa la transacción
  ├──────────────► correo de confirmación de ePayco (si está habilitado)
  │
  │ notificación/respuesta de transacción al backend
  ▼
Backend_Negocio
  │ verifica firma/estado consultando o validando con ePayco
  │ comprueba referencia, monto, moneda y resultado
  │ actualiza el registro en MySQL
  ▼
Ticket queda PAID y se confirma la compra al usuario
```

## Tareas para implementar en Ticket

1. **Inspeccionar la documentación y configuración vigente de ePayco.** Confirmar el producto de checkout que se utilizará, el flujo sandbox, las credenciales de prueba, la moneda, los campos requeridos y el mecanismo oficial de confirmación (webhook/confirmación de transacción/consulta de estado). No inventar nombres de parámetros, URLs ni algoritmos de firma.
2. **Calcular el valor en el backend.** El frontend puede seleccionar partido, localidad y cantidad, pero no es autoridad para establecer el precio. El backend obtiene el precio válido desde los datos del proyecto y calcula el total. Nunca confiar en un monto enviado por Angular.
3. **Validar disponibilidad y reservar cupo.** Verificar que la localidad corresponda al escenario del partido y que haya capacidad disponible. La reserva debe proteger contra sobreventa concurrente y tener vencimiento si el pago no se completa.
4. **Crear la compra pendiente.** Guardar una referencia única de la operación y el boleto/orden en estado pendiente (`PENDING_PAYMENT` o el estado equivalente acordado). Guardar el monto, moneda y referencias necesarias para conciliar la transacción. Evitar crear dos boletos pagados por una misma operación.
5. **Iniciar el checkout.** El backend crea/inicia la transacción con ePayco usando el importe calculado. Devuelve al frontend únicamente los datos necesarios para abrir/redirigir al checkout. No exponer claves privadas ni secretos.
6. **Usar tarjetas de prueba.** Configurar el entorno sandbox de ePayco y documentar las tarjetas ficticias oficiales que se usarán en la demostración. No inventar números de tarjeta; obtenerlos de la documentación/cuenta de pruebas de ePayco.
7. **Procesar la confirmación en backend.** Implementar el endpoint de confirmación/notificación indicado por ePayco. Verificar autenticidad de la notificación con el mecanismo oficial y, cuando corresponda, consultar a ePayco el estado de la transacción desde el servidor.
8. **Validar antes de marcar pagado.** Comprobar al menos:
   - referencia de la transacción asociada a la compra pendiente;
   - estado final aprobado/aceptado según los estados oficiales de ePayco;
   - importe exacto esperado;
   - moneda esperada;
   - correspondencia entre la transacción y la orden/boleto;
   - autenticidad de la notificación o respuesta.
9. **Actualizar la base de datos de forma idempotente.** Solo tras la validación, actualizar la compra/boleto a `PAID`, almacenar el identificador y datos de conciliación necesarios y registrar la fecha de pago. Si ePayco reenvía la notificación, no duplicar boletos ni procesar dos veces el mismo pago.
10. **Gestionar fallos.** Si el pago es rechazado, cancelado o expira, registrar el resultado correspondiente y liberar la reserva según las reglas definidas. Un retorno del navegador a una página de “éxito” no prueba el pago.
11. **Correo de ePayco.** Habilitar/configurar, cuando el sandbox lo permita, el correo que ePayco envía al comprador tras la transacción aprobada. El correo sirve como evidencia visible para la demostración y confirmación al usuario, pero **no debe ser el mecanismo técnico que actualiza la base de datos**. La actualización debe dispararse por la notificación/confirmación servidor-a-servidor de ePayco, debidamente verificada. No intentar leer la bandeja de correo para decidir si el pago fue aprobado.
12. **Consultar el estado.** Crear un endpoint protegido para que el usuario consulte el estado de su compra/boleto. Este endpoint lee el estado persistido; no permite modificarlo.
13. **Pruebas.** Probar pago aprobado con tarjeta sandbox, pago rechazado, cancelación, notificación duplicada, monto alterado, referencia desconocida, notificación inválida y retorno del navegador sin confirmación del servidor.

## Estados sugeridos

Adaptar a las convenciones reales del proyecto y a los estados documentados por ePayco:

- `PENDING_PAYMENT`: compra creada, pago aún no confirmado.
- `PAID`: ePayco confirmó el pago aprobado y el backend verificó la transacción.
- `PAYMENT_FAILED`: pago rechazado/fallido.
- `CANCELLED`: compra cancelada.
- `EXPIRED`: reserva vencida sin pago confirmado.

No marcar `PAID` por:
- una petición REST normal enviada por Angular;
- un parámetro `success=true` en la URL de retorno;
- una captura de pantalla o correo reenviado por el usuario;
- una notificación sin verificar;
- una respuesta que no coincida en monto, moneda y referencia.

## Consideración sobre entidades y alcance

`Ticket` sigue siendo una de las cuatro entidades asignadas. No crear una entidad de apuestas ni modificarla para gestionar pagos. Si la integración requiere una tabla separada para órdenes/transacciones de pago, primero inspeccionar el alcance y la arquitectura del proyecto; preferir almacenar en `Ticket` los campos mínimos necesarios si el flujo es sencillo. Si se necesita una entidad adicional para garantizar trazabilidad, idempotencia o múltiples intentos de pago, explicar por qué y pedir confirmación antes de ampliar el alcance.

La integración debe implementarse en backend. Angular inicia el checkout y muestra el estado; no calcula el importe definitivo, no confirma pagos y no escribe `PAID`.

## Criterio de aceptación para la demostración

La demostración debe mostrar de extremo a extremo:

1. El usuario selecciona el boleto.
2. En las peticiones/logs se evidencia que NestJS calcula y envía a ePayco el importe correcto.
3. Se abre el checkout sandbox de ePayco.
4. El usuario paga con una tarjeta ficticia oficial de pruebas.
5. ePayco muestra la transacción aprobada y envía el correo de confirmación al comprador si esa función está disponible en el entorno sandbox.
6. ePayco envía su notificación/confirmación al backend.
7. NestJS verifica la transacción y actualiza MySQL.
8. Una consulta posterior demuestra que el boleto está `PAID`, con referencia de pago y fecha registrada.

**Importante:** si el sandbox no envía correos reales, documentar esa limitación y demostrar la confirmación de transacción de ePayco y la actualización de la base de datos. No simular el correo ni afirmar que se recibió si no ocurrió.
