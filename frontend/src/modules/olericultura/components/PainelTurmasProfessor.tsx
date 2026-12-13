import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Plus,
  Copy,
  CheckCircle2,
  X,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Button } from '../../../components/Button';
import {
  Turma,
  obterAnoSemestreAtual,
  turmaService,
} from '../../../services/turmaService';

interface PainelTurmasProfessorProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PainelTurmasProfessor: React.FC<PainelTurmasProfessorProps> = ({
  isOpen,
  onClose,
}) => {
  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [modalNovaTurma, setModalNovaTurma] = useState(false);
  const [nomeTurma, setNomeTurma] = useState('');
  const [anoSemestre, setAnoSemestre] = useState(() => obterAnoSemestreAtual());
  const [salvando, setSalvando] = useState(false);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [erroModal, setErroModal] = useState<string | null>(null);

  const carregarTurmas = useCallback(async () => {
    setCarregando(true);
    setErroLista(null);
    try {
      const lista = await turmaService.listarTurmas();
      setTurmas(lista);
    } catch (err: unknown) {
      setTurmas([]);
      setErroLista(err instanceof Error && err.message ? err.message : 'Falha ao carregar turmas.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      void carregarTurmas();
    }
  }, [isOpen, carregarTurmas]);

  if (!isOpen) return null;

  const handleCopiarCodigo = (codigo: string, id: string) => {
    navigator.clipboard.writeText(codigo);
    setCopiadoId(id);
    setTimeout(() => setCopiadoId(null), 2500);
  };

  const handleCriarTurma = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModal(null);

    const nome = nomeTurma.trim();
    const semestre = anoSemestre.trim();
    if (!nome) {
      setErroModal('Digite o nome da disciplina/turma.');
      return;
    }
    if (!semestre) {
      setErroModal('Informe o ano/semestre.');
      return;
    }

    setSalvando(true);
    try {
      const nova = await turmaService.criarTurma({
        nome,
        anoSemestre: semestre,
      });
      setTurmas((prev) => [nova, ...prev]);
      setErroLista(null);
      setNomeTurma('');
      setAnoSemestre(obterAnoSemestreAtual());
      setModalNovaTurma(false);
    } catch (err: unknown) {
      setErroModal(err instanceof Error && err.message ? err.message : 'Falha ao criar turma.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in"
    >
      <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl sm:p-8 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#27633b]">
                Gestão Pedagógica
              </span>
              <h2 className="text-xl font-extrabold text-slate-900">
                Minhas Turmas & Códigos de Acesso
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar painel de turmas"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="py-4 text-xs text-slate-500 shrink-0">
          Compartilhe o <strong>código de acesso</strong> da turma em sala. Ao informar o código, os estudantes vinculam sua conta à sua UEP.
        </div>

        {/* Lista de Turmas Criadas */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {carregando ? (
            <div
              role="status"
              className="rounded-2xl border border-stone-200 p-8 text-center text-xs text-slate-500"
            >
              Carregando turmas...
            </div>
          ) : erroLista ? (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50/70 p-6 text-center space-y-3"
            >
              <AlertCircle className="mx-auto h-6 w-6 text-red-600" />
              <p className="text-xs font-semibold text-red-900">{erroLista}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void carregarTurmas()}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Tentar novamente
              </Button>
            </div>
          ) : turmas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-xs text-slate-400">
              Você ainda não tem turmas cadastradas. Clique no botão abaixo para gerar seu primeiro código!
            </div>
          ) : (
            turmas.map((turma) => (
              <div
                key={turma.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-stone-200/90 bg-stone-50/70 p-4 transition hover:bg-white hover:shadow-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {turma.nome}
                    </span>
                    <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                      {turma.uep}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {turma.anoSemestre} &bull; {turma.quantidadeAlunos} aluno(s) &bull; Criada em{' '}
                    {new Date(turma.criadaEm).toLocaleDateString('pt-BR')}
                  </p>
                </div>

                {/* Código em Destaque com botão de Copiar */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 font-mono text-base font-extrabold text-[#174b32]">
                    <span>{turma.codigo}</span>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleCopiarCodigo(turma.codigo, turma.id)}
                    leftIcon={
                      copiadoId === turma.id ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Copy className="h-4 w-4 text-slate-500" />
                      )
                    }
                  >
                    {copiadoId === turma.id ? 'Copiado!' : 'Copiar'}
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Rodapé com Botão Criar Turma */}
        <div className="border-t border-slate-100 pt-4 mt-4 flex items-center justify-between shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
          >
            Fechar
          </Button>

          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => {
              setErroModal(null);
              setModalNovaTurma(true);
            }}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Criar Nova Turma
          </Button>
        </div>
      </div>

      {/* Submodal: Formulário de Nova Turma */}
      {modalNovaTurma && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-7">
            <h3 className="text-lg font-bold text-slate-900">
              Criar Nova Turma
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              O servidor gerará automaticamente um código exclusivo de 8 caracteres para esta turma.
            </p>

            {erroModal && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-xl bg-red-50 p-2.5 text-xs text-red-800 border border-red-200"
              >
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{erroModal}</span>
              </div>
            )}

            <form onSubmit={handleCriarTurma} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="painel-turma-nome"
                  className="block text-xs font-bold uppercase text-slate-600"
                >
                  Nome da Turma / Disciplina
                </label>
                <input
                  id="painel-turma-nome"
                  type="text"
                  maxLength={120}
                  value={nomeTurma}
                  onChange={(e) => setNomeTurma(e.target.value)}
                  disabled={salvando}
                  placeholder="Ex: Olericultura Geral 2026.2"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#27633b] focus:bg-white focus:outline-hidden"
                />
              </div>

              <div>
                <label
                  htmlFor="painel-turma-semestre"
                  className="block text-xs font-bold uppercase text-slate-600"
                >
                  Ano / Semestre
                </label>
                <input
                  id="painel-turma-semestre"
                  type="text"
                  maxLength={20}
                  value={anoSemestre}
                  onChange={(e) => setAnoSemestre(e.target.value)}
                  disabled={salvando}
                  placeholder="Ex: 2026.2"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#27633b] focus:bg-white focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={salvando}
                  onClick={() => setModalNovaTurma(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={salvando}>
                  Salvar e Gerar Código
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
