# Supporting document storage

The standard Replit sidecar provides storage authentication and signed URLs.
The Django adapter passes its own placeholder project ID to the Google client,
so it does not depend on the shared `GOOGLE_CLOUD_PROJECT=replit-objstore` hint
that the retired Node client needed. The hint is harmless; it is not a real
project identifier for project-scoped Google APIs.

`DEBUG=True python manage.py storage_smoke` verifies signed upload, stat and
prefix read, the private copy and its owner, refusal to replace an accepted
file, download, and cleanup against the configured storage. It writes a tiny
fictional file and removes both staging and finalized copies. Storage is
chosen by `DOCUMENT_STORAGE` (`replit`, `s3`, `gcs` or `local`).

Completed attachments are copied to a different object key after validation,
so an unexpired upload URL cannot overwrite accepted bytes. Files are private,
and download routes require both database ownership and the storage ACL.
Size/type/signature checks are not malware scanning or official approval.
