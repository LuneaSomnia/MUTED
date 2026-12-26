import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0D18] text-[#F4F5FF] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#14182A] border border-white/10 p-6 space-y-4">
            <h2 className="text-xl font-semibold">Something interrupted your session</h2>
            <p className="text-sm text-[#B7BAD0] break-words">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 rounded-xl bg-[#8056FF] text-white text-sm font-medium hover:brightness-110 transition cursor-pointer"
            >
              Reload Muted
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
