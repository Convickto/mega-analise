import React, { useState } from 'react';
import { Download, Smartphone, Share, CheckCircle, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import brandIcon from '../assets/brand-icon.png';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'card' | 'compact';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'navbar',
  className = ''
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [instalando, setInstalando] = useState(false);

  // Se já estiver em modo standalone (PWA instalado e rodando como app independente)
  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium">
          <CheckCircle className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
          <span>App Instalado (PWA Ativo)</span>
        </div>
      );
    }
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      setInstalando(true);
      await install();
      setInstalando(false);
    } else if (isIOS) {
      setShowIOSGuide(true);
    } else {
      // Caso o navegador ainda não tenha disparado beforeinstallprompt (ex: Chrome desktop com regras de engajamento)
      setShowIOSGuide(true);
    }
  };

  return (
    <>
        <button
          type="button"
          onClick={handleInstallClick}
          disabled={instalando}
          className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-xs hover:shadow transition-all tap-press shrink-0 whitespace-nowrap ${className}`}
          title="Instalar Loterias Analytics como aplicativo no dispositivo (PWA)"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden lg:inline">Instalar App</span>
        </button>

      {variant === 'card' && (
        <button
          type="button"
          onClick={handleInstallClick}
          disabled={instalando}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-md hover:shadow-lg transition-all tap-press ${className}`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>Instalar Aplicativo PWA (Acesso Offline)</span>
        </button>
      )}

      {variant === 'compact' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`text-slate-400 hover:text-white p-1 rounded-md transition-colors ${className}`}
          title="Instalar aplicativo"
        >
          <Download className="w-4 h-4" />
        </button>
      )}

      {/* Modal Guia de Instalação (para iOS Safari ou navegadores que não disparam prompt automático) */}
      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-fadeIn"
        >
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl text-white relative animate-dialog">
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <img
                src={brandIcon}
                alt="Mega Sena Analytics"
                className="w-11 h-11 rounded-xl shrink-0 object-cover shadow-md ring-1 ring-amber-400/25"
              />
              <div>
                <h3 className="text-base font-bold text-white">Instalar Loterias Analytics</h3>
                <p className="text-xs text-slate-400">Funciona offline com persistência local garantida</p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-300 bg-slate-950/50 p-3.5 rounded-xl border border-slate-800/80 mb-5">
              {isIOS ? (
                <>
                  <div className="flex items-start gap-2.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600/30 text-emerald-300 font-bold text-[11px] shrink-0 mt-0.5">
                      1
                    </span>
                    <p>
                      No navegador <strong>Safari</strong> do iPhone/iPad, toque no botão de{' '}
                      <strong className="inline-flex items-center gap-1 text-white"><Share className="w-3.5 h-3.5" /> Compartilhar</strong> na barra inferior.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600/30 text-emerald-300 font-bold text-[11px] shrink-0 mt-0.5">
                      2
                    </span>
                    <p>
                      Role para baixo e selecione <strong>"Adicionar à Tela de Início"</strong>.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600/30 text-emerald-300 font-bold text-[11px] shrink-0 mt-0.5">
                      3
                    </span>
                    <p>
                      Toque em <strong>Adicionar</strong>. O app funcionará em tela cheia com dados offline.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-2.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600/30 text-emerald-300 font-bold text-[11px] shrink-0 mt-0.5">
                      1
                    </span>
                    <p>
                      Clique no ícone de instalação <strong className="text-white">(+)</strong> na barra de endereços do seu navegador (Chrome, Edge, Brave).
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600/30 text-emerald-300 font-bold text-[11px] shrink-0 mt-0.5">
                      2
                    </span>
                    <p>
                      Confirme em <strong>"Instalar"</strong> para fixar o app no seu computador ou celular.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600/30 text-emerald-300 font-bold text-[11px] shrink-0 mt-0.5">
                      3
                    </span>
                    <p>
                      O aplicativo inicializará instantaneamente mesmo sem sinal de internet, preservando os dados salvos.
                    </p>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
