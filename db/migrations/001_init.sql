-- Content Studio schema v1
-- 迁移版本通过 PRAGMA user_version 记录，由 lib/db.ts 在启动时事务化执行。

CREATE TABLE IF NOT EXISTS contents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL
    CHECK (length(trim(title)) BETWEEN 1 AND 200),
  platform TEXT NOT NULL
    CHECK (platform IN ('xiaohongshu', 'bilibili', 'wechat', 'douyin', 'youtube')),
  status TEXT NOT NULL DEFAULT 'idea'
    CHECK (status IN ('idea', 'writing', 'editing', 'scheduled', 'published')),
  script_body TEXT NOT NULL DEFAULT ''
    CHECK (length(script_body) <= 100000),
  tags TEXT NOT NULL DEFAULT '[]'
    CHECK (
      CASE
        WHEN json_valid(tags) THEN json_type(tags) = 'array'
        ELSE 0
      END
    ),
  scheduled_date TEXT
    CHECK (
      scheduled_date IS NULL
      OR (
        scheduled_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
        AND date(scheduled_date) IS scheduled_date
      )
    ),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contents_status_updated
  ON contents (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_contents_scheduled_date
  ON contents (scheduled_date);
CREATE INDEX IF NOT EXISTS idx_contents_platform
  ON contents (platform);

-- 每条内容最多一条流量记录；内容删除时级联删除，保留历史数据的完整性。
CREATE TABLE IF NOT EXISTS metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content_id INTEGER NOT NULL UNIQUE
    REFERENCES contents (id) ON DELETE CASCADE,
  views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
  likes INTEGER NOT NULL DEFAULT 0 CHECK (likes >= 0),
  comments INTEGER NOT NULL DEFAULT 0 CHECK (comments >= 0),
  favorites INTEGER NOT NULL DEFAULT 0 CHECK (favorites >= 0),
  updated_at TEXT NOT NULL
);
