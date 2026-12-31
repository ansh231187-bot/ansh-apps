import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  public componentDidCatch(error: Error): void {
    console.error('OBSIDIAN X runtime error:', error);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleClearAndReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      localStorage.removeItem('netbank_chat_messages');
      localStorage.removeItem('netbank_chat_groups');
    } catch {
      // ignore cleanup errors
    }
    window.location.reload();
  };

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[100dvh] items-center justify-center bg-[#050609] p-6 pt-safe pb-safe text-[#D3D8E1]">
          <div className="w-full max-w-md rounded-2xl border border-[#FF174F]/30 bg-[#151923] p-6 shadow-2xl space-y-4">
            <h1 className="text-lg font-semibold text-white">OBSIDIAN X encountered an error</h1>
            <p className="text-xs leading-relaxed text-[#969EAF] break-words">
              {this.state.message}
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="min-h-[42px] flex-1 rounded-xl bg-[#FF174F] px-4 text-xs font-semibold text-white hover:bg-[#C60035]"
              >
                Reload app
              </button>
              <button
                type="button"
                onClick={() => void this.handleClearAndReload()}
                className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-[#1D2330] px-4 text-xs font-medium text-[#D3D8E1] hover:border-[#FF174F]/60"
              >
                Clear cache &amp; reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
