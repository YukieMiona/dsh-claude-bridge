import { c as CLAUDE_CODE_PRESET_ID } from "./constants-bs7lSBVE.mjs";
import "node:crypto";
import { join } from "node:path";
import { dshHomePath } from "@deepseek-ai/dsh-home-paths";
import { lstat, readFile, readdir, rm, rmdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
//#region src/preset-installer.ts
const MANAGED_PRESET_FILES = ["agent.cordis.yml", "preset.yml"];
/** Package specifier kept in the installed template. DSH Desktop 2.0.4 resolves
* it through the active profile package factory, so the preset route and client
* module share one Loader source. An absolute built entry would register a
* second source and make the Desktop renderer reject the plugin graph.
* Only plugin 0.1.57 and earlier wrote this template, under the package name of
* that time. The old name finds those files again, so it must stay. */
const PRESET_ROUTE_PACKAGE_SPECIFIER = "@norman-else/dsh-claude/preset-route";
var ManagedPresetConflictError = class extends Error {
	path;
	constructor(path) {
		super(`dsh-claude: refusing to overwrite user-modified preset file ${path}`);
		this.name = "ManagedPresetConflictError";
		this.path = path;
	}
};
function defaultManagedPresetPaths(dshHome) {
	const packageRoot = fileURLToPath(new URL("../", import.meta.url));
	return {
		sourceDir: join(packageRoot, "legacy-preset"),
		targetDir: dshHome === void 0 ? dshHomePath(".agent-presets", CLAUDE_CODE_PRESET_ID) : join(dshHome, ".agent-presets", CLAUDE_CODE_PRESET_ID)
	};
}
async function managedContents(paths) {
	return await Promise.all(MANAGED_PRESET_FILES.map(async (file) => {
		const source = await readFile(join(paths.sourceDir, file), "utf8");
		const nameRow = `name: '${PRESET_ROUTE_PACKAGE_SPECIFIER}'`;
		const legacyNameRow = `name: ${PRESET_ROUTE_PACKAGE_SPECIFIER}`;
		if (file !== "agent.cordis.yml" || !source.includes(nameRow)) return {
			file,
			content: source,
			legacy: [],
			isLegacy: () => false
		};
		return {
			file,
			content: source,
			legacy: [],
			isLegacy: (current) => current.includes("id: claude-code-route") && (current.includes(legacyNameRow) || current.replaceAll("\\", "/").includes("lib/preset-route.mjs"))
		};
	}));
}
async function readIfPresent(path) {
	try {
		return await readFile(path, "utf8");
	} catch (error) {
		if (error.code === "ENOENT") return void 0;
		throw error;
	}
}
/** Reject a target directory that is a symlink (or occupies the path as a file)
*  so the managed preset never writes through an attacker-controlled link. */
async function assertSafeTargetDirectory(targetDir) {
	try {
		const stat = await lstat(targetDir);
		if (!stat.isDirectory() || stat.isSymbolicLink()) throw new ManagedPresetConflictError(targetDir);
	} catch (error) {
		if (error.code === "ENOENT") return;
		throw error;
	}
}
async function removeManagedPreset(paths = defaultManagedPresetPaths()) {
	await assertSafeTargetDirectory(paths.targetDir);
	const expected = await managedContents(paths);
	const managedTargets = [];
	for (const { file, content, legacy, isLegacy } of expected) {
		const target = join(paths.targetDir, file);
		const current = await readIfPresent(target);
		if (current === void 0) continue;
		if (current !== content && !legacy.includes(current) && !isLegacy(current)) throw new ManagedPresetConflictError(target);
		managedTargets.push(target);
	}
	for (const target of managedTargets) await rm(target);
	try {
		if ((await readdir(paths.targetDir)).length === 0) await rmdir(paths.targetDir);
	} catch (error) {
		if (error.code !== "ENOENT") throw error;
	}
	return managedTargets.length > 0 ? "removed" : "absent";
}
//#endregion
export { removeManagedPreset };

//# sourceMappingURL=preset-installer-BV_M7APq.mjs.map