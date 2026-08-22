// SQLite データ層(ENGINE.md §2.4 / STRATEGY §2.4 のデータモデル準拠)
// ORM は使わず薄いリポジトリ層のみ。JSON はテキストカラムに格納する。
import Database from "better-sqlite3";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Guide, ModelConfig } from "./types";
import type { EngineState } from "./engine/state-machine";

let _db: Database.Database | null = null;

/** DBファイルの格納ディレクトリ(環境変数 DATA_DIR、既定は ./data) */
function dataDir(): string {
  if (process.env.DATA_DIR) return process.env.DATA_DIR;
  // Vercel等のサーバレス環境では作業ディレクトリが読み取り専用のため /tmp を使う
  // (エフェメラル: インスタンス再起動でデータは消える。恒久運用は DATA_DIR を永続ボリュームに向けること)
  if (process.env.VERCEL) return "/tmp/kikitori-data";
  return path.join(process.cwd(), "data");
}

/** DBハンドルを取得(初回にスキーマ作成・シードを行う) */
export function getDb(): Database.Database {
  if (_db) return _db;
  const dir = dataDir();
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "kikitori.sqlite");
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  _db = db;
  return db;
}

/** スキーマ作成(冪等) */
function migrate(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS studies (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT '',
      audience TEXT NOT NULL DEFAULT '',
      guide_json TEXT NOT NULL,        -- Guide の JSON 文字列
      model_config TEXT NOT NULL,      -- ModelConfig の JSON 文字列
      status TEXT NOT NULL DEFAULT 'draft', -- draft | live | closed
      locale TEXT NOT NULL DEFAULT 'ja',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
      participant_token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active', -- active | done | abandoned
      state_json TEXT NOT NULL,        -- EngineState の JSON 文字列(進行状態はコードが管理)
      quality_flags TEXT NOT NULL DEFAULT '{}', -- 品質フラグの JSON 文字列
      started_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_study ON sessions(study_id);

    CREATE TABLE IF NOT EXISTS turns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      role TEXT NOT NULL,              -- moderator | participant | system
      content TEXT NOT NULL,
      question_key TEXT,               -- 対応する質問キー(該当する場合)
      probe_depth INTEGER NOT NULL DEFAULT 0,
      meta_json TEXT NOT NULL DEFAULT '{}', -- action / probe_axis / skipped など
      ts INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_turns_session ON turns(session_id);

    CREATE TABLE IF NOT EXISTS syntheses (
      id TEXT PRIMARY KEY,
      study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
      themes_json TEXT NOT NULL,
      quotes_json TEXT NOT NULL,
      report_md TEXT NOT NULL,
      model TEXT,
      token_cost TEXT NOT NULL DEFAULT '{}', -- コスト実績の JSON 文字列
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_syntheses_study ON syntheses(study_id);

    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      use_case TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      guide_json TEXT NOT NULL,
      tone TEXT NOT NULL DEFAULT 'friendly',
      locale TEXT NOT NULL DEFAULT 'ja'
    );
  `);
}

// ---- 型(行) ----

export interface StudyRow {
  id: string;
  title: string;
  purpose: string;
  audience: string;
  guide: Guide;
  model_config: ModelConfig;
  status: string;
  locale: string;
  created_at: number;
}

export interface SessionRow {
  id: string;
  study_id: string;
  participant_token: string;
  status: string;
  state: EngineState;
  quality_flags: Record<string, unknown>;
  started_at: number;
  updated_at: number;
}

export interface TurnRow {
  id: number;
  session_id: string;
  role: string;
  content: string;
  question_key: string | null;
  probe_depth: number;
  meta: Record<string, unknown>;
  ts: number;
}

export interface TemplateRow {
  id: string;
  use_case: string;
  title: string;
  description: string;
  guide: Guide;
  tone: string;
  locale: string;
}

// ---- Studies ----

export function createStudy(input: {
  title: string;
  purpose: string;
  audience: string;
  guide: Guide;
  model_config: ModelConfig;
  status?: string;
  locale?: string;
}): StudyRow {
  const db = getDb();
  const id = randomUUID();
  const now = Date.now();
  db.prepare(
    `INSERT INTO studies (id, title, purpose, audience, guide_json, model_config, status, locale, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.title,
    input.purpose,
    input.audience,
    JSON.stringify(input.guide),
    JSON.stringify(input.model_config),
    input.status ?? "draft",
    input.locale ?? input.guide.locale ?? "ja",
    now,
  );
  return getStudy(id)!;
}

export function getStudy(id: string): StudyRow | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM studies WHERE id = ?`).get(id) as any;
  return row ? mapStudy(row) : null;
}

export function listStudies(): StudyRow[] {
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM studies ORDER BY created_at DESC`).all() as any[];
  return rows.map(mapStudy);
}

export function updateStudy(
  id: string,
  patch: Partial<{
    title: string;
    purpose: string;
    audience: string;
    guide: Guide;
    model_config: ModelConfig;
    status: string;
    locale: string;
  }>,
): StudyRow | null {
  const existing = getStudy(id);
  if (!existing) return null;
  const db = getDb();
  const merged = {
    title: patch.title ?? existing.title,
    purpose: patch.purpose ?? existing.purpose,
    audience: patch.audience ?? existing.audience,
    guide: patch.guide ?? existing.guide,
    model_config: patch.model_config ?? existing.model_config,
    status: patch.status ?? existing.status,
    locale: patch.locale ?? existing.locale,
  };
  db.prepare(
    `UPDATE studies SET title=?, purpose=?, audience=?, guide_json=?, model_config=?, status=?, locale=? WHERE id=?`,
  ).run(
    merged.title,
    merged.purpose,
    merged.audience,
    JSON.stringify(merged.guide),
    JSON.stringify(merged.model_config),
    merged.status,
    merged.locale,
    id,
  );
  return getStudy(id);
}

export function deleteStudy(id: string): boolean {
  const db = getDb();
  const info = db.prepare(`DELETE FROM studies WHERE id = ?`).run(id);
  return info.changes > 0;
}

function mapStudy(row: any): StudyRow {
  return {
    id: row.id,
    title: row.title,
    purpose: row.purpose,
    audience: row.audience,
    guide: JSON.parse(row.guide_json),
    model_config: JSON.parse(row.model_config),
    status: row.status,
    locale: row.locale,
    created_at: row.created_at,
  };
}

// ---- Sessions ----

export function createSession(studyId: string, token: string, state: EngineState): SessionRow {
  const db = getDb();
  const id = randomUUID();
  const now = Date.now();
  db.prepare(
    `INSERT INTO sessions (id, study_id, participant_token, status, state_json, quality_flags, started_at, updated_at)
     VALUES (?, ?, ?, 'active', ?, '{}', ?, ?)`,
  ).run(id, studyId, token, JSON.stringify(state), now, now);
  return getSession(id)!;
}

export function getSession(id: string): SessionRow | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(id) as any;
  return row ? mapSession(row) : null;
}

export function getSessionByToken(token: string): SessionRow | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM sessions WHERE participant_token = ?`).get(token) as any;
  return row ? mapSession(row) : null;
}

export function listSessionsByStudy(studyId: string): SessionRow[] {
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM sessions WHERE study_id = ? ORDER BY started_at ASC`).all(studyId) as any[];
  return rows.map(mapSession);
}

export function updateSessionState(id: string, state: EngineState, status?: string): void {
  const db = getDb();
  const now = Date.now();
  if (status) {
    db.prepare(`UPDATE sessions SET state_json=?, status=?, updated_at=? WHERE id=?`).run(
      JSON.stringify(state),
      status,
      now,
      id,
    );
  } else {
    db.prepare(`UPDATE sessions SET state_json=?, updated_at=? WHERE id=?`).run(JSON.stringify(state), now, id);
  }
}

export function setSessionQualityFlags(id: string, flags: Record<string, unknown>): void {
  const db = getDb();
  db.prepare(`UPDATE sessions SET quality_flags=?, updated_at=? WHERE id=?`).run(
    JSON.stringify(flags),
    Date.now(),
    id,
  );
}

function mapSession(row: any): SessionRow {
  return {
    id: row.id,
    study_id: row.study_id,
    participant_token: row.participant_token,
    status: row.status,
    state: JSON.parse(row.state_json),
    quality_flags: JSON.parse(row.quality_flags),
    started_at: row.started_at,
    updated_at: row.updated_at,
  };
}

// ---- Turns ----

export function addTurn(input: {
  session_id: string;
  role: string;
  content: string;
  question_key?: string | null;
  probe_depth?: number;
  meta?: Record<string, unknown>;
}): TurnRow {
  const db = getDb();
  const now = Date.now();
  const info = db
    .prepare(
      `INSERT INTO turns (session_id, role, content, question_key, probe_depth, meta_json, ts)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.session_id,
      input.role,
      input.content,
      input.question_key ?? null,
      input.probe_depth ?? 0,
      JSON.stringify(input.meta ?? {}),
      now,
    );
  return getTurn(Number(info.lastInsertRowid))!;
}

export function getTurn(id: number): TurnRow | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM turns WHERE id = ?`).get(id) as any;
  return row ? mapTurn(row) : null;
}

export function listTurns(sessionId: string): TurnRow[] {
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM turns WHERE session_id = ? ORDER BY id ASC`).all(sessionId) as any[];
  return rows.map(mapTurn);
}

function mapTurn(row: any): TurnRow {
  return {
    id: row.id,
    session_id: row.session_id,
    role: row.role,
    content: row.content,
    question_key: row.question_key,
    probe_depth: row.probe_depth,
    meta: JSON.parse(row.meta_json),
    ts: row.ts,
  };
}

// ---- Syntheses ----

export function createSynthesis(input: {
  study_id: string;
  themes_json: unknown;
  quotes_json: unknown;
  report_md: string;
  model?: string;
  token_cost?: unknown;
}): string {
  const db = getDb();
  const id = randomUUID();
  db.prepare(
    `INSERT INTO syntheses (id, study_id, themes_json, quotes_json, report_md, model, token_cost, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.study_id,
    JSON.stringify(input.themes_json),
    JSON.stringify(input.quotes_json),
    input.report_md,
    input.model ?? null,
    JSON.stringify(input.token_cost ?? {}),
    Date.now(),
  );
  return id;
}

export function getLatestSynthesis(studyId: string): {
  id: string;
  study_id: string;
  themes: unknown;
  quotes: unknown;
  report_md: string;
  model: string | null;
  token_cost: unknown;
  created_at: number;
} | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM syntheses WHERE study_id = ? ORDER BY created_at DESC LIMIT 1`)
    .get(studyId) as any;
  if (!row) return null;
  return {
    id: row.id,
    study_id: row.study_id,
    themes: JSON.parse(row.themes_json),
    quotes: JSON.parse(row.quotes_json),
    report_md: row.report_md,
    model: row.model,
    token_cost: JSON.parse(row.token_cost),
    created_at: row.created_at,
  };
}

// ---- Templates ----

export function listTemplates(): TemplateRow[] {
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM templates ORDER BY id ASC`).all() as any[];
  return rows.map(mapTemplate);
}

export function upsertTemplate(t: {
  id: string;
  use_case: string;
  title: string;
  description: string;
  guide: Guide;
  tone: string;
  locale: string;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO templates (id, use_case, title, description, guide_json, tone, locale)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       use_case=excluded.use_case, title=excluded.title, description=excluded.description,
       guide_json=excluded.guide_json, tone=excluded.tone, locale=excluded.locale`,
  ).run(t.id, t.use_case, t.title, t.description, JSON.stringify(t.guide), t.tone, t.locale);
}

export function countTemplates(): number {
  const db = getDb();
  const row = db.prepare(`SELECT COUNT(*) AS n FROM templates`).get() as any;
  return row.n as number;
}

function mapTemplate(row: any): TemplateRow {
  return {
    id: row.id,
    use_case: row.use_case,
    title: row.title,
    description: row.description,
    guide: JSON.parse(row.guide_json),
    tone: row.tone,
    locale: row.locale,
  };
}
