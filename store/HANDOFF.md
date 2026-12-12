# store

Progress lives in the **spesa** Supabase project (ref `btvqqtewuefuipeoqlou`), tables `chess_*` in `public` (spesa's public schema was empty on 12 Dec). Never the Shoresh project.

- `store/schema.sql`: `chess_keys(hash)`, `chess_attempts`, `chess_cards`, `chess_profile` (one row, id 1), function `chess_key_ok()` (sha256 of header `x-chess-key` must be in `chess_keys`), RLS policies for anon on the three data tables, grants incl. `execute on chess_key_ok` (new Supabase projects don't grant it by default).
- Applied 12 Dec as migrations `chess_coach_tables` + `chess_key_check_execute`.
- Device key: plain value only in `.env` as `CHESS_DEVICE_KEY` (gitignored); its hash is the one row in `chess_keys`. Daniel types it once per device on the page. To replace it: new key → insert its sha256 hex into `chess_keys`, delete the old row.
- Checked 12 Dec from outside (REST, publishable key): no key / wrong key → empty reads, insert refused; a throwaway test key → read + insert work (test key and row deleted afterwards).
- Page side: `site/store.js` `makeStore({insert, storage})` save/flush with a localStorage queue `chess_queue`.

## Next
- live check with his key on GitHub Pages (Task 11)

---
## Log
- 2026-12-12 built (Task 8).
