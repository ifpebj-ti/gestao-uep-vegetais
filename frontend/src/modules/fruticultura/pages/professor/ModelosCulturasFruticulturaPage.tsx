import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Apple,
  Edit3,
  Leaf,
  Menu,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { BackButton } from '../../../../components/BackButton';
import { Button } from '../../../../components/Button';
import { UnauthorizedAccess } from '../../../../components/UnauthorizedAccess';
import { PomarMenu } from '../../components/PomarMenu';
import { APP_CONFIG } from '../../../../config/constants';
import { useAuth } from '../../../../contexts/AuthContext';
import { ApiError } from '../../../../services/apiClient';
import {
  ModeloCultivoApi,
  UnidadeProducao,
  canteiroService,
} from '../../../../services/canteiroService';

export const ModelosCulturasFruticulturaPage: React.FC = () => {
  const { user } = useAuth();
  const requestIdRef = useRef(0);

  const isProfessorFruticultura =
    user?.role === 'PROFESSOR' && user?.uep === 'fruticultura';

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [modelos, setModelos] = useState<ModeloCultivoApi[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<{ status?: number; message: string } | null>(null);
  const [busca, setBusca] = useState('');

  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [cultura, setCultura] = useState('');
  const [variedade, setVariedade] = useState('');
  const [categoria, setCategoria] = useState('Frutífera');
  const [cicloDias, setCicloDias] = useState('180');
  const [espacamentoLinhasM, setEspacamentoLinhasM] = useState('4.0');
  const [espacamentoPlantasM, setEspacamentoPlantasM] = useState('4.0');
  const [pesoMedioKgPorPlanta, setPesoMedioKgPorPlanta] = useState('12.0');
  const [unidadeProducao, setUnidadeProducao] = useState<UnidadeProducao>('KG');
  const [fatorAproveitamento, setFatorAproveitamento] = useState('0.85');
  const [salvando, setSalvando] = useState(false);
  const [erroModal, setErroModal] = useState<string | null>(null);

  const carregarModelos = useCallback(async () => {
    if (!isProfessorFruticultura) {
      setIsLoading(false);
      return;
    }
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorState(null);
    try {
      const lista = await canteiroService.getModelosCultivo();
      if (reqId !== requestIdRef.current) return;
      setModelos(lista);
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;
      setErrorState({
        status: err instanceof ApiError ? err.status : undefined,
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os modelos de culturas.',
      });
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [isProfessorFruticultura]);

  useEffect(() => {
    void carregarModelos();
    return () => {
      requestIdRef.current++;
    };
  }, [carregarModelos]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return modelos;
    return modelos.filter(
      (m) =>
        m.cultura.toLowerCase().includes(termo) ||
        (m.variedade || '').toLowerCase().includes(termo) ||
        (m.categoria || '').toLowerCase().includes(termo)
    );
  }, [modelos, busca]);

  if (!isProfessorFruticultura) {
    const roleLabel = user?.role
      ? `${user.role}${user.uep ? ` (${user.uep})` : ''}`
      : undefined;
    return <UnauthorizedAccess userRole={roleLabel} />;
  }

  const abrirNovo = () => {
    setEditandoId(null);
    setCultura('');
    setVariedade('');
    setCategoria('Frutífera');
    setCicloDias('180');
    setEspacamentoLinhasM('4.0');
    setEspacamentoPlantasM('4.0');
    setPesoMedioKgPorPlanta('12.0');
    setUnidadeProducao('KG');
    setFatorAproveitamento('0.85');
    setErroModal(null);
    setModalAberto(true);
  };

  const abrirEdicao = (m: ModeloCultivoApi) => {
    setEditandoId(m.id);
    setCultura(m.cultura);
    setVariedade(m.variedade || '');
    setCategoria(m.categoria || 'Frutífera');
    setCicloDias(String(m.cicloDias ?? 180));
    setEspacamentoLinhasM(String(m.espacamentoLinhasM));
    setEspacamentoPlantasM(String(m.espacamentoPlantasM));
    setPesoMedioKgPorPlanta(String(m.pesoMedioKgPorPlanta));
    setUnidadeProducao(m.unidadeProducao);
    setFatorAproveitamento(String(m.fatorAproveitamento));
    setErroModal(null);
    setModalAberto(true);
  };

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModal(null);
    if (!cultura.trim()) {
      setErroModal('Informe o nome da cultura frutífera.');
      return;
    }

    const payload = {
      cultura: cultura.trim(),
      variedade: variedade.trim() || null,
      categoria: categoria.trim() || 'Frutífera',
      cicloDias: Number(cicloDias),
      espacamentoLinhasM: Number(espacamentoLinhasM),
      espacamentoPlantasM: Number(espacamentoPlantasM),
      produtividadeKgPorPlanta: Number(pesoMedioKgPorPlanta),
      pesoMedioKgPorUnidade: null,
      pesoMedioKgPorPlanta: Number(pesoMedioKgPorPlanta),
      unidadeProducao,
      fatorAproveitamento: Number(fatorAproveitamento),
      ativo: true,
    };

    setSalvando(true);
    try {
      if (editandoId) {
        const modeloAtual = modelos.find((modelo) => modelo.id === editandoId);
        const atualizado = await canteiroService.updateModeloCultivo(editandoId, {
          ...payload,
          versao: modeloAtual?.versao ?? 0,
        });
        setModelos((prev) => prev.map((m) => (m.id === editandoId ? atualizado : m)));
      } else {
        const criado = await canteiroService.createModeloCultivo(payload);
        setModelos((prev) => [criado, ...prev]);
      }
      setModalAberto(false);
    } catch (err: unknown) {
      setErroModal(
        err instanceof Error ? err.message : 'Não foi possível salvar o modelo de cultura.'
      );
    } finally {
      setSalvando(false);
    }
  };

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

          <BackButton to="/fruticultura/professor/pomar" />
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
              Modelos de Culturas &bull; UEP Fruticultura
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 space-y-6">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-[#1a4428]">
              <Leaf className="h-3.5 w-3.5" />
              <span>Pomar Experimental</span>
            </span>
            <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900">
              Modelos de Culturas Frutíferas
            </h1>
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={abrirNovo}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Novo Modelo
          </Button>
        </section>

        {isLoading && (
          <div
            role="status"
            className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-emerald-900/10 bg-white px-6 py-16 text-center shadow-sm"
          >
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
            <p className="text-sm font-bold text-slate-800">
              Carregando modelos de culturas...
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
              Não foi possível carregar os modelos
            </h2>
            <p className="mt-2 text-xs text-slate-600">{errorState.message}</p>
            <div className="mt-5 flex justify-center">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => void carregarModelos()}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Tentar novamente
              </Button>
            </div>
          </div>
        )}

        {!isLoading && !errorState && (
          <>
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar cultura ou variedade..."
                aria-label="Buscar modelo de cultura"
                className="w-full rounded-2xl border border-emerald-900/10 bg-white pl-10 pr-4 py-2.5 text-sm shadow-xs focus:border-[#27633b] focus:outline-hidden"
              />
            </div>

            {filtrados.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-emerald-900/20 bg-white p-12 text-center shadow-xs">
                <Leaf className="mx-auto h-12 w-12 text-slate-300" />
                <h2 className="mt-3 text-base font-bold text-slate-700">
                  Nenhum modelo de cultura cadastrado
                </h2>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filtrados.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#27633b]">
                          {m.categoria || 'Frutífera'}
                        </span>
                        <h2 className="mt-2 text-lg font-extrabold text-slate-900">{m.cultura}</h2>
                        {m.variedade && (
                          <p className="text-xs text-slate-500">Variedade: {m.variedade}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => abrirEdicao(m)}
                        aria-label={`Editar modelo ${m.cultura}`}
                        className="rounded-xl p-2 text-slate-400 hover:bg-emerald-50 hover:text-[#27633b] cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                      <span>Ciclo: {m.cicloDias ?? '—'} dias</span>
                      <span>
                        Espaçamento: {m.espacamentoLinhasM}x{m.espacamentoPlantasM}m
                      </span>
                      <span>Peso/planta: {m.pesoMedioKgPorPlanta} kg</span>
                      <span>Unidade: {m.unidadeProducao}</span>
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
              <h2 className="text-lg font-bold text-slate-900">
                {editandoId ? 'Editar Modelo de Cultura' : 'Novo Modelo de Cultura'}
              </h2>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                aria-label="Fechar modal"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSalvar(e)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="modelo-cultura" className="block text-xs font-bold text-slate-600">
                  Cultura Frutífera
                </label>
                <input
                  id="modelo-cultura"
                  type="text"
                  value={cultura}
                  onChange={(e) => setCultura(e.target.value)}
                  placeholder="Ex: Goiaba"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="modelo-variedade"
                    className="block text-xs font-bold text-slate-600"
                  >
                    Variedade
                  </label>
                  <input
                    id="modelo-variedade"
                    type="text"
                    value={variedade}
                    onChange={(e) => setVariedade(e.target.value)}
                    placeholder="Ex: Paluma"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="modelo-ciclo" className="block text-xs font-bold text-slate-600">
                    Ciclo (dias)
                  </label>
                  <input
                    id="modelo-ciclo"
                    type="number"
                    min={1}
                    max={730}
                    value={cicloDias}
                    onChange={(e) => setCicloDias(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="modelo-esp-linhas"
                    className="block text-xs font-bold text-slate-600"
                  >
                    Entre linhas (m)
                  </label>
                  <input
                    id="modelo-esp-linhas"
                    type="number"
                    step="0.1"
                    value={espacamentoLinhasM}
                    onChange={(e) => setEspacamentoLinhasM(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="modelo-esp-plantas"
                    className="block text-xs font-bold text-slate-600"
                  >
                    Entre plantas (m)
                  </label>
                  <input
                    id="modelo-esp-plantas"
                    type="number"
                    step="0.1"
                    value={espacamentoPlantasM}
                    onChange={(e) => setEspacamentoPlantasM(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="modelo-peso" className="block text-xs font-bold text-slate-600">
                    Kg/planta
                  </label>
                  <input
                    id="modelo-peso"
                    type="number"
                    step="0.1"
                    value={pesoMedioKgPorPlanta}
                    onChange={(e) => setPesoMedioKgPorPlanta(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {erroModal && (
                <p role="alert" className="text-xs font-semibold text-red-600">
                  {erroModal}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setModalAberto(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={salvando}>
                  Salvar Modelo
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
