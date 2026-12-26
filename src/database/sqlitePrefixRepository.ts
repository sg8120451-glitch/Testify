import { getSQLiteDatabase } from "@database/sqlite";

/** SQLite representation of the guild prefix settings. */
export interface SQLitePrefixSettings {
	guildId: string;
	prefix: string | null;
	isEnabled: boolean;
	createdAt: string;
	updatedAt: string;
}

let schemaReady = false;

/** Creates the table on first use; safe to call again after a process restart. */
export function ensureSQLitePrefixSchema(): void {
	if (schemaReady) return;

	getSQLiteDatabase().exec(`
		CREATE TABLE IF NOT EXISTS guild_prefixes (
			guild_id TEXT PRIMARY KEY NOT NULL,
			prefix TEXT,
			is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1)),
			created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
			updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
		);
	`);
	schemaReady = true;
}

function rowOf(row: Record<string, unknown> | undefined): SQLitePrefixSettings | null {
	if (row === undefined) return null;
	return {
		guildId: String(row.guild_id),
		prefix: row.prefix === null ? null : String(row.prefix),
		isEnabled: Number(row.is_enabled) === 1,
		createdAt: String(row.created_at),
		updatedAt: String(row.updated_at),
	};
}

export function getSQLitePrefixSettings(guildId: string): SQLitePrefixSettings | null {
	ensureSQLitePrefixSchema();
	return rowOf(getSQLiteDatabase().prepare("SELECT * FROM guild_prefixes WHERE guild_id = ?").get(guildId) as
		| Record<string, unknown>
		| undefined);
}

export function setSQLitePrefix(guildId: string, prefix: string | null): void {
	ensureSQLitePrefixSchema();
	getSQLiteDatabase()
		.prepare(`
			INSERT INTO guild_prefixes (guild_id, prefix)
			VALUES (?, ?)
			ON CONFLICT(guild_id) DO UPDATE SET
				prefix = excluded.prefix,
				updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
		`)
		.run(guildId, prefix);
}

export function setSQLitePrefixEnabled(guildId: string, isEnabled: boolean): void {
	ensureSQLitePrefixSchema();
	getSQLiteDatabase()
		.prepare(`
			INSERT INTO guild_prefixes (guild_id, is_enabled)
			VALUES (?, ?)
			ON CONFLICT(guild_id) DO UPDATE SET
				is_enabled = excluded.is_enabled,
				updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
		`)
		.run(guildId, isEnabled ? 1 : 0);
}

export function deleteSQLitePrefix(guildId: string): void {
	ensureSQLitePrefixSchema();
	getSQLiteDatabase().prepare("DELETE FROM guild_prefixes WHERE guild_id = ?").run(guildId);
}

/** Tests may reset this after closing and reopening the process-wide SQLite connection. */
export function resetSQLitePrefixSchemaState(): void {
	schemaReady = false;
}
