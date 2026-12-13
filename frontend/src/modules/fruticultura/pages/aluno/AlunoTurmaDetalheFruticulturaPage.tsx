import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Apple,
  ArrowRight,
  Compass,
  GraduationCap,
  Layers,
  Menu,
  RefreshCw,
  ShieldAlert,
  TreeDeciduous,
  Users,
} from 'lucide-react';
import { BackButton } from '../../../../components/BackButton';
import { Button } from '../../../../components/Button';
import { UnauthorizedAccess } from '../../../../components/UnauthorizedAccess';
import { PomarMenu } from '../../components/PomarMenu';
import { APP_CONFIG } from '../../../../config/constants';
import { useAuth } from '../../../../contexts/AuthContext';
import { ApiError } from '../../../../services/apiClient';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import { TurmaApi, turmaService } from '../../../../services/turmaService';
import { QuadraPomarApi } from '../../../../types/fruticultura';

export const AlunoTurmaDetalheFruticulturaPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const requestIdRef = useRef(0);

  const isAlunoFruticultura =
    user?.role === 'ALUNO' && user?.uep === 'fruticultura';

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [turma, setTurma] = useState<TurmaApi | null>(null);
  const [areas, setAreas] = useState<QuadraPomarApi[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<{ status?: number; message: string } | null>(null);

  const carregarDados = useCallback(async () => {
    if (!isAlunoFruticultura || !id) {
      setIsLoading(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorState(null);

    try {
      const [turmasRes, quadrasRes] = await Promise.all([
        turmaService.listarTurmasApi(),
        fruticulturaService.listarQuadras().catch(() => [] as QuadraPomarApi[]),
      ]);
      if (reqId !== requestIdRef.current) return;

      const encontrada =
        turmasRes.find((t) => t.id === id && t.uep === 'fruticultura') ?? null;
      if (!encontrada) {
        setTurma(null);
        setErrorState({
          status: 404,
          message: 'Turma não encontrada ou não vinculada à sua conta na UEP Fruticultura.',
        });
        return;
      }

      setTurma(encontrada);
      setAreas(
        quadrasRes.filter((q) => q.tipo !== 'equipamento' && q.responsaveis.length > 0)
      );
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;
      setTurma(null);
      setErrorState({
        status: err instanceof ApiError ? err.status : undefined,
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os detalhes da turma.',
      });
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [id, isAlunoFruticultura]);

  useEffect(() => {
    void carregarDados();
    return () => {
      requestIdRef.current++;
    };
  }, [carregarDados]);

  if (!isAlunoFruticultura) {
    const roleLabel = user?.role
      ? `${user.role}${user.uep ? ` (${user.uep})` : ''}`
      : undefined;
    return <UnauthorizedAccess userRole={roleLabel} />;
  }

  return (
    <div className="min-h-screen bg-[#f5f8f3] text-slate-800 pb-16 font-sans">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 pt-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            aria-label="Abrir menu de navegação do sistema"
            className="group flex h-11 items-center gap-2 rounded-2xl bg-[#27633b] px-4 text-white shadow-md shadow-[#27633b]/20 hover:bg-[#1a4428] hover:scale-105 active:scale-95 transition cursor-pointer"
          >
            <Menu className="h-4 w-4 transition group-hover:rotate-6" />
            <span className="text-xs font-bold tracking-wider uppercase">Menu</span>
          </button>

          <BackButton to="/fruticultura/aluno/turmas" />
        </div>

        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-900/10 bg-white/90 px-4 py-2 shadow-sm backdrop-blur-md">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-[#27633b] to-[#4ade80] text-white shadow-sm">
            <Apple className="h-4 w-4" />
          </div>
          <div className="text-right">
            <span className="block text-sm font-bold text-[#27633b] leading-tight">
              {APP_CONFIG.name}
            </span>
            <p className="text-[10px] font-semibold text-emerald-900/70 tracking-wide uppercase">
              Detalhes da Turma &bull; UEP Fruticultura
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 space-y-6">
        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-emerald-900/10 bg-white px-6 py-16 text-center shadow-sm"
          >
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <p className="text-sm font-bold text-slate-800">Carregando detalhes da turma...</p>
          </div>
        )}

        {!isLoading && errorState && (
          <div
            role="alert"
            className="mx-auto max-w-lg rounded-3xl border border-red-200 bg-white p-6 text-center shadow-sm"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              {errorState.status === 403 ? (
                <ShieldAlert className="h-6 w-6" />
              ) : (
                <AlertCircle className="h-6 w-6" />
              )}
            </div>
            <h1 className="mt-4 text-base font-bold text-slate-900">
              {errorState.status === 404
                ? 'Turma não encontrada'
                : 'Erro ao carregar turma'}
            </h1>
            <p className="mt-2 text-xs text-slate-600">{errorState.message}</p>
            <div className="mt-5 flex justify-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => navigate('/fruticultura/aluno/turmas')}
              >
                Voltar às Turmas
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => void carregarDados()}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Tentar novamente
              </Button>
            </div>
          </div>
        )}

        {!isLoading && !errorState && turma && (
          <>
            <section className="rounded-3xl border border-emerald-900/10 bg-white p-6 sm:p-8 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-[#1a4428]">
                      <GraduationCap className="h-3.5 w-3.5" />
                      <span>{turma.anoSemestre}</span>
                    </span>
                    <span className="rounded-full bg-stone-100 px-3 py-0.5 font-mono text-xs font-bold text-slate-700">
                      Código: {turma.codigo}
                    </span>
                  </div>
                  <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900">
                    {turma.nome}
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    Docente responsável:{' '}
                    <strong className="text-slate-800">{turma.professorNome}</strong>
                  </p>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => navigate('/fruticultura/aluno/pomar')}
                  leftIcon={<Compass className="h-4 w-4" />}
                >
                  Abrir Mapa 3D
                </Button>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-4">
                  <Users className="h-5 w-5 text-[#27633b]" />
                  <div>
                    <span className="text-[11px] font-bold uppercase text-slate-500">
                      Integrantes da Turma
                    </span>
                    <p className="text-base font-extrabold text-slate-900">
                      {turma.quantidadeAlunos}{' '}
                      {turma.quantidadeAlunos === 1 ? 'aluno' : 'alunos'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-4">
                  <TreeDeciduous className="h-5 w-5 text-[#27633b]" />
                  <div>
                    <span className="text-[11px] font-bold uppercase text-slate-500">
                      Suas Áreas Vinculadas no Pomar
                    </span>
                    <p className="text-base font-extrabold text-slate-900">
                      {areas.length} {areas.length === 1 ? 'quadra' : 'quadras'}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-slate-900">
                  Áreas Produtivas Sob Sua Responsabilidade
                </h2>
              </div>

              {areas.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-emerald-900/20 bg-white p-10 text-center shadow-xs">
                  <TreeDeciduous className="mx-auto h-10 w-10 text-slate-300" />
                  <h3 className="mt-3 text-sm font-bold text-slate-700">
                    Nenhuma quadra vinculada ainda
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Assim que o docente vincular sua conta a uma área do Pomar, ela aparecerá aqui.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {areas.map((area) => (
                    <div
                      key={area.id}
                      className="flex flex-col justify-between rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-sm hover:shadow-md transition"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#27633b]">
                            {area.codigo}
                          </span>
                          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                            {area.tipoFruteira}
                          </span>
                        </div>
                        <h3 className="mt-3 text-base font-extrabold text-slate-900">
                          {area.nome}
                        </h3>
                        <p className="mt-1 text-xs text-slate-600">
                          Culturas:{' '}
                          <strong className="text-slate-800">
                            {area.culturas.join(', ') || 'Não informada'}
                          </strong>
                        </p>
                        <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                          <Layers className="h-3.5 w-3.5 text-[#27633b]" />
                          <span>
                            Grade {area.colunas}x{area.linhas} ({area.colunas * area.linhas} posições)
                          </span>
                        </div>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-100">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          fullWidth
                          onClick={() => navigate(`/fruticultura/aluno/areas/${area.id}`)}
                          rightIcon={<ArrowRight className="h-4 w-4" />}
                        >
                          Acompanhar Área
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <PomarMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
    </div>
  );
};
