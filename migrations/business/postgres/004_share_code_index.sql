-- 短链按 code 查（匿名读接口的主路径）。只加索引，不动数据、不改列。
CREATE INDEX IF NOT EXISTS idx_share_code ON share (code);
