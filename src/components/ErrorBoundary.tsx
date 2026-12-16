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
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('VECTR UI ErrorBoundary caught error:', error, info.componentStack);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-[#090d16] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#101828]/95 border border-white/10 p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/35 flex items-center justify-center text-rose-300 font-black text-lg">
              !
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight text-white">
                VECTR Encountered an Error
              </h1>
              <p className="text-xs text-slate-400">
                Your session hit a snag. Reload to return to the arena.
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-300 bg-black/40 border border-white/10 rounded-xl p-3 break-words font-mono max-h-32 overflow-y-auto">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="w-full py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs uppercase tracking-wider transition-colors"
          >
            Reload Arena
          </button>
        </div>
      </div>
    );
  }
}
