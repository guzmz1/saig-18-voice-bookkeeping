import fs from "node:fs";
import path from "node:path";

export function syncSqliteStore(dest: string, value: unknown): void {
  if (!dest.endsWith("taoxianju-db.json")) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sqlite = require("node:sqlite") as { DatabaseSync: new (p: string) => any };
    const dir = path.dirname(dest);
    fs.mkdirSync(dir, { recursive: true });
    const dbPath = path.join(dir, "taoxianju-db.sqlite");
    const con = new sqlite.DatabaseSync(dbPath);
    try {
      con.exec("PRAGMA journal_mode=WAL;");
      con.exec(`
        CREATE TABLE IF NOT EXISTS store_snapshots (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          updated_at TEXT NOT NULL,
          payload TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS audit_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          action TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
      `);
      const now = new Date().toISOString();
      con.prepare("INSERT INTO store_snapshots(updated_at, payload) VALUES(?,?)").run(now, JSON.stringify(value));
      con.prepare("INSERT INTO audit_log(action, created_at) VALUES(?,?)").run("ledger_save", now);
    } finally {
      con.close();
    }
  } catch {}
}
