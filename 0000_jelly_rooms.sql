CREATE TABLE jelly_rooms (
  id TEXT PRIMARY KEY NOT NULL,
  toy TEXT NOT NULL,
  pet_name TEXT NOT NULL,
  invite TEXT NOT NULL UNIQUE,
  giver_name TEXT NOT NULL,
  giver_key TEXT NOT NULL,
  guest_name TEXT,
  guest_key TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE jelly_care (
  id TEXT PRIMARY KEY NOT NULL,
  room_id TEXT NOT NULL REFERENCES jelly_rooms(id),
  actor TEXT NOT NULL CHECK (actor IN ('giver','guest')),
  kind TEXT NOT NULL CHECK (kind IN ('feed','hug','play','sleep')),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX jelly_care_room_time ON jelly_care(room_id, created_at DESC);
