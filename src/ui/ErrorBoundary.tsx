import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'WebGL rendering error' };
  }

  public componentDidCatch(error: Error): void {
    console.error('[Deep Current ErrorBoundary]', error);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-abyss text-ivory flex items-center justify-center p-6">
          <div className="dc-glass max-w-md w-full rounded-2xl p-6 text-center space-y-4">
            <div className="text-xs uppercase tracking-[0.26em] text-breach font-semibold">Hull Instrument Fault</div>
            <h1 className="font-display text-2xl font-bold">Graphics Context Interrupted</h1>
            <p className="text-xs text-ivory/75 leading-relaxed">{this.state.message}</p>
            <button type="button" onClick={() => window.location.reload()} className="dc-brass-btn rounded-full px-6 py-2.5 text-xs uppercase tracking-wider">
              Re-Initialize Submersible
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
