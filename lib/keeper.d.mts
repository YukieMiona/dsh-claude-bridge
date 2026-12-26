//#region src/keeper.d.ts
/** Lines kept per queue while unacknowledged or detached; the oldest go first. */
declare const KEEPER_BUFFER_LINES = 20000;
/** `sun_path` is 108 bytes on Linux and 104 elsewhere, terminator included. */
declare const KEEPER_SOCKET_PATH_MAX: number;
interface KeeperOwner {
  readonly pid: number;
  readonly start: string | null;
  readonly home: string;
}
/** Linux stat field 22, in ticks since boot. The command can contain spaces and parentheses. */
declare function processStart(pid: number): string | null;
/** Whether `pid` still runs. An ended process that its parent has not collected
 *  keeps its PID and its start time: in a container without an init process
 *  that is each process whose parent ended, and it stays until the container ends. */
declare function processRuns(pid: number): boolean;
/** A missing start time cannot prove that a live PID changed hands. */
declare function keeperOwnership(owner: KeeperOwner, host: KeeperOwner): 'ours' | 'gone' | 'busy' | 'unknown' | 'foreign';
interface KeeperSpec {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: Readonly<Record<string, string>>;
  readonly sessionId: string;
  readonly owner?: KeeperOwner;
  /** End after this much silence or three such intervals without a Host. */
  readonly orphanMs?: number;
  /** Socket path; absent means `<dir>/keeper.sock`. */
  readonly sock?: string;
}
/** What `keeper.json` records, for the boot that finds this keeper. */
interface KeeperInfo {
  readonly owner?: KeeperOwner;
  readonly attached?: boolean;
  readonly keeperStart?: string | null;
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
export { KEEPER_BUFFER_LINES, KEEPER_SOCKET_PATH_MAX, KeeperInfo, KeeperOwner, KeeperSpec, keeperOwnership, processRuns, processStart, runKeeper };
//# sourceMappingURL=keeper.d.mts.map