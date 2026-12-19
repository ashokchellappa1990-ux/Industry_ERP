CREATE TABLE sessions (
    sid VARCHAR NOT NULL COLLATE "default",
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL
)
WITH (OIDS = FALSE);

ALTER TABLE sessions ADD CONSTRAINT sessions_pkey PRIMARY KEY (sid) NOT DEFERRABLE INITIALLY IMMEDIATE;

CREATE INDEX idx_sessions_expire ON sessions (expire);

COMMENT ON TABLE sessions IS 'Server-side web session store for express-session via connect-pg-simple. Column names (sid, sess, expire) follow the connect-pg-simple contract rather than the platform id/snake_case convention.';
