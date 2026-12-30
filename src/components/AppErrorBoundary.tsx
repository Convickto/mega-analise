import React from 'react';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

export async function limparServiceWorkersECaches(): Promise<void> {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(reg => reg.unregister()));
    } catch {
      // Ignora erro ao remover Service Worker
    }
  }

  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map(key => caches.delete(key)));
    } catch {
      // Ignora erro ao limpar caches
    }
  }
}

export class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado ao iniciar o aplicativo.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Erro capturado pelo AppErrorBoundary:', error, info.componentStack);
  }

  private handleReload = async (): Promise<void> => {
    await limparServiceWorkersECaches();
    window.location.reload();
  };

  private handleResetLocalData = async (): Promise<void> => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.clear();
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.clear();
      }
    } catch {
      // Ignora erro de acesso ao storage
    }
    await limparServiceWorkersECaches();
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-6 text-center">
          <div className="mx-auto mb-4 h-12 w-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 font-bold text-xl">
            !
          </div>
          <h1 className="text-lg font-bold text-slate-900 mb-2">
            Não foi possível carregar o aplicativo
          </h1>
          <p className="text-sm text-slate-600 mb-4 leading-relaxed">
            Ocorreu um problema ao abrir a tela (geralmente por cache antigo do navegador ou dados locais inválidos).
          </p>
          {this.state.errorMessage && (
            <p className="text-xs font-mono text-slate-500 bg-slate-100 rounded-lg px-3 py-2 mb-5 break-words">
              {this.state.errorMessage}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Limpar cache e recarregar
            </button>
            <button
              type="button"
              onClick={this.handleResetLocalData}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-sm font-medium transition-colors cursor-pointer"
            >
              Restaurar dados locais
            </button>
          </div>
        </div>
      </div>
    );
  }
}
