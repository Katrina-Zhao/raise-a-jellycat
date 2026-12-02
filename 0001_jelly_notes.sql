CREATE TABLE jelly_notes (
  id TEXT PRIMARY KEY NOT NULL,
  room_id TEXT NOT NULL REFERENCES jelly_rooms(id),
  actor TEXT NOT NULL CHECK (actor IN ('giver','guest')),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 240),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX jelly_notes_room_time ON jelly_notes(room_id, created_at DESC);
