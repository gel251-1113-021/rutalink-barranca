'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary]:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] w-full bg-canvas text-ink flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-surface border border-line rounded-2xl p-6 text-center space-y-4 shadow-lg">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amberway/15 text-amberway font-extrabold text-xl flex items-center justify-center">
              !
            </div>
            <h1 className="text-xl font-bold text-ink">Ocurrió un inconveniente inesperado</h1>
            <p className="text-sm text-muted leading-relaxed">
              Recarga la vista para restablecer la conexión con el mapa provincial.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors"
            >
              Recargar RutaLink
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
