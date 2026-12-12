import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Apple,
  Calendar,
  CheckCircle2,
  Menu,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { BackButton } from '../../../../components/BackButton';
import { Button } from '../../../../components/Button';
import { UnauthorizedAccess } from '../../../../components/UnauthorizedAccess';
import { PomarMenu } from '../../components/PomarMenu';
import { APP_CONFIG } from '../../../../config/constants';
import { useAuth } from '../../../../contexts/AuthContext';
import { ApiError } from '../../../../services/apiClient';
import { fruticulturaService } from '../../../../services/fruticulturaService';
import {
  ManejoPomarApi,
  QuadraPomarApi,
  SituacaoManejoPomar,
} from '../../../../types/fruticultura';

interface ColheitaRegistro extends ManejoPomarApi {
  quadraNome: string;
  quadraCodigo: string;
  culturas: string[];
}

export const AlunoColheitaFruticulturaPage: React.FC = () => {
  const { user } = useAuth();
  const requestIdRef = useRef(0);

  const isAlunoFruticultura =
    user?.role === 'ALUNO' && user?.uep === 'fruticultura';

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [areas, setAreas] = useState<QuadraPomarApi[]>([]);
  const [registros, setRegistros] = useState<ColheitaRegistro[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<{ status?: number; message: string } | null>(null);
  const [busca, setBusca] = useState('');

  const [modalAberto, setModalAberto] = useState(false);
  const [areaSelecionadaId, setAreaSelecionadaId] = useState('');
  const [situacao, setSituacao] = useState<SituacaoManejoPomar>('concluido');
  const [quantidadeKg, setQuantidadeKg] = useState('');
  const [destino, setDestino] = useState('Refeitório Estudantil IFPE');
  const [descricao, setDescricao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erroModal, setErroModal] = useState<string | null>(null);
  const [confirmandoExclusaoId, setConfirmandoExclusaoId] = useState<string | null>(null);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);
  const [erroExclusao, setErroExclusao] = useState<string | null>(null);

  const carregarColheitas = useCallback(async () => {
    if (!isAlunoFruticultura) {
      setIsLoading(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorState(null);

    try {
      const quadras = (await fruticulturaService.listarQuadras()).filter(
        (q) => q.tipo !== 'equipamento' && q.responsaveis.length > 0
      );
      if (reqId !== requestIdRef.current) return;
      setAreas(quadras);
      if (quadras.length > 0) {
        setAreaSelecionadaId((prev) => prev || quadras[0].id);
      }

      const listas = await Promise.all(
        quadras.map(async (q) => {
          const manejos = await fruticulturaService.listarManejos(q.id);
          return manejos
            .filter((m) => m.tipo === 'colheita')
            .map((m) => ({
              ...m,
              quadraNome: q.nome,
              quadraCodigo: q.codigo,
              culturas: q.culturas,
            }));
        })
      );
      if (reqId !== requestIdRef.current) return;

      const todos = listas
        .flat()
        .sort((a, b) => new Date(b.realizadoEm).getTime() - new Date(a.realizadoEm).getTime());
      setRegistros(todos);
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;
      setErrorState({
        status: err instanceof ApiError ? err.status : undefined,
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os registros de colheita.',
      });
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [isAlunoFruticultura]);

  useEffect(() => {
    void carregarColheitas();
    return () => {
      requestIdRef.current++;
    };
  }, [carregarColheitas]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return registros;
    return registros.filter(
      (r) =>
        r.quadraNome.toLowerCase().includes(termo) ||
        r.quadraCodigo.toLowerCase().includes(termo) ||
        r.descricao.toLowerCase().includes(termo) ||
        r.culturas.some((c) => c.toLowerCase().includes(termo))
    );
  }, [registros, busca]);

  if (!isAlunoFruticultura) {
    const roleLabel = user?.role
      ? `${user.role}${user.uep ? ` (${user.uep})` : ''}`
      : undefined;
    return <UnauthorizedAccess userRole={roleLabel} />;
  }

  const handleRegistrarColheita = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModal(null);

    if (!areaSelecionadaId) {
      setErroModal('Selecione uma área produtiva.');
      return;
    }
    const peso = Number(quantidadeKg.replace(',', '.'));
    if (!Number.isFinite(peso) || peso <= 0) {
      setErroModal('Informe a quantidade colhida em kg (maior que zero).');
      return;
    }
    const destinoLimpo = destino.trim();
    if (!destinoLimpo) {
      setErroModal('Informe para onde a colheita foi destinada.');
      return;
    }

    const observacoes = descricao.trim();
    const pesoFormatado = peso.toLocaleString('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    });
    const texto = [
      `Quantidade: ${pesoFormatado} kg`,
      `Destino: ${destinoLimpo}`,
      observacoes ? `Obs: ${observacoes}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    setSalvando(true);
    try {
      const criado = await fruticulturaService.criarManejo(areaSelecionadaId, {
        tipo: 'colheita',
        situacao,
        descricao: texto,
        realizadoEm: new Date().toISOString(),
      });
      const area = areas.find((a) => a.id === areaSelecionadaId);
      setRegistros((prev) => [
        {
          ...criado,
          quadraNome: area?.nome ?? areaSelecionadaId,
          quadraCodigo: area?.codigo ?? '',
          culturas: area?.culturas ?? [],
        },
        ...prev,
      ]);
      setQuantidadeKg('');
      setDestino('Refeitório Estudantil IFPE');
      setDescricao('');
      setModalAberto(false);
    } catch (err: unknown) {
      setErroModal(
        err instanceof Error ? err.message : 'Não foi possível registrar a colheita.'
      );
    } finally {
      setSalvando(false);
    }
  };

  const meuUsuarioId = areas[0]?.responsaveis[0]?.id ?? null;

  const handleExcluirColheita = async (id: string) => {
    setErroExclusao(null);
    setExcluindoId(id);
    try {
      await fruticulturaService.removerManejo(id);
      setRegistros((prev) => prev.filter((item) => item.id !== id));
      setConfirmandoExclusaoId(null);
    } catch (err: unknown) {
      setErroExclusao(
        err instanceof Error ? err.message : 'Não foi possível apagar o registro de colheita.'
      );
    } finally {
      setExcluindoId(null);
    }
  };

  const totalConcluidas = registros.filter((r) => r.situacao === 'concluido').length;
  const totalPlanejadas = registros.filter((r) => r.situacao === 'planejado').length;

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

          <BackButton to="/fruticultura/aluno/pomar" />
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
              Colheita &bull; UEP Fruticultura
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 space-y-6">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#1a4428]">
              <Scale className="h-3.5 w-3.5" />
              <span>Pomar Experimental</span>
            </span>
            <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900">
              Colheita das Minhas Áreas
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Acompanhe e registre as colheitas realizadas nas quadras vinculadas à sua conta.
            </p>
          </div>

          {areas.length > 0 && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setModalAberto(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Registrar Colheita
            </Button>
          )}
        </section>

        {isLoading && (
          <div
            role="status"
            className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-emerald-900/10 bg-white px-6 py-16 text-center shadow-sm"
          >
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <p className="text-sm font-bold text-slate-800">
              Carregando registros de colheita...
            </p>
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
            <h2 className="mt-4 text-base font-bold text-slate-900">
              Não foi possível carregar as colheitas
            </h2>
            <p className="mt-2 text-xs text-slate-600">{errorState.message}</p>
            <div className="mt-5 flex justify-center">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => void carregarColheitas()}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Tentar novamente
              </Button>
            </div>
          </div>
        )}

        {!isLoading && !errorState && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
                <span className="text-xs font-bold uppercase text-slate-500">
                  Total de Registros
                </span>
                <p className="mt-2 text-2xl font-black text-slate-900">{registros.length}</p>
              </div>
              <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
                <span className="text-xs font-bold uppercase text-slate-500">Concluídas</span>
                <p className="mt-2 text-2xl font-black text-[#27633b]">{totalConcluidas}</p>
              </div>
              <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
                <span className="text-xs font-bold uppercase text-slate-500">Planejadas</span>
                <p className="mt-2 text-2xl font-black text-amber-600">{totalPlanejadas}</p>
              </div>
            </div>

            {registros.length > 0 && (
              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar por área, cultura ou descrição..."
                  aria-label="Buscar colheita"
                  className="w-full rounded-2xl border border-emerald-900/10 bg-white pl-10 pr-4 py-2.5 text-sm shadow-xs focus:border-[#27633b] focus:outline-hidden"
                />
              </div>
            )}

            {erroExclusao && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{erroExclusao}</span>
              </div>
            )}

            {filtrados.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-emerald-900/20 bg-white p-12 text-center shadow-xs">
                <Scale className="mx-auto h-12 w-12 text-slate-300" />
                <h2 className="mt-3 text-base font-bold text-slate-700">
                  Nenhum registro de colheita encontrado
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {areas.length === 0
                    ? 'Você ainda não possui quadras vinculadas no Pomar.'
                    : 'Registre uma colheita para acompanhar a produção das suas áreas.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filtrados.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs flex flex-wrap items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#27633b]">
                          {item.quadraCodigo} &bull; {item.quadraNome}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#27633b]" />
                          {item.situacao}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-800">{item.descricao}</p>
                      <p className="text-xs text-slate-500">
                        Responsável: {item.responsavelNome}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <div className="flex items-center gap-1 text-xs text-slate-400">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>{new Date(item.realizadoEm).toLocaleDateString('pt-BR')}</span>
                      </div>

                      {meuUsuarioId && item.responsavelId === meuUsuarioId && (
                        confirmandoExclusaoId === item.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleExcluirColheita(item.id)}
                              disabled={excluindoId === item.id}
                              className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700 disabled:opacity-60 transition cursor-pointer"
                            >
                              {excluindoId === item.id ? 'Apagando...' : 'Confirmar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmandoExclusaoId(null)}
                              disabled={excluindoId === item.id}
                              className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setErroExclusao(null);
                              setConfirmandoExclusaoId(item.id);
                            }}
                            aria-label={`Apagar registro de colheita ${item.quadraNome}`}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Apagar</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {modalAberto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">Registrar Colheita</h2>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                aria-label="Fechar modal"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleRegistrarColheita(e)} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="aluno-colheita-area-select"
                  className="block text-xs font-bold text-slate-600"
                >
                  Área Produtiva
                </label>
                <select
                  id="aluno-colheita-area-select"
                  value={areaSelecionadaId}
                  onChange={(e) => setAreaSelecionadaId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nome} ({a.codigo})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="aluno-colheita-situacao-select"
                  className="block text-xs font-bold text-slate-600"
                >
                  Situação
                </label>
                <select
                  id="aluno-colheita-situacao-select"
                  value={situacao}
                  onChange={(e) => setSituacao(e.target.value as SituacaoManejoPomar)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  <option value="concluido">Concluído</option>
                  <option value="planejado">Planejado</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="aluno-colheita-kg"
                  className="block text-xs font-bold text-slate-600"
                >
                  Quantidade Colhida (kg)
                </label>
                <input
                  id="aluno-colheita-kg"
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={quantidadeKg}
                  onChange={(e) => setQuantidadeKg(e.target.value)}
                  placeholder="Ex: 18.5"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-[#27633b] focus:bg-white focus:outline-hidden"
                />
              </div>
              <div>
                <label
                  htmlFor="aluno-colheita-destino"
                  className="block text-xs font-bold text-slate-600"
                >
                  Destinação da Colheita
                </label>
                <input
                  id="aluno-colheita-destino"
                  type="text"
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                  placeholder="Ex: Refeitório Estudantil IFPE, Doação, Feira..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-[#27633b] focus:bg-white focus:outline-hidden"
                />
              </div>
              <div>
                <label
                  htmlFor="aluno-colheita-descricao"
                  className="block text-xs font-bold text-slate-600"
                >
                  Observações (opcional)
                </label>
                <textarea
                  id="aluno-colheita-descricao"
                  rows={2}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Ex: Frutos maduros em ótimo padrão de qualidade."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-[#27633b] focus:bg-white focus:outline-hidden"
                />
              </div>
              {erroModal && (
                <p role="alert" className="text-xs font-semibold text-red-600">
                  {erroModal}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setModalAberto(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={salvando}>
                  Salvar Colheita
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PomarMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
    </div>
  );
};
