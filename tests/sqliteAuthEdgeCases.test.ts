import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParametrixSqliteStore } from '../src/server/sqliteStore';

const ENV_KEY = 'PARAMETRIX_DB_PATH';
let previousDbPath: string | undefined;

afterEach(() => {
  if (previousDbPath === undefined) delete process.env[ENV_KEY];
  else process.env[ENV_KEY] = previousDbPath;
  previousDbPath = undefined;
});

describe('SQLite password migration and configuration edge cases', () => {
  it('falls back to the application data directory when no database path is configured', () => {
    previousDbPath = process.env[ENV_KEY];
    delete process.env[ENV_KEY];
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-db-default-'));
    const cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(tempDir);
    try {
      const store = new ParametrixSqliteStore();
      expect(fs.existsSync(path.join(tempDir, 'data', 'parametrix.sqlite'))).toBe(true);
      store.db.close();
    } finally {
      cwdSpy.mockRestore();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('adds password_salt when opening a database created with the legacy users schema', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-db-legacy-schema-'));
    const dbPath = path.join(tempDir, 'legacy-schema.sqlite');
    const legacyStore = new ParametrixSqliteStore(dbPath);
    legacyStore.db.exec('ALTER TABLE users DROP COLUMN password_salt');
    legacyStore.db.close();

    const migratedStore = new ParametrixSqliteStore(dbPath);
    const columns = migratedStore.db.prepare('PRAGMA table_info(users)').all() as { name: string }[];
    expect(columns.some((column) => column.name === 'password_salt')).toBe(true);
    migratedStore.db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('uses PARAMETRIX_DB_PATH when no constructor path is supplied', () => {
    previousDbPath = process.env[ENV_KEY];
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-db-env-'));
    const dbPath = path.join(tempDir, 'configured.sqlite');
    process.env[ENV_KEY] = dbPath;

    const store = new ParametrixSqliteStore();
    expect(fs.existsSync(dbPath)).toBe(true);
    store.db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('validates every demo credential before atomically creating any account', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-demo-seed-atomic-'));
    const dbPath = path.join(tempDir, 'atomic.sqlite');
    const keys = [
      'IX_DEMO_USERS_ENABLED',
      'IX_DEMO_CLIENT_PASSWORD',
      'IX_DEMO_CAM_PASSWORD',
      'IX_DEMO_LOGISTICS_PASSWORD',
      'IX_DEMO_SUPPLIER_PASSWORD',
      'IX_DEMO_COMPUTE_PASSWORD',
    ] as const;
    const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    try {
      process.env.IX_DEMO_USERS_ENABLED = 'true';
      keys.slice(1, -1).forEach((key, index) => {
        process.env[key] = `Demo-Password-For-Role-${index}-2026!`;
      });
      delete process.env.IX_DEMO_COMPUTE_PASSWORD;

      expect(() => new ParametrixSqliteStore(dbPath))
        .toThrow('IX_DEMO_COMPUTE_PASSWORD');

      delete process.env.IX_DEMO_USERS_ENABLED;
      const reopened = new ParametrixSqliteStore(dbPath);
      const demoAccounts = reopened.db.prepare(
        "SELECT id FROM users WHERE email LIKE '%@ix.local'",
      ).all();
      expect(demoAccounts).toHaveLength(0);
      reopened.db.close();
    } finally {
      keys.forEach((key) => {
        const value = previous[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      });
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('rolls back all demo accounts when a later insert fails inside the seed transaction', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-demo-seed-rollback-'));
    const dbPath = path.join(tempDir, 'rollback.sqlite');
    const keys = [
      'IX_DEMO_USERS_ENABLED',
      'IX_DEMO_CLIENT_PASSWORD',
      'IX_DEMO_CAM_PASSWORD',
      'IX_DEMO_LOGISTICS_PASSWORD',
      'IX_DEMO_SUPPLIER_PASSWORD',
      'IX_DEMO_COMPUTE_PASSWORD',
    ] as const;
    const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    try {
      const initial = new ParametrixSqliteStore(dbPath);
      initial.db.exec(`
        CREATE TRIGGER fail_cam_demo_user
        BEFORE INSERT ON users
        WHEN NEW.email = 'cam@ix.local'
        BEGIN
          SELECT RAISE(ABORT, 'forced seed failure');
        END;
      `);
      initial.db.close();

      process.env.IX_DEMO_USERS_ENABLED = 'true';
      keys.slice(1).forEach((key, index) => {
        process.env[key] = `Atomic-Demo-Password-${index}-2026!`;
      });
      expect(() => new ParametrixSqliteStore(dbPath)).toThrow('forced seed failure');

      delete process.env.IX_DEMO_USERS_ENABLED;
      const reopened = new ParametrixSqliteStore(dbPath);
      const partialAccounts = reopened.db.prepare(
        "SELECT id FROM users WHERE email IN ('cliente@ix.local', 'cam@ix.local')",
      ).all();
      expect(partialAccounts).toHaveLength(0);
      reopened.db.exec('DROP TRIGGER fail_cam_demo_user');
      reopened.db.close();
    } finally {
      keys.forEach((key) => {
        const value = previous[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      });
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('upgrades a valid legacy password hash to a unique random salt at login', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-legacy-password-'));
    const dbPath = path.join(tempDir, 'legacy.sqlite');
    const store = new ParametrixSqliteStore(dbPath);
    const profile = store.loginOrRegister({
      email: 'legacy@ix.test',
      provider: 'proprietary',
      password: 'legacy-password-123',
    });
    const legacySalt = 'parametrix_vuc_local_salt_v1';
    const legacyHash = crypto.scryptSync('legacy-password-123', legacySalt, 32).toString('hex');
    store.db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
      .run(legacyHash, '', profile.id);

    const authenticated = store.loginOrRegister({
      email: 'legacy@ix.test',
      provider: 'proprietary',
      password: 'legacy-password-123',
    });
    expect(authenticated.id).toBe(profile.id);

    const upgraded = store.db.prepare('SELECT password_hash, password_salt FROM users WHERE id = ?')
      .get(profile.id) as { password_hash: string; password_salt: string };
    expect(upgraded.password_salt).toMatch(/^[a-f0-9]{32}$/);
    expect(upgraded.password_hash).toBe(
      crypto.scryptSync('legacy-password-123', upgraded.password_salt, 32).toString('hex'),
    );
    expect(upgraded.password_hash).not.toBe(legacyHash);

    store.db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
      .run(legacyHash, '', profile.id);
    store.changePassword(profile.id, 'legacy-password-123', 'rotated-legacy-password-456');
    const rotated = store.db.prepare('SELECT password_hash, password_salt FROM users WHERE id = ?')
      .get(profile.id) as { password_hash: string; password_salt: string };
    expect(rotated.password_salt).toMatch(/^[a-f0-9]{32}$/);
    expect(rotated.password_hash).toBe(
      crypto.scryptSync('rotated-legacy-password-456', rotated.password_salt, 32).toString('hex'),
    );
    store.db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('rejects password changes for missing users, short replacements and incorrect current passwords', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-password-reject-'));
    const store = new ParametrixSqliteStore(path.join(tempDir, 'reject.sqlite'));
    const profile = store.loginOrRegister({
      email: 'owner@ix.test',
      provider: 'proprietary',
      password: 'current-password-123',
    });

    expect(() => store.changePassword('missing-user', 'x', 'replacement-password-123'))
      .toThrow('Usuário SQLite não encontrado.');
    expect(() => store.changePassword(profile.id, 'current-password-123', 'short'))
      .toThrow('pelo menos 12 caracteres');
    expect(() => store.changePassword(profile.id, 'incorrect-current-password', 'replacement-password-123'))
      .toThrow('Senha atual incorreta.');

    store.db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
      .run('', '', profile.id);
    expect(() => store.changePassword(profile.id, 'current-password-123', 'replacement-password-123'))
      .toThrow('Senha atual incorreta.');

    store.db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });
  it('returns only the persisted chat identity for an existing account', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-chat-identity-'));
    const store = new ParametrixSqliteStore(path.join(tempDir, 'identity.sqlite'));
    const profile = store.loginOrRegister({
      email: 'identity@ix.test',
      displayName: 'Identity Owner',
      provider: 'proprietary',
      password: 'identity-password-123',
      role: 'supplier',
    });

    expect(store.getChatSenderIdentity(profile.id)).toEqual({
      id: profile.id,
      email: 'identity@ix.test',
      displayName: 'Identity Owner',
      role: 'supplier',
    });
    expect(store.getChatSenderIdentity('')).toBeNull();
    expect(store.getChatSenderIdentity('missing-user')).toBeNull();

    store.db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

});