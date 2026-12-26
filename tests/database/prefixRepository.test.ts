import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { INSTANCE_DEFAULTS, resetInstance, useInstance } from "@config/instance";
import { closeSQLiteDatabase, openSQLiteDatabase } from "@database/sqlite";
import { resetSQLitePrefixSchemaState } from "@database/sqlitePrefixRepository";
import {
	clearPrefixCache,
	getPrefix,
	getPrefixConfig,
	purgePrefix,
	setPrefix,
	setPrefixEnabled,
} from "@database/repositories/prefixRepository";

let directory: string;
let previousPath: string | undefined;

beforeEach(() => {
	closeSQLiteDatabase();
	clearPrefixCache();
	resetSQLitePrefixSchemaState();
	previousPath = process.env["SQLITE_PATH"];
	directory = mkdtempSync(join(tmpdir(), "the-ug-prefix-repository-"));
	process.env["SQLITE_PATH"] = join(directory, "bot.sqlite");
	openSQLiteDatabase();
	useInstance({ ...INSTANCE_DEFAULTS, defaultPrefix: "!" });
});

afterEach(() => {
	closeSQLiteDatabase();
	clearPrefixCache();
	resetSQLitePrefixSchemaState();
	resetInstance();
	if (previousPath === undefined) delete process.env["SQLITE_PATH"];
	else process.env["SQLITE_PATH"] = previousPath;
	rmSync(directory, { recursive: true, force: true });
});

describe("prefixRepository (SQLite)", () => {
	it("uses the configured default for a guild with no saved settings", async () => {
		expect(await getPrefixConfig("guild-1")).toEqual({ prefix: "!", isEnabled: true });
	});

	it("stores a custom prefix and reads it back", async () => {
		await setPrefix("guild-1", "?");
		expect(await getPrefix("guild-1")).toBe("?");
	});

	it("stores the configured default as no override", async () => {
		await setPrefix("guild-1", "?");
		await setPrefix("guild-1", "!");
		useInstance({ ...INSTANCE_DEFAULTS, defaultPrefix: "$" });
		clearPrefixCache();
		expect(await getPrefix("guild-1")).toBe("$");
	});

	it("keeps the current prefix when prefix commands are disabled", async () => {
		await setPrefix("guild-1", "?");
		expect(await setPrefixEnabled("guild-1", false)).toEqual({ prefix: "?", isEnabled: false });
		expect(await getPrefixConfig("guild-1")).toEqual({ prefix: "?", isEnabled: false });
	});

	it("enables prefix commands for a guild with no previous row", async () => {
		expect(await setPrefixEnabled("guild-2", false)).toEqual({ prefix: "!", isEnabled: false });
		expect(await setPrefixEnabled("guild-2", true)).toEqual({ prefix: "!", isEnabled: true });
	});

	it("purges only the selected guild's settings", async () => {
		await setPrefix("guild-1", "?");
		await setPrefix("guild-2", "$");
		await purgePrefix("guild-1");
		expect(await getPrefix("guild-1")).toBe("!");
		expect(await getPrefix("guild-2")).toBe("$");
	});
});
