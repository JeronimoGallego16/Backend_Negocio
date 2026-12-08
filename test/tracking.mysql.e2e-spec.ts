import { randomUUID } from 'crypto';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { SpatialPositionsService } from '../src/spatial-positions/spatial-positions.service';
import { TrackingService } from '../src/spatial-positions/tracking.service';

const isolated = process.env.DB_NAME === 'backend_negocio_test';

(isolated ? describe : describe.skip)('Tracking with MySQL', () => {
  let dataSource: DataSource;
  let module: Awaited<ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>>;
  const suffix = randomUUID().replace(/-/g, '').slice(0, 16);
  const teamIds: number[] = [];
  let sportId: number | undefined;
  let tournamentId: number | undefined;
  let phaseId: number | undefined;
  let matchId: number | undefined;
  let playerId: number | undefined;
  let ballId: number | undefined;

  beforeAll(async () => {
    module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    dataSource = module.get(DataSource);
    const [{ db }] = await dataSource.query('SELECT DATABASE() AS db');
    if (db !== 'backend_negocio_test') throw new Error('Tests require backend_negocio_test');
    sportId = (await dataSource.query('INSERT INTO sports (name, description) VALUES (?, ?)',
      [`test-${suffix}`, 'test'])).insertId;
    tournamentId = (await dataSource.query(
      'INSERT INTO tournaments (name, modality, start_date, end_date, status, capacity, sport_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [`test-${suffix}`, 'test', '2026-01-01', '2027-01-01', 'OPEN', 10, sportId],
    )).insertId;
    phaseId = (await dataSource.query(
      'INSERT INTO phases (name, phase_order, tournament_id, phase_type) VALUES (?, ?, ?, ?)',
      ['test', 1, tournamentId, 'GROUP'],
    )).insertId;
    for (const team of ['home', 'away']) {
      teamIds.push((await dataSource.query('INSERT INTO teams (name, category) VALUES (?, ?)',
        [`test-${team}-${suffix}`, 'test'])).insertId);
    }
    matchId = (await dataSource.query(
      'INSERT INTO matches (duration, state, phase_id, home_team_id, away_team_id) VALUES (?, ?, ?, ?, ?)',
      ['90', 'ACTIVE', phaseId, teamIds[0], teamIds[1]],
    )).insertId;
    playerId = (await dataSource.query(
      'INSERT INTO players (name, last_name, birth_date, gender, email, identification, active) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['Ana', 'Ruiz', '2000-01-01', 'FEMALE', `${suffix}@example.invalid`, suffix, true],
    )).insertId;
    await dataSource.query(
      'INSERT INTO player_teams (player_id, team_id, start_date) VALUES (?, ?, ?)',
      [playerId, teamIds[0], '2000-01-01'],
    );
    ballId = (await dataSource.query('INSERT INTO balls (match_id, is_active) VALUES (?, ?)',
      [matchId, true])).insertId;
  }, 30000);

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      if (matchId !== undefined) {
        await dataSource.query('DELETE FROM spatial_positions WHERE match_id = ?', [matchId]);
        await dataSource.query('DELETE FROM balls WHERE match_id = ?', [matchId]);
        await dataSource.query('DELETE FROM matches WHERE match_id = ?', [matchId]);
      }
      if (playerId !== undefined) {
        await dataSource.query('DELETE FROM player_teams WHERE player_id = ?', [playerId]);
        await dataSource.query('DELETE FROM players WHERE player_id = ?', [playerId]);
      }
      for (const teamId of teamIds) await dataSource.query('DELETE FROM teams WHERE team_id = ?', [teamId]);
      if (phaseId !== undefined) await dataSource.query('DELETE FROM phases WHERE phase_id = ?', [phaseId]);
      if (tournamentId !== undefined) await dataSource.query('DELETE FROM tournaments WHERE tournament_id = ?', [tournamentId]);
      if (sportId !== undefined) await dataSource.query('DELETE FROM sports WHERE sport_id = ?', [sportId]);
      await module.close();
    }
  });

  it('saves a batch, restores current players and rejects new positions after finishing', async () => {
    if (matchId === undefined || playerId === undefined || ballId === undefined) throw new Error('Missing fixture');
    const positions = module.get(SpatialPositionsService);
    const tracking = module.get(TrackingService);
    await positions.createBatch([
      { matchId, playerId, x: 10, y: 20 },
      { matchId, ballId, x: 30, y: 40 },
    ]);
    const snapshot = await tracking.snapshot(matchId);
    expect(snapshot.players).toEqual([{ playerId, name: 'Ana Ruiz', teamId: teamIds[0] }]);
    expect(snapshot.positions).toHaveLength(2);
    expect(snapshot.sport.sportId).toBe(sportId);
    await dataSource.query('UPDATE matches SET state = ? WHERE match_id = ?', ['FINISHED', matchId]);
    await expect(positions.create({ matchId, ballId, x: 1, y: 1 })).rejects.toThrow('active match');
    expect(await dataSource.query('SELECT position_id FROM spatial_positions WHERE match_id = ?', [matchId]))
      .toHaveLength(2);
  });

  it('does not save positions when finishing commits while ingestion is waiting', async () => {
    if (matchId === undefined || ballId === undefined) throw new Error('Missing fixture');
    await dataSource.query('UPDATE matches SET state = ? WHERE match_id = ?', ['ACTIVE', matchId]);
    const runner = dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.query('UPDATE matches SET state = ? WHERE match_id = ?', ['FINISHED', matchId]);
      const ingestion = module.get(SpatialPositionsService).create({ matchId, ballId, x: 1, y: 1 });
      const settled = ingestion.then(() => 'saved', () => 'rejected');
      expect(await Promise.race([settled, new Promise((resolve) => setTimeout(() => resolve('waiting'), 150))]))
        .toBe('waiting');
      await runner.commitTransaction();
      expect(await settled).toBe('rejected');
      expect(await dataSource.query('SELECT position_id FROM spatial_positions WHERE match_id = ?', [matchId]))
        .toHaveLength(2);
    } finally {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      await runner.release();
    }
  });
});
