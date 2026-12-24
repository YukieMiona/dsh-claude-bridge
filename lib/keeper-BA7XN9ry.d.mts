//#region src/keeper.d.ts
/** Lines kept per queue while unacknowledged or detached; the oldest go first. */
declare const KEEPER_BUFFER_LINES = 20000;
/** `sun_path` is 108 bytes on Linux and 104 elsewhere, terminator included. */
declare const KEEPER_SOCKET_PATH_MAX: number;
interface KeeperSpec {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: Readonly<Record<string, string>>;
  readonly sessionId: string;
  /** The proxy Claude starts with, null for none, for the region check of a
   *  later Host (region-gate.ts). It can hold a password: like `env` it is on
   *  the disk only until the keeper starts, and then goes out in the hello. */
  readonly proxy?: string | null;
  /** End Claude after this long with nobody attached and no output. Absent: never. */
  readonly orphanMs?: number;
  /** Socket path; absent means `<dir>/keeper.sock`. */
  readonly sock?: string;
}
/** What `keeper.json` records, for the boot that finds this keeper. */
interface KeeperInfo {
  readonly pid: number;
  readonly claudePid: number | undefined;
  readonly sessionId: string;
  /** Fixed at start; a record rewritten at exit must not look newer than a live keeper. */
  readonly startedAt: number;
  readonly exit: {
    readonly code: number | null;
    readonly signal: string | null;
  } | null;
  readonly endedBy: 'client' | 'child' | 'keeper-crash' | 'orphan' | null;
}
/** The keeper body, run in the directory the plugin prepared. Exits 78 when
 *  the socket path is too long or cannot be bound. */
declare function runKeeper(dir: string): void;
//#endregion
export { runKeeper as a, KeeperSpec as i, KEEPER_SOCKET_PATH_MAX as n, KeeperInfo as r, KEEPER_BUFFER_LINES as t };
//# sourceMappingURL=keeper-BA7XN9ry.d.mts.map