import { GuildPrefix, type PrefixSettings } from "@database/models/prefix.schema";
import { getSQLiteDatabase, withSQLiteTransaction } from "@database/sqlite";
import { ensureSQLitePrefixSchema } from "@database/sqlitePrefixRepository";

/**
 * Copies the old MongoDB prefix settings once. Existing SQLite rows win, and the migration
 * marker is committed with the imported rows so a restart cannot replay stale Mongo data.
 */
export async function migrateLegacyPrefixesToSQLite(): Promise<{ migrated: number; skipped: boolean }> {
	const db = getSQLiteDatabase();
	ensureSQLitePrefixSchema();
	db.exec(`
		CREATE TABLE IF NOT EXISTS data_migrations (
			name TEXT PRIMARY KEY NOT NULL,
			applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
		);
	`);

	const alreadyApplied = db
		.prepare("SELECT name FROM data_migrations WHERE name = ?")
		.get("mongo-prefixes-to-sqlite-v1");
	if (alreadyApplied !== undefined) return { migrated: 0, skipped: true };

	const legacyRows = await GuildPrefix.find().lean<PrefixSettings[]>().exec();

	const migrated = withSQLiteTransaction((connection) => {
		const insert = connection.prepare(`
			INSERT OR IGNORE INTO guild_prefixes (guild_id, prefix, is_enabled)
			VALUES (?, ?, ?)
		`);
		let count = 0;
		for (const row of legacyRows) {
			const result = insert.run(row.guildId, row.prefix ?? null, row.isEnabled === false ? 0 : 1);
			count += Number(result.changes);
		}
		connection.prepare("INSERT INTO data_migrations (name) VALUES (?)").run("mongo-prefixes-to-sqlite-v1");
		return count;
	});

	return { migrated, skipped: false };
}
