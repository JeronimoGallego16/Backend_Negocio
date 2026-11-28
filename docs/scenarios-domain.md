# Scenarios domain

The scenarios domain manages sports venues and their parent-child hierarchy.
Tournament assignments are a separate feature so each module has a single
responsibility.

## Scenario fields and rules

Scenarios include a name, address, city, optional description, status, and
optional parent scenario. Status is `ACTIVE` or `INACTIVE`. A parent can contain
multiple child scenarios; each child can have one parent. Updates reject
relationships that would create a hierarchy cycle.

Scenarios can be deactivated with `PATCH /api/scenarios/:id` and
`{"status":"INACTIVE"}`. Permanent deletion through `DELETE /api/scenarios/:id`
is allowed only when the scenario has no children or tournament assignments.

## Routes

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/scenarios` | Create a scenario |
| `GET` | `/api/scenarios` | List scenarios |
| `GET` | `/api/scenarios/:id` | Read a scenario |
| `PATCH` | `/api/scenarios/:id` | Update scenario fields or status |
| `DELETE` | `/api/scenarios/:id` | Permanently delete an unreferenced scenario |
| `POST` | `/api/tournament-scenarios` | Assign a scenario to a tournament |
| `GET` | `/api/tournament-scenarios` | List assignments, including withdrawn ones |
| `GET` | `/api/tournament-scenarios/:id` | Read an assignment |
| `GET` | `/api/tournament-scenarios/tournament/:tournamentId` | List active scenarios for a tournament |
| `GET` | `/api/tournament-scenarios/scenario/:scenarioId` | List active tournaments for a scenario |
| `PATCH` | `/api/tournament-scenarios/:id/withdraw` | Withdraw an assignment and retain it |
| `DELETE` | `/api/tournament-scenarios/:id` | Permanently delete a withdrawn assignment |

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

The migration creates `scenarios` and `tournament_scenarios`, including their
foreign keys and the unique tournament-scenario pair constraint. The
application uses `synchronize: false`; run the migration manually after
configuring the database:

```bash
npx typeorm-ts-node-commonjs migration:run -d typeorm.config.ts
```

To reverse the latest migration:

```bash
npx typeorm-ts-node-commonjs migration:revert -d typeorm.config.ts
```
