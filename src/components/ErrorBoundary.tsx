import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMessage = 'Something unexpected happened while loading your journal.';
    if (error.message.includes('Quota exceeded')) {
      displayMessage = 'Your daily Firestore quota has been reached. Quotas reset at midnight Pacific time.';
    } else if (error.message.includes('Missing or insufficient permissions') || error.message.includes('PERMISSION_DENIED')) {
      displayMessage = 'Access to this journal record was blocked by your account privacy rules.';
    }
    return { hasError: true, message: displayMessage };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error.message);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F8FA] text-[#14171F] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E2E5EB] rounded-xl p-8">
            <div className="flex items-center gap-3 mb-4 text-[#B91C1C]">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h1 className="font-serif text-xl font-semibold text-[#14171F]">
                Unable to display this view
              </h1>
            </div>
            <p className="text-sm text-[#5A6272] leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F]"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reload workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
