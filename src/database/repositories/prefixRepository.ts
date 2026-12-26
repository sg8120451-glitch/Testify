import { instanceConfig } from "@config/instance";
import { ReadCache } from "@database/readCache.util";
import {
	deleteSQLitePrefix,
	getSQLitePrefixSettings,
	resetSQLitePrefixSchemaState,
	setSQLitePrefix,
	setSQLitePrefixEnabled as writeSQLitePrefixEnabled,
} from "@database/sqlitePrefixRepository";

interface PrefixConfig {
	prefix: string;
	isEnabled: boolean;
}

/** Read on every message, so cached; a write forgets rather than sets, as two saves can answer out of order. */
const cache = new ReadCache<PrefixConfig>();

export async function getPrefixConfig(guildId: string): Promise<PrefixConfig> {
	return cache.read(guildId, async () => {
		const record = getSQLitePrefixSettings(guildId);
		return {
			prefix: record?.prefix ?? instanceConfig().defaultPrefix,
			// A server that has never touched the setting gets prefix commands on.
			isEnabled: record?.isEnabled ?? true,
		};
	});
}

export async function getPrefix(guildId: string): Promise<string> {
	return (await getPrefixConfig(guildId)).prefix;
}

/** The default is stored as nothing, so a server that is on it moves when the host changes it. */
export async function setPrefix(guildId: string, prefix: string): Promise<string> {
	try {
		setSQLitePrefix(guildId, prefix === instanceConfig().defaultPrefix ? null : prefix);
	} finally {
		cache.forget(guildId);
	}
	return prefix;
}

export async function setPrefixEnabled(guildId: string, isEnabled: boolean): Promise<PrefixConfig> {
	try {
		writeSQLitePrefixEnabled(guildId, isEnabled);
		const record = getSQLitePrefixSettings(guildId);
		return { prefix: record?.prefix ?? instanceConfig().defaultPrefix, isEnabled };
	} finally {
		cache.forget(guildId);
	}
}

export function clearPrefixCache(): void {
	cache.clear();
}

export async function purgePrefix(guildId: string): Promise<void> {
	try {
		deleteSQLitePrefix(guildId);
	} finally {
		cache.forget(guildId);
	}
}

/** Reset only the schema guard for isolated tests; the SQLite file remains untouched. */
export function resetPrefixRepositoryForTests(): void {
	cache.clear();
	resetSQLitePrefixSchemaState();
}
