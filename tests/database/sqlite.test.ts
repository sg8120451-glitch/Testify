import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	closeSQLiteDatabase,
	getSQLiteDatabase,
	openSQLiteDatabase,
	pingSQLiteDatabase,
	sqlitePath,
	withSQLiteTransaction,
} from "@database/sqlite";

let directory: string;
let path: string;

beforeEach(() => {
	closeSQLiteDatabase();
	directory = mkdtempSync(join(tmpdir(), "the-ug-sqlite-"));
	path = join(directory, "bot.sqlite");
});

afterEach(() => {
	closeSQLiteDatabase();
	rmSync(directory, { recursive: true, force: true });
});

describe("SQLite foundation", () => {
	it("resolves the configured database path", () => {
		expect(sqlitePath(path)).toBe(path);
	});

	it("opens the database and creates the migration ledger", () => {
		const db = openSQLiteDatabase({ path });

		expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get("schema_migrations"))
			.toBeDefined();
		expect(pingSQLiteDatabase()).toBe(true);
		expect(getSQLiteDatabase()).toBe(db);
	});

	it("reuses one connection for the same path", () => {
		expect(openSQLiteDatabase({ path })).toBe(openSQLiteDatabase({ path }));
	});

	it("rejects switching database paths while a connection is open", () => {
		openSQLiteDatabase({ path });
		expect(() => openSQLiteDatabase({ path: join(directory, "other.sqlite") })).toThrow(/already open/);
	});

	it("commits successful transactions", () => {
		withSQLiteTransaction((db) => {
			db.exec("CREATE TABLE sample (value TEXT NOT NULL)");
			db.prepare("INSERT INTO sample (value) VALUES (?)").run("saved");
		});

		expect(getSQLiteDatabase().prepare("SELECT value FROM sample").get()).toEqual({ value: "saved" });
	});

	it("rolls back a transaction when its callback throws", () => {
		expect(() =>
			withSQLiteTransaction((db) => {
				db.exec("CREATE TABLE rolled_back (value TEXT)");
				throw new Error("stop");
			}),
		).toThrow("stop");

		expect(
			getSQLiteDatabase()
				.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
				.get("rolled_back"),
		).toBeUndefined();
	});

	it("can close and reopen the database", () => {
		openSQLiteDatabase({ path });
		closeSQLiteDatabase();

		expect(pingSQLiteDatabase()).toBe(true);
	});
});
