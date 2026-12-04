/** Applies pending migrations and reports the resulting schema version. */
import { openDatabase, schemaVersion, migrate } from './index.ts';
import { config } from '../lib/config.ts';

const db = openDatabase(config.databasePath);
const applied = migrate(db);
console.log(`[migrate] database: ${config.databasePath}`);
console.log(`[migrate] applied ${applied} migration(s); schema version ${schemaVersion()}`);
db.close();
