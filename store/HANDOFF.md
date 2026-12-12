# store

Progress lives in the **spesa** Supabase project (ref `btvqqtewuefuipeoqlou`), tables `chess_attempts`, `chess_cards`, `chess_profile` (one row, id 1) in `public`. Never the Shoresh project.

- **Open access since 12 Dec 2026 (Daniel: "I want it open, I don't mind")**: policies `chess_*_open` allow the public (anon) key to read and write the three chess tables. No device key, no sign-in. Only the chess tables are open; spesa's own data is untouched. Migration `chess_open_access` dropped `chess_keys` and `chess_key_ok()`.
- `store/schema.sql` matches the database.
- Profile seeded 12 Dec: rating 1625 / RD 150 (his lichess puzzle rating).
- Page side: `site/store.js` — `makeStore` (queue first, then send), `fetchAll` (pages of 1000), `sessionStart`, `profileToSave`.

## Next
- nothing open

---
## Log
- 2026-12-12 built with a device key (Task 8); key removed the same day at his request.
