import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const validEnv = {
  DB_HOST: 'db',
  DB_DATABASE: 'modboard',
  DB_USERNAME: 'modboard_app',
  DB_PASSWORD: 'secret',
};

describe('loadConfig', () => {
  it('aplica os valores padrão', () => {
    const config = loadConfig(validEnv);

    expect(config.port).toBe(3000);
    expect(config.logLevel).toBe('info');
    expect(config.uploadsDir).toBe('/var/modboard/uploads');
    expect(config.database).toEqual({
      host: 'db',
      port: 5432,
      database: 'modboard',
      username: 'modboard_app',
      password: 'secret',
    });
  });

  it('converte a porta do banco para número', () => {
    expect(loadConfig({ ...validEnv, DB_PORT: '6543' }).database.port).toBe(6543);
  });

  it('recusa configuração sem senha do banco, sem expor os valores', () => {
    const { DB_PASSWORD: _omitted, ...withoutPassword } = validEnv;

    expect(() => loadConfig(withoutPassword)).toThrow(/DB_PASSWORD/);
  });

  it('recusa nível de log desconhecido', () => {
    expect(() => loadConfig({ ...validEnv, LOG_LEVEL: 'verbose' })).toThrow(/LOG_LEVEL/);
  });
});
