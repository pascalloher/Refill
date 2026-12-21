#!/usr/bin/env bash
# Einmalig in der Google Cloud Shell ausführen (Projekt refill-bc364).
# Richtet Workload Identity Federation für GitHub Actions ein: kein dauerhafter Schlüssel.
set -euo pipefail

PROJECT=refill-bc364
REPO=pascalloher/Refill
REPO_ID=1504145785
OWNER_ID=11156078
POOL=github
PROVIDER=github

NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
gcloud config set project "$PROJECT" >/dev/null

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com \
  firebasehosting.googleapis.com firebaserules.googleapis.com firestore.googleapis.com

gcloud iam workload-identity-pools describe "$POOL" --location=global >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create "$POOL" --location=global --display-name="GitHub Actions"

gcloud iam workload-identity-pools providers describe "$PROVIDER" --location=global --workload-identity-pool="$POOL" >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" --location=global --workload-identity-pool="$POOL" \
    --display-name="GitHub $REPO" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id,attribute.environment=assertion.environment" \
    --attribute-condition="assertion.repository_id=='$REPO_ID' && assertion.repository_owner_id=='$OWNER_ID'"

POOL_PATH="projects/$NUMBER/locations/global/workloadIdentityPools/$POOL"

create_sa() {
  gcloud iam service-accounts describe "$1@$PROJECT.iam.gserviceaccount.com" >/dev/null 2>&1 || \
    gcloud iam service-accounts create "$1" --display-name="$2"
}
create_sa refill-deploy "Refill Deployment (main)"
create_sa refill-preview "Refill Vorschau (Pull Requests)"

DEPLOY_SA="refill-deploy@$PROJECT.iam.gserviceaccount.com"
PREVIEW_SA="refill-preview@$PROJECT.iam.gserviceaccount.com"

# Nur Jobs in der GitHub-Umgebung «production» bzw. «preview»; der Pool lässt ohnehin nur dieses Repository zu
# (über die Repository-ID, unabhängig vom Namen)
bind() {
  gcloud iam service-accounts add-iam-policy-binding "$1" --role=roles/iam.workloadIdentityUser \
    --member="principalSet://iam.googleapis.com/$POOL_PATH/attribute.environment/$2" >/dev/null
}
bind "$DEPLOY_SA" production
bind "$PREVIEW_SA" preview

# Frühere Bindungen über den Repository-Namen entfernen
for NAME in pascalloher/refill pascalloher/Refill; do
  gcloud iam service-accounts remove-iam-policy-binding "$DEPLOY_SA" --role=roles/iam.workloadIdentityUser \
    --member="principal://iam.googleapis.com/$POOL_PATH/subject/repo:$NAME:environment:production" >/dev/null 2>&1 || true
  gcloud iam service-accounts remove-iam-policy-binding "$PREVIEW_SA" --role=roles/iam.workloadIdentityUser \
    --member="principal://iam.googleapis.com/$POOL_PATH/subject/repo:$NAME:environment:preview" >/dev/null 2>&1 || true
done

# Deployment darf Regeln, Indizes und Hosting veröffentlichen, aber keine Daten lesen
for ROLE in roles/firebasehosting.admin roles/firebaserules.admin roles/datastore.indexAdmin roles/firebasestorage.viewer roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$DEPLOY_SA" --role="$ROLE" --condition=None >/dev/null
done
for ROLE in roles/firebasehosting.admin roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$PREVIEW_SA" --role="$ROLE" --condition=None >/dev/null
done

# Storage-Regeln lesen Firestore (Rollen, Upload-Kontingent): Rolle für den Storage-Dienstagenten
STORAGE_AGENT="service-$NUMBER@gcp-sa-firebasestorage.iam.gserviceaccount.com"
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$STORAGE_AGENT" \
  --role=roles/firebaserules.firestoreServiceAgent --condition=None >/dev/null \
  || echo "Hinweis: Storage zuerst in der Firebase-Konsole einrichten und das Skript dann nochmals ausführen."

echo
echo "In GitHub unter Settings → Secrets and variables → Actions → Variables eintragen:"
echo "  GCP_WIF_PROVIDER = $POOL_PATH/providers/$PROVIDER"
echo "  GCP_DEPLOY_SA    = $DEPLOY_SA"
echo "  GCP_PREVIEW_SA   = $PREVIEW_SA"
