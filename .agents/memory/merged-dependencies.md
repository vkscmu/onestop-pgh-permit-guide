---
name: Merged dependency synchronization
description: Distinguish stale installed dependencies from incorrect generated validator configuration.
---
After a project merge changes the dependency lockfile, synchronize installed
packages before changing generator compatibility settings.

**Why:** This workspace retained old dependency links after a merge upgraded
the validation library and generator. Generated validators then failed at
import time even though the merged generator configuration matched the new
catalog correctly.

**How to apply:** Compare the manifest/lockfile with the installed package
versions. Use a frozen-lockfile install to relink the approved versions, then
regenerate and check libraries. Do not downgrade the generator target merely
to match stale installed packages.
