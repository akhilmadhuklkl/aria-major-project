ALTER TABLE messages ADD COLUMN channel TEXT;
ALTER TABLE messages ADD COLUMN external_message_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_channel_external
  ON messages(channel, external_message_id)
  WHERE channel IS NOT NULL AND external_message_id IS NOT NULL;
