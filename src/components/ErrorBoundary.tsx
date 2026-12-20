/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Keep the failure visible but recoverable instead of a blank page.
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-dark-surface text-white grid place-items-center px-6">
          <div className="glass-morphism rounded-2xl p-8 max-w-md text-center">
            <h1 className="text-xl font-bold mb-3">Ada yang tidak beres</h1>
            <p className="text-zinc-300 text-sm mb-6">
              Halaman arsip gagal dimuat. Coba muat ulang — daftar mix dan posisi dengar terakhir
              tersimpan di perangkat ini.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="chrome-button px-6 py-2 rounded-full font-bold text-sm"
            >
              Muat ulang
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
