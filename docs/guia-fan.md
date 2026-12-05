# Guía rápida: Fan (aficionado)

`Fan` representa el perfil de aficionado en `Backend_Negocio`. Su clave
primaria es `userId`, que identifica lógicamente al usuario de `ms_security`.
No existe una clave foránea entre las bases de datos.

| Propiedad TypeScript | Columna MySQL | Uso |
|---|---|---|
| `userId: string` | `user_id` (`BIGINT`, PK) | Identificador del usuario |
| `isActive: boolean` | `is_active` | Perfil activo o inactivo |
| `createdAt: Date` | `created_at` | Fecha de creación |
| `updatedAt: Date` | `updated_at` | Fecha de última actualización |

El `BIGINT` se maneja como **string** en la entidad. No hay un `fanId`
independiente ni datos personales como nombre o correo.

## Usar el perfil autenticado

Las rutas requieren JWT o cookie válidos y permiso en `ms_security`:

- `POST /api/fans/me`: crea el perfil activo; no requiere datos en el cuerpo.
- `GET /api/fans/me`: consulta el perfil propio.
- `PATCH /api/fans/me`: activa o desactiva con `{"isActive": false}`.

El guard obtiene el ID validado de `ms_security`; no lo tomes del cuerpo ni
de un JWT decodificado sin verificar. Crear un perfil duplicado devuelve
`409`; consultar uno inexistente devuelve `404`. `findOwn` puede devolver un
perfil inactivo: comprueba `isActive` si tu operación exige que esté activo.

## Relacionar otras entidades

Para **Apuesta**, **MétodoPagoAficionado** o **AficionadoEquipo**, si la regla
de negocio indica que el registro pertenece a un aficionado y se almacena en
la misma base, referencia `fans.user_id`. Ejemplo para una relación N:1:

```ts
@ManyToOne(() => Fan, { nullable: false, onDelete: 'RESTRICT' })
@JoinColumn({ name: 'fan_user_id', referencedColumnName: 'userId' })
fan!: Relation<Fan>;
```

La columna `fan_user_id` debe ser `BIGINT` y su FK debe crearse en la
migración correspondiente. Importa `Fan`, `Relation`, `ManyToOne` y
`JoinColumn`. Este ejemplo no define automáticamente las relaciones ni las
cardinalidades de las cuatro entidades: acuerden esas reglas, incluida la
relación de **MétodoPago**, según su diseño. Si están en otra base o
microservicio, usa un identificador lógico, no una FK entre bases.

Para buscar el perfil propio desde otro módulo NestJS, importa `FansModule`
y usa `FansService.findOwn(request.authenticatedUserId)`. La identidad debe
provenir del guard, no de un ID elegido por el cliente.

Antes de usarlo, aplica la migración de `fans` a la base correspondiente y
actualiza primero `ms_security` para que devuelva el `userId` validado. Hasta
ahora, las migraciones nuevas se aplicaron únicamente a la base de pruebas
aislada.
