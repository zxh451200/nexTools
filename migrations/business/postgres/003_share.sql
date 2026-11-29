-- 业务表 share（nexadmin add module 生成）。迁移里只建表，不写数据。
CREATE TABLE share (
  id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  code VARCHAR(255) NOT NULL DEFAULT '',
  kind VARCHAR(255) NOT NULL DEFAULT '',
  payload TEXT,
  hits INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(3) NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL,
  PRIMARY KEY (id)
);
CREATE INDEX idx_share_tenant ON share (tenant_id);
