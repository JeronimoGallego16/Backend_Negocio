# Scenarios domain

The scenarios domain manages sports venues and their parent-child hierarchy.
Tournament assignments are a separate feature so each module has a single
responsibility.

## Scenario fields and rules

Scenarios include a name, address, city, optional description, status, and
optional parent scenario. Status is `ACTIVE` or `INACTIVE`. A parent can contain
multiple child scenarios; each child can have one parent. Updates reject
relationships that would create a hierarchy cycle. The scenario response
includes capacity calculated as the sum of its active localities.

Scenarios can be deactivated with `PATCH /api/scenarios/:id` and
`{"status":"INACTIVE"}`. Permanent deletion through `DELETE /api/scenarios/:id`
is allowed only when the scenario has no children, tournament assignments, or
localities.

## Localities

Localities belong to one scenario and include a unique name within that
scenario, a controlled type (`GENERAL`, `NORTH`, `SOUTH`, `EAST`, `WEST`, `VIP`,
or `TRIBUNE`), optional description, positive capacity, and `ACTIVE` or
`INACTIVE` status. Their response includes the owning `scenarioId`. The
scenario's computed capacity sums only active localities.

| Method   | Route                                  | Purpose                                    |
| -------- | -------------------------------------- | ------------------------------------------ |
| `POST`   | `/api/localities`                      | Create a locality                          |
| `GET`    | `/api/localities`                      | List all localities                        |
| `GET`    | `/api/localities/scenario/:scenarioId` | List localities for a scenario             |
| `GET`    | `/api/localities/:id`                  | Read a locality                            |
| `PATCH`  | `/api/localities/:id`                  | Update or deactivate/reactivate a locality |
| `DELETE` | `/api/localities/:id`                  | Permanently delete a locality              |

The project does not yet include a ticketing domain or ticket-to-locality
relationship. Locality deletion therefore cannot currently validate ticket
usage; add that dependency check when ticketing is integrated. The database
foreign key prevents deleting a scenario while its localities exist.

## Routes

| Method   | Route                                                | Purpose                                     |
| -------- | ---------------------------------------------------- | ------------------------------------------- |
| `POST`   | `/api/scenarios`                                     | Create a scenario                           |
| `GET`    | `/api/scenarios`                                     | List scenarios                              |
| `GET`    | `/api/scenarios/:id`                                 | Read a scenario                             |
| `PATCH`  | `/api/scenarios/:id`                                 | Update scenario fields or status            |
| `DELETE` | `/api/scenarios/:id`                                 | Permanently delete an unreferenced scenario |
| `POST`   | `/api/tournament-scenarios`                          | Assign a scenario to a tournament           |
| `GET`    | `/api/tournament-scenarios`                          | List assignments, including withdrawn ones  |
| `GET`    | `/api/tournament-scenarios/:id`                      | Read an assignment                          |
| `GET`    | `/api/tournament-scenarios/tournament/:tournamentId` | List active scenarios for a tournament      |
| `GET`    | `/api/tournament-scenarios/scenario/:scenarioId`     | List active tournaments for a scenario      |
| `PATCH`  | `/api/tournament-scenarios/:id/withdraw`             | Withdraw an assignment and retain it        |
| `DELETE` | `/api/tournament-scenarios/:id`                      | Permanently delete a withdrawn assignment   |

Assignments use `ASSIGNED` and `WITHDRAWN` states. Repeating an active
tournament-scenario pair returns a conflict. Assigning a pair that was withdrawn
reactivates its existing record rather than creating a duplicate. A scenario
must be active to be assigned.

## Scheduling limitation

The current `Match` entity does not reference a scenario. Therefore this
increment cannot determine whether a scenario has scheduled matches when an
assignment is withdrawn or permanently deleted. Add and validate that
relationship when match scheduling is connected to venues.

## Database migration

The migrations create `scenarios`, `tournament_scenarios`, and `localities`,
including their foreign keys and uniqueness constraints. The application uses
`synchronize: false`; run pending migrations manually after configuring the
database:

```bash
npx typeorm-ts-node-commonjs migration:run -d typeorm.config.ts
```

To reverse the latest migration:

```bash
npx typeorm-ts-node-commonjs migration:revert -d typeorm.config.ts
```
