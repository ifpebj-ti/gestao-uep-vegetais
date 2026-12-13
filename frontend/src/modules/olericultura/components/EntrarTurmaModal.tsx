import React, { useState, useEffect, useRef } from 'react';
import { KeyRound, GraduationCap, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '../../../components/Button';
import { ApiError } from '../../../services/apiClient';
import {
  Turma,
  isCodigoTurmaValido,
  normalizarCodigoTurma,
  turmaService,
} from '../../../services/turmaService';

interface EntrarTurmaModalProps {
  isOpen: boolean;
  onSuccess: (turma: Turma) => void | Promise<void>;
  onClose?: () => void;
}

function mapearErroIngressoTurma(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return 'Código de turma não encontrado ou expirado. Solicite um código válido ao professor.';
    }
    if (err.status === 403) {
      return 'Você não tem permissão para ingressar nesta turma.';
    }
    if (err.status === 400 || err.status === 422) {
      return err.message || 'Código de turma inválido. Verifique os 8 caracteres informados.';
    }
    return err.message || 'Não foi possível validar o código da turma no servidor.';
  }
  return err instanceof Error ? err.message : 'Falha ao vincular com a turma.';
}

export const EntrarTurmaModal: React.FC<EntrarTurmaModalProps> = ({
  isOpen,
  onSuccess,
  onClose,
}) => {
  const [codigoInput, setCodigoInput] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [turmaEncontrada, setTurmaEncontrada] = useState<Turma | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);

    const limpo = normalizarCodigoTurma(codigoInput);
    if (!limpo) {
      setErro('Por favor, digite o código da turma fornecido pelo professor.');
      return;
    }

    if (!isCodigoTurmaValido(limpo)) {
      setErro('Informe um código válido com exatamente 8 letras ou números.');
      return;
    }

    setCarregando(true);
    try {
      const turma = await turmaService.entrarPorCodigo(limpo);
      setTurmaEncontrada(turma);
      timerRef.current = setTimeout(() => {
        void onSuccess(turma);
      }, 400);
    } catch (err: unknown) {
      setErro(mapearErroIngressoTurma(err));
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e8efdf] text-[#27633b] ring-8 ring-[#e8efdf]/40">
          <GraduationCap className="h-7 w-7" />
        </div>

        <div className="mt-5 text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-[#27633b]">
            Acesso do Estudante
          </span>
          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            Digite o Código da Turma
          </h2>
          <p className="mt-2 text-xs text-slate-500 leading-relaxed">
            Informe o código de 8 caracteres fornecido pelo professor em sala para vincular sua conta à turma e à UEP correspondente.
          </p>
        </div>

        {erro && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{erro}</span>
          </div>
        )}

        {turmaEncontrada && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>Turma {turmaEncontrada.nome} vinculada com sucesso!</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="codigo-turma-input"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              Código da Turma
            </label>
            <div className="relative mt-1.5">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="codigo-turma-input"
                type="text"
                maxLength={8}
                autoComplete="off"
                value={codigoInput}
                onChange={(e) => setCodigoInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="Ex: A1B2C3D4"
                className="w-full uppercase font-mono tracking-wider rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-4 text-center text-base font-bold text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 focus:border-[#27633b] focus:bg-white focus:outline-hidden"
              />
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={carregando}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Entrar na Turma
            </Button>

            {onClose && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                fullWidth
                onClick={onClose}
              >
                Cancelar
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
