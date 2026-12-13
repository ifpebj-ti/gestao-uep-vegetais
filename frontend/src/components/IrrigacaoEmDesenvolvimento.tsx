import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, Droplets } from 'lucide-react';
import { Button } from './Button';

export interface IrrigacaoEmDesenvolvimentoProps {
  /** Rótulo da UEP exibido no selo informativo */
  uepLabel: string;
  /** Rota de fallback caso não haja histórico de navegação */
  fallbackBackPath: string;
}

export const IrrigacaoEmDesenvolvimento: React.FC<IrrigacaoEmDesenvolvimentoProps> = ({
  uepLabel,
  fallbackBackPath,
}) => {
  const navigate = useNavigate();

  const handleVoltar = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate(fallbackBackPath);
  };

  return (
    <section
      aria-labelledby="irrigacao-dev-titulo"
      className="mx-auto max-w-2xl rounded-3xl border border-emerald-900/10 bg-white p-8 sm:p-12 text-center shadow-sm"
    >
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#27633b] to-sky-500 text-white shadow-md shadow-[#27633b]/20">
        <Droplets className="h-8 w-8" aria-hidden="true" />
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-800">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Em breve</span>
        </span>
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#27633b]">
          {uepLabel}
        </span>
      </div>

      <h1
        id="irrigacao-dev-titulo"
        className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900"
      >
        Irrigação em desenvolvimento
      </h1>

      <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-600 max-w-xl mx-auto">
        Esta funcionalidade está sendo preparada e estará disponível em uma versão futura do
        Terrarium. Estamos trabalhando para oferecer uma experiência completa de gerenciamento e
        monitoramento da irrigação.
      </p>

      <div className="mt-8 flex justify-center">
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={handleVoltar}
          leftIcon={<ArrowLeft className="h-4 w-4" />}
        >
          Voltar à página anterior
        </Button>
      </div>
    </section>
  );
};
