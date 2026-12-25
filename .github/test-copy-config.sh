#!/usr/bin/env bash
# Writes QuranRecite-push/wrangler.test.toml: the server's settings under another name, for the test site only, with
# no nightly backup and its own bucket. Run in QuranRecite-push: test-copy-config.sh <workers.dev subdomain> [true for R2]
set -euo pipefail
sed -e '1s/^name = .*/name = "quran-recite-test"/' \
    -e "s#^ALLOWED_ORIGINS = .*#ALLOWED_ORIGINS = \"https://read-quran-test.$1.workers.dev\"#" \
    -e '/^\[triggers\]/d' -e '/^crons = /d' wrangler.toml > wrangler.test.toml
if [ "${2:-}" = "true" ]; then printf '\n[[r2_buckets]]\nbinding = "FILES"\nbucket_name = "quran-recite-test-files"\n' >> wrangler.test.toml; fi
# Never the live server's name, bucket or address.
if grep -vE '^#' wrangler.test.toml | grep -E 'quran-recite-push|"quran-recite-files"|github\.io'; then echo "still points at the live server"; exit 1; fi
