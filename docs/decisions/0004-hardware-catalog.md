# ADR 0004 · Provenance-backed hardware catalog

Status: Implemented for Phase 2.

Serve 24 normalized records from a pinned BuildCores OpenDB sample by default. The sample provides an immediately useful personal catalog with zero database calls. Keep a separate fictional demo catalog and an opt-in PostgreSQL reader. A new catalog backend implements the existing provider interface with bounded browsing and details.

Keep the normalized sample and upstream notices separate from application code. Treat the adapted sample as CC BY-NC-SA 4.0 and publish it with attribution. Accept real source records only from the reviewed revision and path manifest. Defer bulk ingestion until license scope, data quality, storage, and query plans are reviewed. [Pinned upstream notice](https://github.com/buildcores/buildcores-open-db/blob/7ce5f4628daed5f9c3cc0c6c8ea6fe63a0b5b012/NOTICE.md)

Store a Zod-validated specifications snapshot in PostgreSQL JSONB. Store relational columns for identity, category, source revision, search text, and normalized manufacturer and name. B-tree indexes cover dataset, category, and sortable facets. The substring query scans its selected dataset/category range, which is small for this sample. Evaluate a trigram index and keyset pagination before a substantially larger import.

Separate the public read role and the administrator role. The reader makes at most two bounded queries per browse. Coalesce identical reads within a warm instance with a short TTL, cap concurrent and per-minute database misses per instance, and apply a request timeout. These limits are best-effort within each instance. Use the bundled sample for a public high-traffic deployment where a shared quota store would be required for a strict project cap.

Persist non-sensitive drafts in browser storage. Catalog records are copied as snapshots so a draft survives backend changes. Compare only recorded evidence using four deterministic checks. Catalog source review is represented as provenance and does not establish full-build compatibility.
