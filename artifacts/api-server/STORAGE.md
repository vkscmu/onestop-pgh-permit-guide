# Supporting document storage

The standard Replit sidecar provides storage authentication and signed URLs.
The shared, non-secret environment variable `GOOGLE_CLOUD_PROJECT=replit-objstore`
is an SDK initialization hint: the copied storage template supplies an empty
project ID and this environment cannot auto-discover one. Do not treat this
hint as a real project identifier for project-scoped Google APIs.

Without the hint, signed browser uploads can succeed while the Google client
fails reads/deletes with “Unable to detect a Project Id.” Keep the hint in the
shared environment so development and publishing receive it.

`tests/storage-smoke.ts` verifies upload, validation, owner-only access,
download, and cleanup using the configured environment. It writes a tiny
fictional file and removes both staging and finalized copies.

Completed attachments are copied to a different object key after validation,
so an unexpired upload URL cannot overwrite accepted bytes. Files are private,
and download routes require both database ownership and the storage ACL.
Size/type/signature checks are not malware scanning or official approval.
