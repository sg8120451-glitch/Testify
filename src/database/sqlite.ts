import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * SQLite foundation for THE UG's staged MongoDB migration.
 *
 * This module deliberately does not replace the existing repositories yet. Each repository
 * must be migrated and tested before the bot stops using MongoDB, otherwise existing server
 * data and features could silently disappear.
 */

export interface SQLiteOptions {
	path?: string;
}

let database: DatabaseSync | undefined;
let activePath: string | undefined;

export function sqlitePath(configuredPath = process.env.SQLITE_PATH): string {
	return resolve(configuredPath?.trim() || "./data/the-ug.sqlite");
}

/** Opens one process-wide database and applies the safety/performance settings used by the bot. */
export function openSQLiteDatabase(options: SQLiteOptions = {}): DatabaseSync {
	const path = sqlitePath(options.path);

	if (database !== undefined) {
		if (activePath !== path) {
			throw new Error(
				`SQLite is already open at "${activePath}". Close it before opening a different database.`,
			);
		}
		return database;
	}

	mkdirSync(dirname(path), { recursive: true });
	const connection = new DatabaseSync(path);

	try {
		connection.exec("PRAGMA foreign_keys = ON;");
		connection.exec("PRAGMA journal_mode = WAL;");
		connection.exec("PRAGMA synchronous = NORMAL;");
		connection.exec("PRAGMA busy_timeout = 5000;");
		connection.exec(`
			CREATE TABLE IF NOT EXISTS schema_migrations (
				version INTEGER PRIMARY KEY,
				name TEXT NOT NULL,
				applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
			);
		`);
	} catch (error) {
		connection.close();
		throw error;
	}

	database = connection;
	activePath = path;
	return connection;
}

/** Returns the active connection, opening the configured database on first use. */
export function getSQLiteDatabase(): DatabaseSync {
	return database ?? openSQLiteDatabase();
}

/** Runs a synchronous transaction and rolls it back if the callback throws. */
export function withSQLiteTransaction<T>(work: (db: DatabaseSync) => T): T {
	const db = getSQLiteDatabase();
	db.exec("BEGIN IMMEDIATE;");
	try {
		const result = work(db);
		db.exec("COMMIT;");
		return result;
	} catch (error) {
		db.exec("ROLLBACK;");
		throw error;
	}
}

/** A quick local health check suitable for startup diagnostics and the bot's status command. */
export function pingSQLiteDatabase(): boolean {
	try {
		const row = getSQLiteDatabase().prepare("SELECT 1 AS ok").get() as { ok?: number } | undefined;
		return row?.ok === 1;
	} catch {
		return false;
	}
}

/** Closes the process-wide connection, primarily for graceful shutdown and isolated tests. */
export function closeSQLiteDatabase(): void {
	if (database === undefined) return;
	database.close();
	database = undefined;
	activePath = undefined;
}
