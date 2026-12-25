CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id);

CREATE TABLE IF NOT EXISTS pokemon_cards (
  id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  expansion_code VARCHAR(20) NOT NULL,
  expansion_name VARCHAR(100) NOT NULL,
  card_number INTEGER NOT NULL,
  category VARCHAR(30) NOT NULL,
  types TEXT[] NOT NULL DEFAULT '{}',
  rarity VARCHAR(60) NOT NULL,
  image_url TEXT,
  UNIQUE(expansion_code, card_number)
);

CREATE TABLE IF NOT EXISTS collection_entries (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id VARCHAR(32) NOT NULL REFERENCES pokemon_cards(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, card_id)
);

CREATE TABLE IF NOT EXISTS wishlist_entries (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id VARCHAR(32) NOT NULL REFERENCES pokemon_cards(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, card_id)
);

-- Safe to reapply to existing binders.
ALTER TABLE collection_entries ADD COLUMN IF NOT EXISTS note VARCHAR(200) NOT NULL DEFAULT '';
ALTER TABLE wishlist_entries ADD COLUMN IF NOT EXISTS note VARCHAR(200) NOT NULL DEFAULT '';
