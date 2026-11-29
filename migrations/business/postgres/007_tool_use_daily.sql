-- 后台统计面板：门户匿名使用量的「按天」聚合。
-- 只存日期 + 工具 ID + 次数，不含 IP / UA / 任何用户标识；写入失败不影响主计数。
CREATE TABLE IF NOT EXISTS biz_tool_use_daily (
  use_date DATE NOT NULL,
  tool_id BIGINT NOT NULL,
  use_count BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (use_date, tool_id)
);
