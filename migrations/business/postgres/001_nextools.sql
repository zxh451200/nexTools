-- 业务表 nextools（nexadmin add module 生成）。迁移里只建表，不写数据。
CREATE TABLE nextools (
  id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  name VARCHAR(255) NOT NULL DEFAULT '',
  category VARCHAR(64) NOT NULL DEFAULT '',
  icon VARCHAR(255) NOT NULL DEFAULT '',
  description TEXT,
  sort INT NOT NULL DEFAULT 0,
  status VARCHAR(64) NOT NULL DEFAULT '',
  created_at TIMESTAMP(3) NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL,
  PRIMARY KEY (id)
);
CREATE INDEX idx_nextools_tenant ON nextools (tenant_id);
