import { ArrowRight, Lock, AlertCircle, Loader2 } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { useAuth } from '../contexts/AuthContext';

const HERO_IMAGE = '/src/assets/images/hero_journal_desk_1798191107590.jpg';
const MORNING_IMAGE = '/src/assets/images/feature_morning_light_1798191107409.jpg';
const EVENING_IMAGE = '/src/assets/images/feature_evening_calm_1798191107928.jpg';

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#FFFFFF"
        d="M21.805 12.23c0-.72-.065-1.41-.186-2.07H12v3.92h5.5c-.24 1.28-.96 2.36-2.04 3.09v2.56h3.3c1.93-1.78 3.045-4.4 3.045-7.5z"
      />
      <path
        fill="#FFFFFF"
        fillOpacity="0.88"
        d="M12 22c2.76 0 5.075-.91 6.766-2.47l-3.3-2.56c-.915.61-2.085.98-3.466.98-2.665 0-4.92-1.8-5.725-4.22H2.86v2.64A9.997 9.997 0 0 0 12 22z"
      />
      <path
        fill="#FFFFFF"
        fillOpacity="0.72"
        d="M6.275 13.73A5.99 5.99 0 0 1 5.96 12c0-.6.11-1.18.315-1.73V7.63H2.86A9.997 9.997 0 0 0 2 12c0 1.61.385 3.14 1.06 4.37l3.215-2.64z"
      />
      <path
        fill="#FFFFFF"
        fillOpacity="0.95"
        d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.755 2 12 2A9.997 9.997 0 0 0 2.86 7.63l3.415 2.64C7.08 7.85 9.335 6.05 12 6.05z"
      />
    </svg>
  );
}

export function LandingPage() {
  const { signInWithGoogle, signingIn, authError, clearAuthError } = useAuth();

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#14171F] flex flex-col">
      {/* Top Bar Contract: Brand — 4 nav links — 1 primary action */}
      <header className="sticky top-0 z-30 bg-[#F7F8FA]/95 backdrop-blur-sm border-b border-[#E2E5EB]">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-serif text-xl font-semibold tracking-tight text-[#14171F] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F]"
          >
            Folio
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5A6272]">
            <a
              href="#practice"
              className="hover:text-[#14171F] transition-colors whitespace-nowrap shrink-0"
            >
              Practice
            </a>
            <a
              href="#modes"
              className="hover:text-[#14171F] transition-colors whitespace-nowrap shrink-0"
            >
              Modes
            </a>
            <a
              href="#privacy"
              className="hover:text-[#14171F] transition-colors whitespace-nowrap shrink-0"
            >
              Privacy
            </a>
            <a
              href="#archive"
              className="hover:text-[#14171F] transition-colors whitespace-nowrap shrink-0"
            >
              Archive
            </a>
          </nav>

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={signingIn}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F]"
          >
            {signingIn ? 'Signing in…' : 'Sign In'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-[1200px] mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#5A6272] tracking-wide mb-5">
                Private reflection journal
              </p>

              <h1
                className="font-serif font-semibold text-[#14171F] tracking-tight leading-[1.12] mb-6"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)' }}
              >
                A quiet place to think in full sentences.
              </h1>

              <p className="text-base text-[#4B5363] leading-[1.68] max-w-[46ch] mb-8">
                Write unhurried journal entries, talk through tangled ideas across multiple turns, and return to distilled summaries stored privately under your Google account.
              </p>

              <div className="flex flex-col items-start gap-4">
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] disabled:opacity-65 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F]"
                >
                  {signingIn ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <GoogleMark />
                  )}
                  <span>{signingIn ? 'Opening Google Sign-In…' : 'Continue with Google'}</span>
                  {!signingIn && <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
                </button>

                <p className="text-xs text-[#5A6272]">
                  Federated Google Sign-In · No passwords stored · Isolated per user
                </p>

                {authError && (
                  <div
                    role="alert"
                    className="w-full max-w-md flex items-start gap-2.5 p-3.5 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="flex-1">
                      <p>{authError}</p>
                      <button
                        type="button"
                        onClick={clearAuthError}
                        className="mt-1.5 text-xs font-medium underline underline-offset-2 hover:text-[#7F1D1D]"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="h-full min-h-[300px] sm:min-h-[380px] rounded-xl overflow-hidden border border-[#E2E5EB] bg-[#EEF0F4]">
                <SafeImage
                  src={HERO_IMAGE}
                  alt="Open linen-bound journal and matte black fountain pen on an oak desk beside a window looking out at misty evergreen trees"
                  fallbackLabel="Folio Writing Desk"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-width 3-column discipline strip below hero split */}
          <div
            id="modes"
            className="mt-16 pt-10 border-t border-[#E2E5EB] grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10"
          >
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#14171F] mb-2">
                01. Reflect
              </h2>
              <p className="text-sm text-[#5A6272] leading-relaxed">
                Unpack a decision, a conversation, or the texture of your day. Folio mirrors back patterns and asks one grounded follow-up question.
              </p>
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#14171F] mb-2">
                02. Brainstorm
              </h2>
              <p className="text-sm text-[#5A6272] leading-relaxed">
                Shift any entry into an exploration session to surface practical angles, trade-offs, and next steps without losing the thread.
              </p>
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#14171F] mb-2">
                03. Summarize
              </h2>
              <p className="text-sm text-[#5A6272] leading-relaxed">
                Distill long multi-turn entries into key themes, tone shifts, and a single clear takeaway saved straight to your archive.
              </p>
            </div>
          </div>
        </section>

        {/* Practice Editorial Section */}
        <section id="practice" className="border-t border-[#E2E5EB] bg-white">
          <div className="max-w-[1200px] mx-auto px-6 py-20">
            <div className="max-w-2xl mb-12">
              <h2 className="font-serif text-3xl font-semibold tracking-tight text-[#14171F] mb-4">
                Built for morning clarity and evening review
              </h2>
              <p className="text-base text-[#5A6272] leading-relaxed">
                Every journal session stays organized as a calm, continuous thread you can pick up hours or weeks later.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-10">
              <article className="flex flex-col">
                <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E2E5EB] bg-[#EEF0F4] mb-5">
                  <SafeImage
                    src={MORNING_IMAGE}
                    alt="Morning window shadows falling across textured cold-press writing paper and a dark ceramic mug of black coffee"
                    fallbackLabel="Morning Pages"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-xs text-[#5A6272] mb-2">
                  Start unhurried · Multi-turn conversation
                </p>
                <h3 className="font-serif text-xl font-semibold text-[#14171F] mb-2">
                  Write freely, then follow the thread
                </h3>
                <p className="text-sm text-[#5A6272] leading-relaxed">
                  Begin with a rough paragraph or choose a starter prompt. Switch between Reflect, Brainstorm, and Summarize mid-entry as your thinking shifts.
                </p>
              </article>

              <article className="flex flex-col" id="archive">
                <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E2E5EB] bg-[#EEF0F4] mb-5">
                  <SafeImage
                    src={EVENING_IMAGE}
                    alt="Minimalist desk at dusk illuminated by a brushed steel lamp over stacked cloth-bound notebooks"
                    fallbackLabel="Private Archive"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-xs text-[#5A6272] mb-2">
                  End grounded · Searchable personal history
                </p>
                <h3 className="font-serif text-xl font-semibold text-[#14171F] mb-2">
                  Return to what actually mattered
                </h3>
                <p className="text-sm text-[#5A6272] leading-relaxed">
                  Browse past entries by date, search across titles and previews, filter by mode, and save concise session summaries for effortless recall.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Privacy Section */}
        <section id="privacy" className="border-t border-[#E2E5EB] bg-[#F7F8FA]">
          <div className="max-w-[1200px] mx-auto px-6 py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#1E3A5F] mb-3">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Privacy architecture</span>
                </div>
                <h2 className="font-serif text-3xl font-semibold tracking-tight text-[#14171F] mb-4">
                  Your entries belong strictly to you
                </h2>
                <p className="text-sm text-[#5A6272] leading-relaxed">
                  Folio is engineered around strict user isolation so reflections never leak across accounts and passwords are never collected.
                </p>
              </div>

              <div className="lg:col-span-7 divide-y divide-[#E2E5EB] border-t border-b border-[#E2E5EB]">
                <div className="py-5 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-6">
                  <dt className="text-sm font-medium text-[#14171F]">Identity</dt>
                  <dd className="sm:col-span-2 text-sm text-[#5A6272] leading-relaxed">
                    Google Sign-In handles authentication directly through Firebase Authentication. No email-and-password forms are stored.
                  </dd>
                </div>
                <div className="py-5 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-6">
                  <dt className="text-sm font-medium text-[#14171F]">Storage isolation</dt>
                  <dd className="sm:col-span-2 text-sm text-[#5A6272] leading-relaxed">
                    Database rules bind every journal and message path to your verified account ID. Other signed-in users are blocked from reading or listing your entries.
                  </dd>
                </div>
                <div className="py-5 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-6">
                  <dt className="text-sm font-medium text-[#14171F]">Verified AI gateway</dt>
                  <dd className="sm:col-span-2 text-sm text-[#5A6272] leading-relaxed">
                    Prompts are processed through a protected server route that checks your session token before calling Gemini with stateless request handling.
                  </dd>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E5EB] bg-white">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm text-[#5A6272]">
            <span className="font-serif font-semibold text-[#14171F]">Folio</span>
            <span aria-hidden="true">·</span>
            <span>Private journaling powered by Gemini and Cloud Firestore</span>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={signingIn}
            className="text-sm font-medium text-[#1E3A5F] hover:text-[#162C49] underline underline-offset-4 transition-colors whitespace-nowrap"
          >
            Sign in to your journal
          </button>
        </div>
      </footer>
    </div>
  );
}
