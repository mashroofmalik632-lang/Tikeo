import React from 'react';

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
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('TIKEO ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-black text-white flex flex-col items-center justify-center px-6 text-center">
          <div className="max-w-sm w-full bg-[#121216] border border-white/10 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">
              Something went wrong
            </h2>
            <p className="text-sm text-zinc-400 break-words">
              {this.state.message.slice(0, 180)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-[#FE2C55] text-white font-semibold text-sm active:scale-[0.98] transition-transform"
            >
              Reload TIKEO
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
