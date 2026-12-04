import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { migrate, openDatabase, schemaVersion } from '../db/index.ts';

const tables = (db: DatabaseSync): string[] =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as { name: string }[])
    .map(r => r.name);

describe('migrations', () => {
  it('creates the full schema on an empty database', () => {
    const db = openDatabase(':memory:');
    const names = tables(db);
    for (const expected of [
      'users', 'sessions', 'conversations', 'messages', 'agents', 'tasks',
      'plugins', 'connections', 'usage_events', 'schema_migrations'
    ]) {
      expect(names, expected).toContain(expected);
    }
    db.close();
  });

  it('records applied migrations', () => {
    const db = openDatabase(':memory:');
    const rows = db.prepare('SELECT id, name FROM schema_migrations ORDER BY id').all() as { id: number; name: string }[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[rows.length - 1].id).toBe(schemaVersion());
    db.close();
  });

  it('is idempotent — re-running applies nothing', () => {
    const db = openDatabase(':memory:');
    expect(migrate(db)).toBe(0);
    expect(migrate(db)).toBe(0);
    db.close();
  });

  it('enforces foreign keys with cascade deletes', () => {
    const db = openDatabase(':memory:');
    db.prepare('INSERT INTO users (id,email,password_hash,password_salt,display_name,created_at) VALUES (?,?,?,?,?,?)')
      .run('u1', 'a@b.com', 'h', 's', 'A', new Date().toISOString());
    db.prepare('INSERT INTO agents (id,user_id,name,model,created_at,updated_at) VALUES (?,?,?,?,?,?)')
      .run('a1', 'u1', 'Agent', 'openai:gpt-4o-mini', 'now', 'now');

    db.prepare('DELETE FROM users WHERE id = ?').run('u1');
    const remaining = db.prepare('SELECT COUNT(*) AS c FROM agents').get() as { c: number };
    expect(remaining.c).toBe(0);
    db.close();
  });

  it('rejects invalid enum values at the database level', () => {
    const db = openDatabase(':memory:');
    db.prepare('INSERT INTO users (id,email,password_hash,password_salt,display_name,created_at) VALUES (?,?,?,?,?,?)')
      .run('u2', 'b@c.com', 'h', 's', 'B', 'now');
    expect(() => {
      db.prepare('INSERT INTO tasks (id,user_id,title,prompt,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
        .run('t1', 'u2', 'x', 'y', 'not-a-status', 'now', 'now');
    }).toThrow();
    db.close();
  });

  it('enforces unique emails', () => {
    const db = openDatabase(':memory:');
    const insert = () => db.prepare(
      'INSERT INTO users (id,email,password_hash,password_salt,display_name,created_at) VALUES (?,?,?,?,?,?)'
    ).run(Math.random().toString(), 'dup@x.com', 'h', 's', 'D', 'now');
    insert();
    expect(insert).toThrow();
    db.close();
  });
});
