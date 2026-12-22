#!/usr/bin/env bash
# Einmalig in der Google Cloud Shell ausführen: tägliches Firestore-Backup und Löschschutz.
set -euo pipefail

PROJECT=refill-bc364
DATABASE='(default)'

if gcloud firestore backups schedules list --project="$PROJECT" --database="$DATABASE" --format=json | grep -q dailyRecurrence; then
  echo "Tägliches Backup ist schon eingerichtet."
else
  gcloud firestore backups schedules create --project="$PROJECT" --database="$DATABASE" --recurrence=daily --retention=14d
fi

gcloud firestore databases update --project="$PROJECT" --database="$DATABASE" --delete-protection

echo
gcloud firestore backups schedules list --project="$PROJECT" --database="$DATABASE"
