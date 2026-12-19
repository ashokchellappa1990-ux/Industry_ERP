No static `.sql` seed files are committed here yet. The one development seed this milestone
needs (a demo login) hashes a password with Argon2id, which a plain SQL file can't do without
duplicating the hashing logic — so it's implemented as
`backend/api-server/src/core/database/seed.ts` (`npm run seed` from `backend/api-server`)
instead. Add `.sql` files here for future seed data that doesn't need application-level hashing.
