import "server-only";
import postgres from "postgres";

// 連線字串由 Vercel 環境變數提供（Neon 整合自動寫入 DATABASE_URL 或 POSTGRES_URL），不進 repo。
const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

type Sql = ReturnType<typeof postgres>;
const g = globalThis as unknown as { __allcomSql?: Sql; __allcomSchema?: Promise<void> };

export function dbConfigured() {
  return Boolean(url);
}

function client(): Sql {
  if (!url) throw new Error("資料庫尚未設定（DATABASE_URL）");
  // Neon 預設之 DATABASE_URL 經 PgBouncer（交易模式）連線，不使用 prepared statements
  g.__allcomSql ??= postgres(url, {
    max: 3,
    idle_timeout: 20,
    prepare: !/-pooler\./.test(url),
    onnotice: () => {},
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require",
  });
  return g.__allcomSql;
}

/** 首次使用時建立資料表（docs/projects-spec.md 第 2.1 節） */
async function ensureSchema(sql: Sql) {
  await sql`
    create table if not exists projects (
      code text primary key,
      name text not null,
      site text not null default '',
      floors text not null default '',
      total_area numeric,
      owner_staff text not null default '',
      note text not null default '',
      password_hash text not null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )`;
  await sql`
    create table if not exists project_reviews (
      project_code text not null references projects(code) on delete cascade,
      tool text not null,
      schema_version int not null,
      input jsonb not null,
      summary jsonb,
      updated_by text not null default '',
      updated_at timestamptz not null default now(),
      primary key (project_code, tool)
    )`;
  await sql`
    create table if not exists project_review_versions (
      id bigserial primary key,
      project_code text not null references projects(code) on delete cascade,
      tool text not null,
      name text not null,
      note text not null default '',
      schema_version int not null,
      input jsonb not null,
      summary jsonb,
      auto boolean not null default false,
      created_by text not null default '',
      created_at timestamptz not null default now()
    )`;
  await sql`create index if not exists project_review_versions_tool on project_review_versions (project_code, tool, created_at desc)`;
  // 設備清單（docs/equipment-list-spec.md 第 7 節）：每筆設備一列，多人同時填寫不互相覆蓋
  await sql`
    create table if not exists project_equipment (
      id bigserial primary key,
      project_code text not null references projects(code) on delete cascade,
      data jsonb not null,
      created_by text not null default '',
      created_at timestamptz not null default now(),
      updated_by text not null default '',
      updated_at timestamptz not null default now()
    )`;
  await sql`create index if not exists project_equipment_project on project_equipment (project_code)`;
  // 參考檔案（docs/project-files-spec.md 第 7 節）：檔案、各版次（含檔案內容）、留言
  await sql`
    create table if not exists project_files (
      id bigserial primary key,
      project_code text not null references projects(code) on delete cascade,
      tool text not null,
      title text not null,
      note text not null default '',
      created_by text not null default '',
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )`;
  await sql`create index if not exists project_files_project on project_files (project_code)`;
  await sql`
    create table if not exists project_file_versions (
      id bigserial primary key,
      file_id bigint not null references project_files(id) on delete cascade,
      version int not null,
      filename text not null,
      size int not null,
      data bytea not null,
      created_by text not null default '',
      created_at timestamptz not null default now(),
      unique (file_id, version)
    )`;
  // 版次說明（docs/project-files-spec.md 第 4A 節）
  await sql`alter table project_file_versions add column if not exists note text not null default ''`;
  await sql`
    create table if not exists project_file_comments (
      id bigserial primary key,
      file_id bigint not null references project_files(id) on delete cascade,
      version int not null,
      body text not null,
      created_by text not null default '',
      created_at timestamptz not null default now()
    )`;
  await sql`create index if not exists project_file_comments_file on project_file_comments (file_id, created_at)`;
  await sql`
    create table if not exists login_attempts (
      key text primary key,
      count int not null default 0,
      first_at timestamptz not null default now(),
      locked_until timestamptz
    )`;
}

export async function db(): Promise<Sql> {
  const sql = client();
  g.__allcomSchema ??= ensureSchema(sql).catch((e) => {
    g.__allcomSchema = undefined;
    throw e;
  });
  await g.__allcomSchema;
  return sql;
}
