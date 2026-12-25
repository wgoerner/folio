# Functional Test Walkthrough — Folio

Use these step-by-step manual or automated test cases to verify every visible user flow and backend boundary.

## 1. Landing Page & Navigation
1. Open the app while signed out.
   - **Expected**: Top bar displays `Folio`, four links (`Practice`, `Modes`, `Privacy`, `Archive`), and `Sign In`.
   - **Expected**: Hero split renders the headline, Google Sign-In CTA, and the desk photograph without clipping or overflow.
2. Click each nav anchor (`Practice`, `Modes`, `Privacy`, `Archive`).
   - **Expected**: Smoothly scrolls to the corresponding section.

## 2. Google Sign-In & Session Gate
1. Click **Continue with Google** (or header **Sign In**).
   - **Expected**: Opens the Firebase Google Sign-In popup.
2. Cancel/close the popup.
   - **Expected**: Returns cleanly to the landing page with no stuck loading spinner or scary error.
3. Complete sign-in with a verified Google account.
   - **Expected**: Transitions to the private journaling dashboard and shows your name/email in the sidebar footer.

## 3. Starting a New Journal Entry (Starter Prompt & Reflect Mode)
1. Click one of the starter prompt cards (`Unpack today`, `Explore a decision`, or `Weekly reset`).
   - **Expected**: Populates the composer textarea and selects the matching mode (`Reflect`, `Brainstorm`, or `Summarize`).
2. Edit or write a custom entry and press **Send** (or `Cmd/Ctrl + Enter`).
   - **Expected**: Displays `Thinking…` → `Saving…`.
   - **Expected**: Renders both your message (`You · Reflect · timestamp`) and Gemini's reply (`Folio · Reflect · timestamp`), creates a concise title, saves both turns atomically to Firestore, clears the draft only after save settles, and adds the new entry to the left archive sidebar.

## 4. Multi-Turn Conversation & Mode Switching
1. Switch the mode segmented control to **Brainstorm**.
2. Optionally choose a mood (`Thoughtful`, `Curious`, etc.) from the mood dropdown.
3. Send a follow-up question referencing the first message.
   - **Expected**: Gemini responds with context from earlier turns in the same thread and saves both new turns; turn counter in the sidebar increments.

## 5. On-Demand Entry Summary
1. Click **Summarize** in the top workspace header of an active entry with at least one turn.
   - **Expected**: Generates a structured summary (themes, tone, takeaway), saves it to the parent journal document, and displays the collapsible **Saved Summary** panel.
2. Click the **Saved Summary** header row to collapse and expand it.
   - **Expected**: Toggles visibility cleanly.
3. Click **Refresh Summary** after adding more turns.
   - **Expected**: Regenerates and updates the persisted summary.

## 6. Archive History, Search & Mode Filtering
1. Create a second journal entry in a different mode (e.g., `Brainstorm`).
2. Type a keyword from the first entry's title or preview into **Search entries…**.
   - **Expected**: Sidebar immediately narrows to matching entries.
3. Click the filter tabs (`All`, `Reflect`, `Ideas`, `Summarize`).
   - **Expected**: Filters entries strictly by mode; shows empty filter state with helpful message if none match.
4. Click a past entry.
   - **Expected**: Loads its full turn history and saved summary from Firestore.
5. Refresh the browser page (`F5`).
   - **Expected**: Persists auth session and reloads all previously saved journals from Cloud Firestore.

## 7. Rename & Delete Entry
1. Click the pencil icon beside the active journal title.
2. Type a new title and press `Enter` (or click the checkmark).
   - **Expected**: Updates the header title, sidebar title, and Firestore record.
3. Click the trash icon in the header.
   - **Expected**: Displays inline confirmation bar (`Cancel` / `Confirm Delete`) — never a browser `window.confirm`.
4. Click **Confirm Delete**.
   - **Expected**: Deletes the journal and its interactions subcollection from Firestore, removes it from the sidebar, and resets the canvas to `New Reflection`.

## 8. Failure Recovery & Input Preservation
1. Simulate an offline connection or rejected request before clicking **Send**.
   - **Expected**: Accessible error banner (`role="alert"`) appears, your draft remains intact in the textarea, and **Retry Send** / **Retry Save** is available.
2. If Gemini succeeds but Firestore write fails:
   - **Expected**: Banner offers **Retry Save**, committing the exact prompt and generated reply without losing text or re-calling Gemini.

## 9. Security & Cross-User Isolation Verification
1. Send an unauthenticated `POST /api/journal/reflect` request without an `Authorization` header.
   - **Expected**: Returns `401 Unauthorized`.
2. Send a `POST /api/journal/reflect` request with an invalid body (e.g., empty message or >12,000 chars).
   - **Expected**: Returns `400 Bad Request`.
3. Sign in with User B in a separate browser/incognito profile.
   - **Expected**: User B sees an empty archive and cannot read or list User A's documents under `/users/<userA>/journals`.

## 10. Sign Out & Responsive Layout
1. Resize viewport to mobile width (`~390px`).
   - **Expected**: Sidebar collapses into a slide-out menu opened via the top-left menu button; composer stays accessible without horizontal overflow.
2. Click the **Sign out** icon button in the sidebar footer.
   - **Expected**: Ends the session and returns cleanly to the landing page.
