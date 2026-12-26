import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GuildPrefix } from "@database/models/prefix.schema";
import { migrateLegacyPrefixesToSQLite } from "@database/migrations/migratePrefixes";
import { closeSQLiteDatabase, openSQLiteDatabase } from "@database/sqlite";
import {
	getSQLitePrefixSettings,
	resetSQLitePrefixSchemaState,
	setSQLitePrefix,
} from "@database/sqlitePrefixRepository";
import { describeWithMongo } from "@tests/helpers/mongo";

let directory: string;

describeWithMongo("migrateLegacyPrefixesToSQLite", () => {
	beforeEach(() => {
		closeSQLiteDatabase();
		resetSQLitePrefixSchemaState();
		directory = mkdtempSync(join(tmpdir(), "the-ug-prefix-migration-"));
		openSQLiteDatabase({ path: join(directory, "bot.sqlite") });
	});

	afterEach(() => {
		closeSQLiteDatabase();
		resetSQLitePrefixSchemaState();
		rmSync(directory, { recursive: true, force: true });
	});

	it("imports existing guild prefixes and preserves enabled state", async () => {
		await GuildPrefix.create([
			{ guildId: "guild-custom", prefix: "?", isEnabled: false },
			{ guildId: "guild-default", isEnabled: true },
		]);

		expect(await migrateLegacyPrefixesToSQLite()).toEqual({ migrated: 2, skipped: false });
		expect(getSQLitePrefixSettings("guild-custom")).toMatchObject({ prefix: "?", isEnabled: false });
		expect(getSQLitePrefixSettings("guild-default")).toMatchObject({ prefix: null, isEnabled: true });
	});

	it("does not overwrite an existing SQLite row", async () => {
		await GuildPrefix.create({ guildId: "guild-1", prefix: "mongo", isEnabled: true });
		setSQLitePrefix("guild-1", "sqlite");

		expect(await migrateLegacyPrefixesToSQLite()).toEqual({ migrated: 0, skipped: false });
		expect(getSQLitePrefixSettings("guild-1")?.prefix).toBe("sqlite");
	});

	it("does not replay the MongoDB snapshot after the migration marker is written", async () => {
		await GuildPrefix.create({ guildId: "guild-1", prefix: "old", isEnabled: true });
		await migrateLegacyPrefixesToSQLite();
		await GuildPrefix.updateOne({ guildId: "guild-1" }, { $set: { prefix: "new" } }).exec();

		expect(await migrateLegacyPrefixesToSQLite()).toEqual({ migrated: 0, skipped: true });
		expect(getSQLitePrefixSettings("guild-1")?.prefix).toBe("old");
	});
});
