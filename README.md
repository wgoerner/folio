# Folio — Private Reflection Journal

A user-authenticated private journaling and reflection web application built with **React**, **Express**, **Firebase Authentication (Google Sign-In)**, **Cloud Firestore**, and the **Gemini API** (`@google/genai` Interactions API).

## Features
- **Google Sign-In** via Firebase Authentication (no passwords collected or stored).
- **Strict per-user isolation** in Cloud Firestore with owner-bound security rules and verified email enforcement.
- **Multi-turn journaling** across three modes: **Reflect**, **Brainstorm**, and **Summarize**, with optional mood notes.
- **Server-side Gemini gateway** that verifies Firebase ID tokens before calling Gemini with a resilient fallback ladder (`gemini-helium` → `gemini-4-hydrogen` → `gemini-4-neon`).
- **Searchable archive** with mode filtering, saved entry summaries, inline title editing, deletion confirmation, and safe retry banners if a save fails.

---

## 1. Environment & Prerequisites
1. Install the [Google Cloud CLI (`gcloud`)](https://cloud.google.com/sdk/docs/install) and [Firebase CLI](https://firebase.google.com/docs/cli).
2. Authenticate and select your Google Cloud project:
   ```bash
   gcloud auth login
   gcloud config set project <YOUR_PROJECT_ID>
   ```
3. Enable the required Google Cloud APIs:
   ```bash
   gcloud services enable \
     run.googleapis.com \
     secretmanager.googleapis.com \
     firestore.googleapis.com \
     cloudbuild.googleapis.com
   ```
4. Configure local environment variables by copying `.env.example` to `.env` (never commit `.env` or hardcode API keys).

---

## 2. Secret Management Setup (Google Cloud Secret Manager)
Store `GEMINI_API_KEY` securely in Secret Manager and grant the Cloud Run runtime service account read-only access:

```bash
# Create and populate the secret
gcloud secrets create GEMINI_API_KEY --replication-policy="automatic"
echo -n "YOUR_API_KEY" | gcloud secrets versions add GEMINI_API_KEY --data-file=-

# Grant the default Cloud Run service account access to read the secret
gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --member="serviceAccount:YOUR_PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

---

## 3. Cloud Firestore & Security Rules
1. Provision a Cloud Firestore database in your Firebase project.
2. Ensure `firebase-applet-config.json` contains your project's public web Firebase config (`projectId`, `firestoreDatabaseId`, etc.).
3. Enforce strict user-isolated rules in `firestore.rules` (the repository includes hardened rules covering `/users/{userId}`, `/users/{userId}/journals/{journalId}`, and `/users/{userId}/journals/{journalId}/interactions/{interactionId}` with schema validation, size bounds, immutable ownership, and server timestamps).

   Minimal owner-isolation pattern for user interactions:
   ```javascript
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId}/interactions/{interactionId} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```
4. Deploy the rules:
   ```bash
   firebase deploy --only firestore:rules --project <YOUR_PROJECT_ID>
   ```
5. Review and audit `firestore.rules` before sharing the application broadly.

---

## 4. Local Development
```bash
npm install
npm run dev
```
The unified Express + Vite server listens on port `3000`.

---

## 5. Build & Deploy to Google Cloud Run
```bash
# Build client bundle and server entrypoint
npm run build

# Deploy from source with Secret Manager binding
gcloud run deploy folio-journal \
  --source . \
  --region <REGION> \
  --allow-unauthenticated \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest" \
  --set-env-vars="NODE_ENV=production,GOOGLE_CLOUD_PROJECT=<YOUR_PROJECT_ID>"
```

### Verification Labeling
Apply the required service label after deploying:

```bash
gcloud run services update <SERVICE_NAME> \
  --update-labels=dev-tutorial=cloud-run-ai-challenge \
  --region=<REGION>
```

---

## 6. Security Notes
- Never commit API keys, service account JSON files, or `.env`.
- Every protected `/api/journal/*` route verifies the caller's Firebase ID token (`Authorization: Bearer <token>`) and requires a verified email.
- All model outputs are rendered via React Markdown with raw HTML disabled and URL scheme validation.
- See `security_spec.md` for the complete list of data invariants and adversarial payload checks.
