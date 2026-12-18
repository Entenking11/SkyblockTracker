import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[UI ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-sky-bg text-slate-100 flex flex-col items-center justify-center gap-4 p-6 text-center">
          <div className="text-xl font-semibold text-rose-400">Ein unerwarteter Fehler ist aufgetreten</div>
          <div className="max-w-lg text-sm text-slate-400 bg-sky-surface rounded-xl px-4 py-3 break-words">
            {this.state.error.message || String(this.state.error)}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-primary"
          >
            Neu laden
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
