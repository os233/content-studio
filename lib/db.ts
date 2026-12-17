import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { seedDatabase } from "./seed";

type Db = Database.Database;

interface Migration {
  version: number;
  file: string;
}

const MIGRATIONS: readonly Migration[] = [{ version: 1, file: "001_init.sql" }];

type GlobalWithDb = typeof globalThis & {
  __contentStudioDb?: Db;
};

/** 可用 DATABASE_PATH 覆盖；默认落在项目根目录 data/content-studio.db。 */
export function resolveDatabasePath(): string {
  const configured = process.env.DATABASE_PATH?.trim();
  return configured
    ? path.resolve(configured)
    : path.join(process.cwd(), "data", "content-studio.db");
}

function openDatabase(): Db {
  const dbPath = resolveDatabasePath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");

  // DDL、版本号推进与首次示例数据放在同一事务里，失败则整体回滚。
  const install = db.transaction(() => {
    const current = Number(db.pragma("user_version", { simple: true }) ?? 0);
    for (const migration of MIGRATIONS) {
      if (migration.version <= current) {
        continue;
      }
      const sqlPath = path.join(
        process.cwd(),
        "db",
        "migrations",
        migration.file,
      );
      const sql = fs.readFileSync(sqlPath, "utf8");
      db.exec(sql);
      db.pragma(`user_version = ${migration.version}`);
      if (migration.version === 1) {
        seedDatabase(db);
      }
    }
  });
  install();

  return db;
}

/**
 * 单例连接。开发模式热更新时复用同一个句柄，避免重复打开 SQLite 文件。
 */
export function getDb(): Db {
  const globalRef = globalThis as GlobalWithDb;
  const cached = globalRef.__contentStudioDb;
  if (cached && cached.open) {
    return cached;
  }
  const db = openDatabase();
  globalRef.__contentStudioDb = db;
  return db;
}
