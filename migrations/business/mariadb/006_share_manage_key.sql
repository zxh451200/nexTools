-- 无账号云同步要能覆盖同一条记录：创建时发一次的管理码存在这里。
-- 只加列，不动已有数据；历史记录该列留空，接口会拒绝对它们覆盖（不能把「无码」当成「放行」）。
ALTER TABLE share ADD COLUMN manage_key VARCHAR(64) NOT NULL DEFAULT '' AFTER payload;
