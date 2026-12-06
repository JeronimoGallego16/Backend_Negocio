import { jest } from '@jest/globals';
import { QueryRunner, TableColumn } from 'typeorm';
import { AddExpectedMatchCount20261205000400 } from '../migrations/20261205000400-add-expected-match-count';

describe('AddExpectedMatchCount migration', () => {
  const migration = new AddExpectedMatchCount20261205000400();
  const query = jest.fn<QueryRunner['query']>();
  const addColumn = jest.fn<QueryRunner['addColumn']>();
  const runner = { query, addColumn } as QueryRunner;

  afterEach(() => {
    query.mockReset();
    addColumn.mockReset();
  });

  it('adds the nullable column when missing', async () => {
    query.mockResolvedValue([]);
    await migration.up(runner);
    expect(addColumn).toHaveBeenCalledWith('phases', expect.any(TableColumn));
    const column = addColumn.mock.calls[0][1] as TableColumn;
    expect(column).toMatchObject({ name: 'expected_match_count', type: 'int', isNullable: true });
  });

  it('preserves a compatible existing column and rejects incompatible ones', async () => {
    query.mockResolvedValueOnce([{ DATA_TYPE: 'int', IS_NULLABLE: 'YES' }]);
    await migration.up(runner);
    expect(addColumn).not.toHaveBeenCalled();
    query.mockResolvedValueOnce([{ DATA_TYPE: 'varchar', IS_NULLABLE: 'YES' }]);
    await expect(migration.up(runner)).rejects.toThrow('incompatible definition');
    expect(addColumn).not.toHaveBeenCalled();
  });
});
