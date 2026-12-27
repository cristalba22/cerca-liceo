#!/usr/bin/env bash
set -euo pipefail
umask 077

root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
mkdir "$root/bin" "$root/restore"
age-keygen -o "$root/identity.txt"
export BACKUP_AGE_RECIPIENT
BACKUP_AGE_RECIPIENT=$(age-keygen -y "$root/identity.txt")
export BACKUP_DB_URL='postgresql://fixture.invalid/postgres'
export BACKUP_STORAGE_ENDPOINT='https://fixture.invalid/storage/v1/s3'
export AWS_ACCESS_KEY_ID=fixture AWS_SECRET_ACCESS_KEY=fixture AWS_DEFAULT_REGION=us-west-2

cat > "$root/bin/supabase" <<'STUB'
#!/usr/bin/env bash
set -eu
while [[ "$1" != --file ]]; do shift; done
printf '%s\n' 'SELECT 1;' > "$2"
STUB
cat > "$root/bin/aws" <<'STUB'
#!/usr/bin/env bash
set -eu
case "$1" in
  s3) mkdir -p "$4/local"; printf 'fixture photo\n' > "$4/local/photo.jpg" ;;
  s3api) printf '%s\n' "${FIXTURE_REMOTE_COUNT:-1}" ;;
  *) exit 1 ;;
esac
STUB
chmod +x "$root/bin/supabase" "$root/bin/aws"
export PATH="$root/bin:$PATH"

bash scripts/backup-production.sh "$root/backup.tar.gz.age"
age -d -i "$root/identity.txt" "$root/backup.tar.gz.age" | tar -xz -C "$root/restore"
(cd "$root/restore" && sha256sum --check --quiet SHA256SUMS)
test -s "$root/restore/database/data.sql"
test -s "$root/restore/photos/local/photo.jpg"

if FIXTURE_REMOTE_COUNT=2 bash scripts/backup-production.sh "$root/incomplete.tar.gz.age"; then
  echo 'The backup accepted an incomplete photo copy.' >&2
  exit 1
fi
test ! -e "$root/incomplete.tar.gz.age"
echo 'Encrypted archive round trip and incomplete copy checks passed.'
