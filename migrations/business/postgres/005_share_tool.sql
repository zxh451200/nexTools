-- 短链记录「来自哪个门户工具」：前端契约里 data.tool 要有真值，不能只在创建时回显。
-- 只加列，不动已有数据。
ALTER TABLE share ADD COLUMN IF NOT EXISTS tool VARCHAR(255) NOT NULL DEFAULT '';
