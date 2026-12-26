import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeSQLiteDatabase, openSQLiteDatabase } from "@database/sqlite";
import {
	deleteSQLitePrefix,
	getSQLitePrefixSettings,
	resetSQLitePrefixSchemaState,
	setSQLitePrefix,
	setSQLitePrefixEnabled,
} from "@database/sqlitePrefixRepository";

let directory: string;

beforeEach(() => {
	closeSQLiteDatabase();
	resetSQLitePrefixSchemaState();
	directory = mkdtempSync(join(tmpdir(), "the-ug-prefix-"));
	openSQLiteDatabase({ path: join(directory, "bot.sqlite") });
});

afterEach(() => {
	closeSQLiteDatabase();
	resetSQLitePrefixSchemaState();
	rmSync(directory, { recursive: true, force: true });
});

describe("SQLite prefix repository", () => {
	it("returns null for a guild with no saved settings", () => {
		expect(getSQLitePrefixSettings("guild-1")).toBeNull();
	});

	it("stores and reads a custom prefix", () => {
		setSQLitePrefix("guild-1", "!");
		expect(getSQLitePrefixSettings("guild-1")).toMatchObject({
			guildId: "guild-1",
			prefix: "!",
			isEnabled: true,
		});
	});

	it("can clear a custom prefix so the configured default applies", () => {
		setSQLitePrefix("guild-1", "!");
		setSQLitePrefix("guild-1", null);
		expect(getSQLitePrefixSettings("guild-1")?.prefix).toBeNull();
	});

	it("preserves the prefix when changing whether prefix commands are enabled", () => {
		setSQLitePrefix("guild-1", "!");
		setSQLitePrefixEnabled("guild-1", false);
		expect(getSQLitePrefixSettings("guild-1")).toMatchObject({ prefix: "!", isEnabled: false });
	});

	it("upserts enabled state for a guild with no previous row", () => {
		setSQLitePrefixEnabled("guild-2", false);
		expect(getSQLitePrefixSettings("guild-2")).toMatchObject({ prefix: null, isEnabled: false });
	});

	it("deletes only the selected guild settings", () => {
		setSQLitePrefix("guild-1", "!");
		setSQLitePrefix("guild-2", "?");
		deleteSQLitePrefix("guild-1");
		expect(getSQLitePrefixSettings("guild-1")).toBeNull();
		expect(getSQLitePrefixSettings("guild-2")?.prefix).toBe("?");
	});
});
