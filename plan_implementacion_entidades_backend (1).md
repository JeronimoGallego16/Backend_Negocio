# PROMPT: Plan de implementación de mis entidades en Backend_Negocio

Actúa como ingeniero senior. Trabaja sobre el código existente. Antes de
modificar, inspecciona los archivos reales, convenciones, entidades,
DTO, módulos, rutas, configuración, migraciones y contratos entre
servicios. No inventes componentes ni reemplaces patrones existentes.
Implementa por etapas, con pruebas y documentación.

## 1. Contexto de arquitectura confirmado

-   `Backend_Negocio`: TypeScript, NestJS 12, Express, TypeORM,
    `class-validator`, Axios y MySQL. Es el backend del dominio
    deportivo; partidos, jugadores y anotaciones son módulos del mismo
    backend.
-   `ms_security`: Java 17, Spring Boot, Spring Security, OAuth2
    Resource Server/JWT, JPA y MySQL. Gestiona usuarios, autenticación,
    sesiones, roles y permisos.
-   Frontend: Angular 21, TypeScript, RxJS, Angular Material y Tailwind.
-   Notificaciones: Python/FastAPI; envío de correo mediante Gmail API.
-   La comunicación identificada es HTTP/REST. No se encontró
    implementación propia de WebSockets/Socket.IO, broker ni módulo de
    apuestas en los componentes inspeccionados.
-   `Backend_Negocio` usa prefijo `/api`, `ValidationPipe`, módulos
    NestJS, TypeORM, DTO, servicios y controladores. Respeta su
    estructura actual.
-   Existe `SecurityGuard` global en
    `src/common/guards/security.guard.ts`. Reenvía el JWT/cookie a
    `ms_security` mediante
    `POST /api/internal/security/permissions-validation`; si seguridad
    no responde, negocio falla cerrado.
-   `Player` actualmente no tiene `userId` ni relación implementada con
    `User`. Compartir correo no constituye relación.
-   `Match.state` es string/varchar, no asumir enum ni inventar valores.
-   No se encontró cliente de `Backend_Negocio` para consultar o crear
    usuarios en `ms_security`.
-   El documento de arquitectura describe una inspección estática de la
    copia local; verifica siempre el estado real del repositorio.

## 2. Alcance: solo mis cuatro entidades

Implementar en `Backend_Negocio`: 1. `Fan` (Aficionado). 2. `Ticket`
(Boleto). 3. `Ball` (Pelota). 4. `SpatialPosition` (Posición espacial).

No crear entidades propias para apuestas, anotaciones, partidos,
jugadores, usuarios, perfiles de seguridad ni localidades. Reutiliza
`Match`, `Player` y la entidad de localidad existente (primero descubre
su nombre real). Si no existe una entidad de localidad, informa el
bloqueo; no la inventes.

## 3. Relaciones y reglas

-   `Fan` --- `Ticket`: 1:N.
-   `Match` --- `Ticket`: 1:N.
-   `Location` --- `Ticket`: 1:N.
-   `Fan` --- `Match`: N:N mediante `Ticket`, sin crear otra relación
    N:N.
-   `Match` --- `Ball`: 1:1; `Ball.matchId` debe ser único.
-   `Match` --- `SpatialPosition`: 1:N.
-   `Player` --- `SpatialPosition`: 1:N.
-   `Ball` --- `SpatialPosition`: 1:N.
-   `User` --- `Fan` y `User` --- `Player`: asociaciones lógicas por
    `userId`, no FK físicas entre bases de datos.

`User` y `Profile` pertenecen a `ms_security`; `Fan` y `Player`, a
negocio. No crear relaciones TypeORM ni FK cross-service. No duplicar en
`Fan` datos personales de seguridad.

Cada `SpatialPosition` representa exactamente un jugador o la pelota: -
`matchId` obligatorio. - `playerId` nullable. - `ballId` nullable. -
`x`, `y` numéricos. - `recordedAt`. - Validar que exactamente uno de
`playerId` o `ballId` tenga valor. - Preferir coordenadas normalizadas
de 0 a 100, salvo que el proyecto ya establezca otro sistema. -
Comprobar pertenencia del jugador/bola al partido cuando el modelo lo
permita.

## 4. Plan por entidad

### A. Fan

Campos iniciales a contrastar con el código: `userId` (identificador
externo; evaluar como PK), `isActive`, `createdAt`, `updatedAt`.

Tareas: 1. Inspeccionar `User`/`Profile`, endpoints de `ms_security` y
entidad `Player`. 2. Crear entidad, DTO, mapper/repository si el patrón
los usa, servicio, controlador y módulo. 3. Implementar registro,
consulta, activación/desactivación y validaciones. 4. Verificar
existencia del usuario mediante endpoint interno/autorizado de
`ms_security`; nunca confiar en un `userId` enviado por el cliente. 5.
Permitir que una cuenta pueda tener `Fan`, `Player` o ambos, si esa es
la regla confirmada; no imponer exclusividad sin evidencia. 6. No copiar
nombre, correo, contraseña, teléfono ni datos personales a `Fan`. 7.
Proteger operaciones con autorización existente.

### B. Ticket

Campos iniciales a contrastar: `ticketId`, `fanId`/`userId` según el
identificador real, `matchId`, `locationId`, `code` único, `price`,
`status`, `createdAt`, `paidAt`. Referencias ePayco solo si la
integración real las requiere.

Tareas: 1. Inspeccionar entidades y reglas de partidos, localidades,
pagos y ePayco antes de decidir campos. 2. Crear entidad, DTO,
mapper/repository si aplica, servicio, controlador y módulo. 3.
Implementar creación y consultas por ID, aficionado, partido y
localidad. 4. Validar existencia de Fan, Match y Location;
disponibilidad/cupo y evitar sobreventa bajo concurrencia. 5. Definir
estados y transiciones reales. No marcar pagado por una petición simple
del frontend: confirmar mediante mecanismo backend existente o
documentar el punto de integración pendiente. 6. Permitir consultar
aficionados/correos de boletos válidos o pagados de un partido, según
regla funcional. Resolver correos desde `ms_security`; no duplicarlos en
`Fan`. 7. **Notificación por anotación:** el módulo `annotations`
existente dispara el evento al registrar anotación. `Ticket` solo
consulta destinatarios del partido. Integrar con FastAPI de
notificaciones desde backend si el contrato disponible lo permite. No
enviar correo desde la entidad ni Angular. No crear una entidad
Annotation propia.

### C. Ball

Campos iniciales: `ballId`, `matchId` único, `description` opcional solo
si aporta, `isActive`, `createdAt`.

Tareas: 1. Inspeccionar `Match` y su ciclo de vida. 2. Crear entidad,
DTO, mapper/repository si aplica, servicio, controlador y módulo. 3.
Permitir crear/consultar pelota por partido y obtener última
posición/historial mediante `SpatialPosition`. 4. Garantizar una sola
pelota por partido con restricción única en BD y validación de servicio.
5. Determinar si se crea automáticamente o mediante endpoint explícito
según flujo existente; documentar. 6. No implementar goles, física ni
simulación realista. Se requiere visualizar coordenadas cambiantes.

### D. SpatialPosition

Campos: `positionId`, `matchId`, `playerId` nullable, `ballId` nullable,
`x`, `y`, `recordedAt`.

Tareas: 1. Crear entidad, DTO, mapper/repository si aplica, servicio,
controlador y módulo. 2. Implementar ingesta y persistencia de
posiciones; consultas por partido, última posición y trayectorias por
jugador/bola. 3. Validar coordenadas y regla XOR (exactamente uno de
playerId/ballId). 4. Validar partido y pertenencia del jugador/bola
cuando aplique. 5. Añadir índices por partido, jugador, pelota y fecha
según consultas. 6. Crear migraciones con la estrategia existente; no
depender solo de `synchronize` en producción. 7. El productor será
Python; el backend valida, persiste y emite. Angular no genera las
coordenadas.

## 5. Requisito crítico: Python + WebSockets

**No se acepta una solución hecha únicamente en frontend.** La
evaluación exige que un script Python genere coordenadas aleatorias, las
mande al backend y que Angular las visualice obligatoriamente mediante
WebSockets.

Arquitectura objetivo:

``` text
Script Python --HTTP POST--> Backend_Negocio
                                  |
                         valida y persiste
                                  |
                         Gateway WebSocket
                                  |
                                  v
                             Angular
                       recibe y mueve pelota
```

Tareas obligatorias: 1. Implementar Gateway NestJS con Socket.IO o
tecnología compatible. Inspeccionar versiones y añadir dependencias
compatibles con NestJS 12; no asumir que ya están instaladas. 2. Definir
eventos y payloads tipados. Como mínimo, suscripción a partido y
actualización de posición. 3. Crear endpoint backend de ingesta para
Python. El servicio valida y persiste primero; solo después emite el
evento WebSocket. 4. Crear script Python ejecutable que genere
coordenadas aleatorias dentro del rango permitido y las envíe
periódicamente al endpoint. Configurar `matchId`, `ballId` (y `playerId`
cuando aplique), URL e intervalo. No incluir secretos en el código. 5.
Debe poder demostrarse movimiento continuo de la pelota sin simular
goles ni eventos reales. 6. En Angular, crear/adaptar servicio Socket.IO
y componente de visualización: conectar, suscribirse al partido y
representar las posiciones recibidas. Angular solo consume y dibuja; no
simula. 7. Limpiar listeners/suscripciones al cambiar de partido o
destruir componentes. 8. Configurar CORS/orígenes y transporte según
`main.ts` y entornos existentes. 9. Documentar cómo iniciar backend,
frontend y script, y cómo verificar la transmisión. 10. Añadir pruebas
de ingesta, validación, persistencia y emisión cuando sea viable.

**Criterio de aceptación:** Python envía coordenadas al backend; NestJS
las valida y persiste; NestJS las transmite por WebSocket; Angular
recibe los eventos y mueve la pelota en pantalla. Debe poder demostrarse
la petición Python, el procesamiento backend y la conexión/eventos
WebSocket. Una animación local de Angular no cumple.

## 6. JWT, Guard y autorización

No duplicar la verificación criptográfica de JWT en negocio ni confiar
en decodificar un token sin verificarlo.

Flujo requerido: 1. Cliente presenta el JWT/cookie conforme al mecanismo
actual. 2. `SecurityGuard`/mecanismo existente delega en `ms_security`
la validación de identidad y permisos. 3. Obtener `userId`/subject
únicamente desde una respuesta autenticada y confiable de `ms_security`.
4. Usar ese `userId` validado para buscar el perfil `Fan` o `Player` en
negocio y autorizar la operación. 5. Nunca tomar identidad autenticada
del body, query o parámetro. 6. Si `permissions-validation` solo
devuelve `allowed` y no identidad, inspeccionar `ms_security` y diseñar
la ampliación mínima y segura para devolver el identificador validado.
No inferirlo de un JWT no verificado. 7. Mantener fail-closed si no se
puede validar. 8. Reutilizar roles/permisos actuales; no crear otro
sistema de autenticación.

### ¿Apuestas y pelota comparten token?

No se encontró módulo de apuestas, por tanto no implementarlo ni asumir
su arquitectura. No crear token separado para pelota: los clientes
autenticados deben usar la misma credencial JWT/sesión de `ms_security`,
también en el handshake WebSocket, si apuestas pertenece al mismo
sistema de identidad. El Gateway valida esa credencial mediante
mecanismo confiable; nunca acepta un `userId` declarado por el cliente.
Compartir token no significa compartir permisos: pelota y apuestas deben
tener autorizaciones distintas. Si apuestas usa otro servicio/identidad,
detenerse y pedir su contrato antes de integrar.

## 7. Calidad, seguridad y pruebas

-   Revisar configuración TypeORM, entidades registradas y migraciones.
-   Crear migraciones para tablas, FK locales, índices, restricciones
    únicas y reglas soportadas por MySQL.
-   No crear FK físicas a `ms_security`.
-   Usar `class-validator`, errores y filtros existentes.
-   Proteger REST y WebSocket; no dejar Gateway abierto.
-   Probar: Fan inexistente, boleto sin cupo, duplicidad de pelota por
    partido, coordenadas fuera de rango, posición con ambos IDs o
    ninguno, permisos y usuario no autenticado.
-   Añadir pruebas unitarias e integración siguiendo `*.spec.ts`.
-   No duplicar datos personales, registrar secretos ni romper módulos
    existentes.
-   Modificar módulos ajenos solo para integración mínima imprescindible
    y explicar el motivo.

## 8. Orden de implementación

1.  Inspeccionar repositorios y reportar brechas; aún no programar.
2.  Confirmar `Match`, `Player`, `Location`, estados de partido,
    migraciones, guard, contratos `ms_security` y notificaciones.
3.  Resolver cómo obtener de forma segura el `userId` validado.
4.  Implementar `Fan`.
5.  Implementar `Ball`.
6.  Implementar `SpatialPosition`, migraciones y endpoint de ingesta.
7.  Implementar Gateway WebSocket con autenticación/autorización.
8.  Crear script Python de coordenadas aleatorias.
9.  Integrar Angular para recibir eventos y visualizar movimiento real.
10. Implementar `Ticket`, estados, cupos y consulta de destinatarios.
11. Integrar notificación desde flujo existente de anotaciones, sin
    poner esa responsabilidad en Ticket.
12. Ejecutar pruebas y documentar arranque/demo.

Trabaja en etapas pequeñas. Al cerrar cada etapa informa archivos
inspeccionados/modificados, decisiones, pruebas y pendientes. Si falta
un endpoint, contrato, entidad o regla, no lo inventes: explica el
bloqueo y pregunta antes de continuar.

## 9. Entregables y demo

-   Las cuatro entidades con DTO, servicios, controladores/módulos y
    migraciones.
-   Asociación lógica Fan--usuario por `userId` validado.
-   Ball 1:1 con Match.
-   SpatialPosition persistida y relacionada.
-   Gateway WebSocket autenticado y eventos documentados.
-   Script Python funcional que envía coordenadas aleatorias al backend.
-   Angular muestra las posiciones recibidas por socket.
-   Ticket permite consultar aficionados destinatarios de notificaciones
    por anotación.
-   Pruebas y README de ejecución.

**Demo imprescindible:** ejecutar Python, mostrar peticiones llegando a
NestJS, posiciones guardadas y eventos WebSocket recibidos por Angular
con la pelota moviéndose. No presentar una animación generada
exclusivamente en frontend como cumplimiento.
