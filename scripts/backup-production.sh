#!/usr/bin/env bash
set -euo pipefail
umask 077

output=${1:?Pass the destination .tar.gz.age file}
: "${BACKUP_DB_URL:?Missing PostgreSQL connection string}"
: "${BACKUP_STORAGE_ENDPOINT:?Missing Storage S3 endpoint}"
: "${BACKUP_AGE_RECIPIENT:?Missing age public recipient}"
: "${AWS_ACCESS_KEY_ID:?Missing Storage access key}"
: "${AWS_SECRET_ACCESS_KEY:?Missing Storage secret key}"
: "${AWS_DEFAULT_REGION:?Missing Storage region}"

case "$BACKUP_STORAGE_ENDPOINT" in
  https://*) ;;
  *) echo 'Storage backup requires an HTTPS endpoint.' >&2; exit 1 ;;
esac
case "$output" in
  *.tar.gz.age) ;;
  *) echo 'Use an encrypted .tar.gz.age destination.' >&2; exit 1 ;;
esac

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/database" "$work/photos"

echo 'Exporting database roles, schema and data.'
supabase db dump --remote="$BACKUP_DB_URL" --role-only --file "$work/database/roles.sql"
supabase db dump --remote="$BACKUP_DB_URL" --file "$work/database/schema.sql"
supabase db dump --remote="$BACKUP_DB_URL" --data-only --use-copy \
  --exclude storage.buckets_vectors --exclude storage.vector_indexes --file "$work/database/data.sql"
for file in roles schema data; do
  test -s "$work/database/$file.sql"
done

echo 'Copying Storage files.'
aws s3 sync s3://business-photos/ "$work/photos/" \
  --endpoint-url "$BACKUP_STORAGE_ENDPOINT" --only-show-errors
remote_count=$(aws s3api list-objects-v2 --bucket business-photos \
  --endpoint-url "$BACKUP_STORAGE_ENDPOINT" --query 'length(Contents || `[]`)' --output json)
local_count=$(find "$work/photos" -type f -printf '.' | wc -c)
if [[ "$remote_count" != "$local_count" ]]; then
  echo "Storage object count changed or the copy was incomplete: remote=$remote_count local=$local_count" >&2
  exit 1
fi
printf 'created_utc=%s\nphotos=%s\n' "$(date -u +%FT%TZ)" "$local_count" > "$work/backup-info.txt"

(
  cd "$work"
  find database photos -type f -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS
  sha256sum --check --quiet SHA256SUMS
)

echo 'Encrypting the archive.'
tar -C "$work" -czf - database photos backup-info.txt SHA256SUMS \
  | age -r "$BACKUP_AGE_RECIPIENT" -o "$work/backup.tar.gz.age"
test -s "$work/backup.tar.gz.age"
mv -- "$work/backup.tar.gz.age" "$output"
echo "Encrypted backup created with $local_count photos."
