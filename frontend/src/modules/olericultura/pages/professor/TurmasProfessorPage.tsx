import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Plus,
  Copy,
  CheckCircle2,
  Calendar,
  Sprout,
  X,
  AlertCircle,
  KeyRound,
  ArrowRight,
  Menu,
  RefreshCw,
} from 'lucide-react';
import { Button } from '../../../../components/Button';
import { BackButton } from '../../../../components/BackButton';
import { TerrariumMenu } from '../../components/TerrariumMenu';
import { APP_CONFIG } from '../../../../config/constants';
import {
  Turma,
  obterAnoSemestreAtual,
  turmaService,
} from '../../../../services/turmaService';
import { useAuth } from '../../../../contexts/AuthContext';

export const TurmasProfessorPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const uepAutoritativa = user?.uep === 'fruticultura' ? 'Fruticultura' : 'Olericultura';

  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroLista, setErroLista] = useState<string | null>(null);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [modalNovaTurma, setModalNovaTurma] = useState(false);
  const [nomeTurma, setNomeTurma] = useState('');
  const [anoSemestre, setAnoSemestre] = useState(() => obterAnoSemestreAtual());
  const [salvando, setSalvando] = useState(false);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const copiadoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const carregarTurmas = useCallback(async () => {
    setCarregando(true);
    setErroLista(null);
    try {
      const lista = await turmaService.listarTurmas();
      setTurmas(lista);
    } catch (err: unknown) {
      setTurmas([]);
      setErroLista(
        err instanceof Error ? err.message : 'Não foi possível carregar as turmas do servidor.'
      );
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregarTurmas();
    return () => {
      if (copiadoTimerRef.current) clearTimeout(copiadoTimerRef.current);
    };
  }, [carregarTurmas]);

  const handleCopiarCodigo = (codigo: string, id: string) => {
    navigator.clipboard.writeText(codigo);
    setCopiadoId(id);
    if (copiadoTimerRef.current) clearTimeout(copiadoTimerRef.current);
    copiadoTimerRef.current = setTimeout(() => setCopiadoId(null), 2500);
  };

  const handleCriarTurma = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);

    const nome = nomeTurma.trim();
    const semestre = anoSemestre.trim();
    if (!nome) {
      setErro('Por favor, informe o nome ou disciplina da turma.');
      return;
    }
    if (!semestre) {
      setErro('Por favor, informe o ano/semestre da turma.');
      return;
    }

    setSalvando(true);
    try {
      const nova = await turmaService.criarTurma({
        nome,
        anoSemestre: semestre,
      });

      setTurmas((prev) => [nova, ...prev]);
      setNomeTurma('');
      setAnoSemestre(obterAnoSemestreAtual());
      setModalNovaTurma(false);
    } catch (err: unknown) {
      setErro(err instanceof Error ? err.message : 'Falha ao cadastrar turma.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f8f3] text-slate-800 pb-16 font-sans">
      {/* Topo / Header de Navegação */}
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 pt-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            aria-label="Abrir menu do sistema"
            className="group flex h-11 items-center gap-2 rounded-2xl bg-[#27633b] px-4 text-white shadow-md shadow-[#27633b]/20 hover:bg-[#1a4428] hover:scale-105 active:scale-95 transition cursor-pointer"
            title="Menu do Sistema Terrarium"
          >
            <Menu className="h-4 w-4 transition group-hover:rotate-6" />
            <span className="text-xs font-bold tracking-wider uppercase">Menu</span>
          </button>

          <BackButton to="/mapa" />
        </div>

        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-900/10 bg-white/90 px-4 py-2 shadow-sm backdrop-blur-md">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-[#27633b] to-[#4ade80] text-white shadow-sm">
            <Sprout className="h-4 w-4" />
          </div>
          <div className="text-right">
            <span className="block text-sm font-bold text-[#27633b] leading-tight">
              {APP_CONFIG.name}
            </span>
            <p className="text-[10px] font-semibold text-emerald-900/70 tracking-wide uppercase">
              Minhas Turmas &bull; UEP {uepAutoritativa}
            </p>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 space-y-6">
        {/* Banner Principal & Orientação para a Sala de Aula */}
        <section className="rounded-3xl border border-emerald-900/10 bg-gradient-to-br from-white via-emerald-50/30 to-emerald-100/30 p-6 sm:p-8 shadow-sm">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#1a4428]">
              <Users className="h-3.5 w-3.5" />
              <span>Docente</span>
            </span>
            <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Minhas Turmas & Códigos de Acesso
            </h1>
          </div>

          <div className="mt-5 rounded-2xl border border-emerald-900/10 bg-white/90 p-4 sm:p-5 shadow-xs">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#27633b] text-white shadow-sm">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#174b32]">
                  Como funciona o acesso dos alunos aos canteiros?
                </h2>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-3xl">
                  Ao cadastrar uma turma, o servidor gera um <strong>código de acesso de 8 caracteres</strong>.
                  Compartilhe esse código com a turma em sala. Quando o discente acessar com sua conta
                  institucional e informar o código, sua conta será vinculada à turma e à UEP correspondente.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Listagem de Turmas */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#27633b]" />
              <h2 className="text-lg font-bold text-slate-900">
                Turmas Ativas ({turmas.length})
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500">
                Copie o código e envie para os alunos da disciplina
              </span>
              {turmas.length > 0 && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setModalNovaTurma(true)}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Nova Turma
                </Button>
              )}
            </div>
          </div>

          {erroLista && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-800"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{erroLista}</span>
              </div>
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
          )}

          {carregando ? (
            <div
              role="status"
              className="rounded-3xl border border-emerald-900/10 bg-white p-12 text-center shadow-xs"
            >
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
              <p className="mt-3 text-xs font-semibold text-slate-500">
                Carregando turmas do servidor...
              </p>
            </div>
          ) : turmas.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-emerald-900/20 bg-white p-12 text-center shadow-xs">
              <Users className="mx-auto h-12 w-12 text-slate-300" />
              <h3 className="mt-3 text-base font-bold text-slate-700">
                Nenhuma turma cadastrada no momento
              </h3>
              <div className="mt-5">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => setModalNovaTurma(true)}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Criar Turma Agora
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {turmas.map((turma) => (
                <div
                  key={turma.id}
                  className="flex flex-col justify-between rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm hover:shadow-md transition"
                >
                  <div>
                    {/* Topo do Card: Nome e Tag de UEP */}
                    <div className="flex items-start justify-between gap-3">
                      <div
                        onClick={() => navigate(`/olericultura/professor/turmas/${turma.id}`)}
                        className="cursor-pointer group flex-1"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                            {turma.uep === 'olericultura' ? 'Horta / Olericultura' : 'Pomar / Fruticultura'}
                          </span>
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            {turma.anoSemestre}
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-extrabold text-slate-900 leading-snug group-hover:text-[#27633b] transition">
                          {turma.nome}
                        </h3>
                      </div>
                    </div>

                    {/* Destaque do Código de Acesso */}
                    <div className="mt-4 flex items-center justify-between rounded-2xl border border-emerald-200/70 bg-emerald-50/60 p-3.5">
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                          Código de Acesso dos Alunos
                        </span>
                        <span className="text-xl font-extrabold font-mono tracking-wider text-[#27633b]">
                          {turma.codigo}
                        </span>
                      </div>

                      <Button
                        type="button"
                        variant={copiadoId === turma.id ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => handleCopiarCodigo(turma.codigo, turma.id)}
                        leftIcon={
                          copiadoId === turma.id ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )
                        }
                      >
                        {copiadoId === turma.id ? 'Copiado!' : 'Copiar'}
                      </Button>
                    </div>
                  </div>

                  {/* Ações e Rodapé do Card */}
                  <div className="mt-5 space-y-3 pt-3 border-t border-slate-100">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      fullWidth
                      onClick={() => navigate(`/olericultura/professor/turmas/${turma.id}`)}
                      leftIcon={<Users className="h-4 w-4" />}
                      rightIcon={<ArrowRight className="h-4 w-4" />}
                    >
                      Ver Detalhes ({turma.quantidadeAlunos} aluno{turma.quantidadeAlunos === 1 ? '' : 's'})
                    </Button>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>
                          Criada em {new Date(turma.criadaEm).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      <span className="font-semibold text-emerald-700">Ativa para matrícula</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Modal: Criar Nova Turma */}
      {modalNovaTurma && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-[#27633b]">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Cadastrar Nova Turma
                  </h3>
                  <p className="text-xs text-slate-400">
                    O servidor gerará automaticamente o código de ingresso da turma
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setModalNovaTurma(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {erro && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{erro}</span>
              </div>
            )}

            <form onSubmit={handleCriarTurma} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="turma-nome-input"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                >
                  Nome da Turma / Disciplina
                </label>
                <input
                  id="turma-nome-input"
                  type="text"
                  maxLength={120}
                  value={nomeTurma}
                  onChange={(e) => setNomeTurma(e.target.value)}
                  disabled={salvando}
                  placeholder="Ex: Agronomia 2026.2 - Olericultura Geral"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#27633b] focus:bg-white focus:outline-hidden"
                />
              </div>

              <div>
                <label
                  htmlFor="turma-semestre-input"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                >
                  Ano / Semestre
                </label>
                <input
                  id="turma-semestre-input"
                  type="text"
                  maxLength={20}
                  value={anoSemestre}
                  onChange={(e) => setAnoSemestre(e.target.value)}
                  disabled={salvando}
                  placeholder="Ex: 2026.2"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#27633b] focus:bg-white focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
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

      {/* Menu Geral do Sistema (Slide-Over Drawer) */}
      <TerrariumMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
      />
    </div>
  );
};
