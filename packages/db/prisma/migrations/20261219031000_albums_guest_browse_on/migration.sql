-- Guests can see all photos: on for every existing album (the default for new ones since 20261219030000).
UPDATE "albums" SET "guest_browse" = true WHERE "guest_browse" = false;
