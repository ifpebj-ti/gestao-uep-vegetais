import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { CanteiroData, obterSetorPorCultura } from '../../data/horticulturaData';
import {
  Calendar,
  Sprout,
  FileText,
  Menu,
  UserCheck,
  Clock,
} from 'lucide-react';
import { FichaCampoOlericultura } from '../../components/FichaCampoOlericultura';
import { CronogramaSemanal } from '../../components/CronogramaSemanal';
import { TerrariumMenu } from '../../components/TerrariumMenu';
import { BackButton } from '../../../../components/BackButton';
import { Button } from '../../../../components/Button';
import { useAuth } from '../../../../contexts/AuthContext';
import { turmaService, TarefaAluno, RegistroHistoricoAluno } from '../../../../services/turmaService';
import { FichaCampoData, normalizarEspacamento } from '../../components/FichaCampoOlericultura';
import { ApiError } from '../../../../services/apiClient';
import { HistoricoFichaTimeline } from '../../components/HistoricoFichaTimeline';
import {
  AlunoResumo,
  FichaCampoApi,
  HistoricoFichaCampoApi,
  ModeloCultivoApi,
  canteiroService,
} from '../../../../services/canteiroService';
import { canteiroLayoutService } from '../../../../services/canteiroLayoutService';

export const parseDataPlantio = (valor?: string): Date | null => {
  if (!valor) return null;

  const iso = valor.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const brasileira = valor.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const partes = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : brasileira
      ? [Number(brasileira[3]), Number(brasileira[2]), Number(brasileira[1])]
      : null;
  if (!partes) return null;

  const [ano, mes, dia] = partes;
  const data = new Date(ano, mes - 1, dia);
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia
    ? data
    : null;
};

export const CanteiroDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Sidebar Menu State
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const profile: 'professor' | 'aluno' =
    user?.role?.toUpperCase() === 'PROFESSOR' ? 'professor' : 'aluno';
  const backPath = profile === 'aluno' ? '/olericultura/aluno/mapa' : '/mapa';
  const [canteiro, setCanteiro] = useState<CanteiroData | null>(null);
  const [carregandoCanteiro, setCarregandoCanteiro] = useState(true);
  const [erroCanteiro, setErroCanteiro] = useState<string | null>(null);
  const [fichaInicial, setFichaInicial] = useState<FichaCampoData | null>(null);
  const [podeEditar, setPodeEditar] = useState(false);
  const [carregandoFicha, setCarregandoFicha] = useState(false);
  const [erroFicha, setErroFicha] = useState('');
  const [responsaveis, setResponsaveis] = useState<AlunoResumo[]>([]);
  const [alunos, setAlunos] = useState<AlunoResumo[]>([]);
  const [idsResponsaveis, setIdsResponsaveis] = useState<string[]>([]);
  const [salvandoEquipe, setSalvandoEquipe] = useState(false);
  const salvandoEquipeRef = useRef(false);
  const [versaoEquipe, setVersaoEquipe] = useState(0);
  const [mensagemEquipe, setMensagemEquipe] = useState('');
  const [modelosCultivo, setModelosCultivo] = useState<ModeloCultivoApi[]>([]);
  const [modeloSelecionado, setModeloSelecionado] = useState<ModeloCultivoApi | null>(null);
  const [activeTab, setActiveTab] = useState<'ficha' | 'cronograma' | 'historico'>('ficha');
  const [tarefasAlunos, setTarefasAlunos] = useState<TarefaAluno[]>(() =>
    id ? turmaService.listarTarefas(id) : []
  );
  const [historicoAlunos, setHistoricoAlunos] = useState<RegistroHistoricoAluno[]>(() =>
    id ? turmaService.listarHistorico(id) : []
  );
  const [eventosFicha, setEventosFicha] = useState<HistoricoFichaCampoApi[]>([]);
  const [carregandoHistoricoFicha, setCarregandoHistoricoFicha] = useState(true);
  const [erroHistoricoFicha, setErroHistoricoFicha] = useState<string | null>(null);

  const carregarHistoricoFicha = useCallback(async (canteiroId: string) => {
    setCarregandoHistoricoFicha(true);
    setErroHistoricoFicha(null);
    try {
      setEventosFicha(await canteiroService.getHistorico(canteiroId));
    } catch {
      setErroHistoricoFicha('Não foi possível carregar as alterações da ficha.');
    } finally {
      setCarregandoHistoricoFicha(false);
    }
  }, []);

  const handleDarVisto = (tarefaId: string) => {
    turmaService.darVistoProfessor(tarefaId, user?.nome || 'Prof. George Henrique');
    if (id) {
      setTarefasAlunos(turmaService.listarTarefas(id));
      setHistoricoAlunos(turmaService.listarHistorico(id));
    }
  };

  const converterFicha = (dados: FichaCampoApi): FichaCampoData => ({
    grupo: dados.grupo || '',
    turma: dados.turma || '',
    canteiroCodigo: dados.canteiroCodigo || '',
    cultura: dados.cultura || '',
    variedade: dados.variedade || '',
    dataPlantio: dados.dataPlantio || '',
    espacamento: normalizarEspacamento(dados.espacamento),
    plantasPorCanteiro: dados.plantasPorCanteiro || '',
    previsaoColheita: dados.previsaoColheita || '',
    adubacao: dados.adubacao || '',
    controlePragas: dados.controlePragas || '',
    limpaCapina: dados.limpaCapina || '',
    obs: dados.obs || '',
    statusEntrega: (dados.statusEntrega || 'pendente') as FichaCampoData['statusEntrega'],
    dataEntrega: dados.dataEntrega || '',
    vistoProfessor: {
      assinado: dados.vistoAssinado,
      dataVisto: dados.dataVisto || undefined,
      parecer: dados.parecer || undefined,
    },
    persistida: dados.persistida,
    updatedAt: dados.updatedAt,
    updatedBy: dados.updatedBy,
    modeloCultivoId: dados.modeloCultivoId,
    areaCanteiroM2: dados.areaCanteiroM2,
    plantasPorCanteiroValor: dados.plantasPorCanteiroValor,
    previsaoKg: dados.previsaoKg,
  });

  useEffect(() => {
    if (!id) {
      setCarregandoCanteiro(false);
      setCanteiro(null);
      return;
    }

    let ativo = true;
    setCarregandoCanteiro(true);
    setErroCanteiro(null);
    setCanteiro(null);
    setCarregandoFicha(true);
    setErroFicha('');
    setCarregandoHistoricoFicha(true);
    setErroHistoricoFicha(null);

    canteiroLayoutService
      .buscarCanteiroPorId(id)
      .then((detalhe) => {
        if (!ativo) return;
        setCanteiro(detalhe.canteiro);
        setPodeEditar(detalhe.podeEditar);
        setResponsaveis(detalhe.responsaveis);
        setIdsResponsaveis(detalhe.responsaveis.map((aluno) => aluno.id));
        if (detalhe.ficha) {
          setFichaInicial(converterFicha(detalhe.ficha));
        }
        setCarregandoCanteiro(false);

        if (!user) {
          setCarregandoFicha(false);
          setCarregandoHistoricoFicha(false);
          return;
        }

        canteiroService
          .getFicha(id)
          .then((dados) => {
            if (!ativo) return;
            setFichaInicial(converterFicha(dados));
            setPodeEditar(true);
          })
          .catch((erro: unknown) => {
            if (!ativo) return;
            const mensagem =
              erro instanceof ApiError && erro.status === 403
                ? 'Você não tem permissão para acessar a ficha deste canteiro.'
                : erro instanceof Error
                  ? erro.message
                  : 'Não foi possível carregar a ficha do servidor.';
            setErroFicha(mensagem);
          })
          .finally(() => {
            if (ativo) setCarregandoFicha(false);
          });

        canteiroService
          .getHistorico(id)
          .then((eventos) => {
            if (ativo) setEventosFicha(eventos);
          })
          .catch(() => {
            if (ativo) setErroHistoricoFicha('Não foi possível carregar as alterações da ficha.');
          })
          .finally(() => {
            if (ativo) setCarregandoHistoricoFicha(false);
          });

        canteiroService
          .getResponsaveis(id)
          .then((estado) => {
            if (!ativo) return;
            setResponsaveis(estado.responsaveis);
            setIdsResponsaveis(estado.responsaveis.map((aluno) => aluno.id));
            setVersaoEquipe(estado.versao);
          })
          .catch(() => {
            if (ativo && detalhe.responsaveis.length === 0) setResponsaveis([]);
          });

        if (profile === 'professor') {
          canteiroService
            .getAlunos()
            .then((disponiveis) => {
              if (!ativo) return;
              setAlunos(disponiveis);
            })
            .catch(() => {
              if (ativo) setMensagemEquipe('Não foi possível carregar a equipe responsável.');
            });
        }
      })
      .catch((erro: unknown) => {
        if (!ativo) return;
        setCarregandoCanteiro(false);
        setCarregandoFicha(false);
        setCarregandoHistoricoFicha(false);
        if (erro instanceof ApiError && erro.status === 403) {
          setErroCanteiro(
            erro.message || 'Você não tem permissão para acessar este canteiro.',
          );
        } else if (erro instanceof ApiError && erro.status === 404) {
          setErroCanteiro(null);
          setCanteiro(null);
        } else {
          setErroCanteiro(
            erro instanceof Error ? erro.message : 'Não foi possível carregar o canteiro.',
          );
        }
      });

    return () => {
      ativo = false;
    };
  }, [id, user, profile]);

  useEffect(() => {
    if (!user) return;
    canteiroService.getModelosCultivo()
      .then(setModelosCultivo)
      .catch(() => setModelosCultivo([]));
  }, [user]);

  const salvarFicha = async (ficha: FichaCampoData) => {
    if (!id) return;
    const salva = await canteiroService.saveFicha(id, {
      canteiroId: id,
      grupo: ficha.grupo,
      turma: ficha.turma || canteiro?.turmaResponsavel || '',
      canteiroCodigo: ficha.canteiroCodigo,
      cultura: ficha.cultura,
      variedade: ficha.variedade,
      dataPlantio: ficha.dataPlantio,
      espacamento: ficha.espacamento,
      plantasPorCanteiro: ficha.plantasPorCanteiro,
      previsaoColheita: ficha.previsaoColheita,
      adubacao: ficha.adubacao,
      controlePragas: ficha.controlePragas,
      limpaCapina: ficha.limpaCapina,
      obs: ficha.obs,
      statusEntrega: ficha.statusEntrega,
      dataEntrega: ficha.dataEntrega || null,
      vistoAssinado: ficha.vistoProfessor?.assinado || false,
      dataVisto: ficha.vistoProfessor?.dataVisto || null,
      parecer: ficha.vistoProfessor?.parecer || null,
      updatedAt: null,
      updatedBy: null,
      persistida: ficha.persistida || false,
      modeloCultivoId: ficha.modeloCultivoId || null,
      areaCanteiroM2: ficha.areaCanteiroM2 ?? canteiro?.areaM2 ?? null,
      plantasPorCanteiroValor: ficha.plantasPorCanteiroValor || null,
      previsaoKg: ficha.previsaoKg || null,
    });
    setFichaInicial(converterFicha(salva));
    await carregarHistoricoFicha(id);
  };

  const salvarModelo = async (modelo: ModeloCultivoApi) => {
    const atualizado = await canteiroService.updateModeloCultivo(modelo.id, modelo);
    setModelosCultivo((atuais) => atuais.map((item) => item.id === atualizado.id ? atualizado : item));
    setModeloSelecionado((atual) => atual?.id === atualizado.id ? atualizado : atual);
  };

  const salvarEquipe = async () => {
    if (!id || idsResponsaveis.length > 3 || salvandoEquipeRef.current) return;
    const remocaoTotal = responsaveis.length > 0 && idsResponsaveis.length === 0;
    const confirmarRemocao = remocaoTotal
      && window.confirm('Confirmar a remoção de todos os responsáveis deste canteiro?');
    if (remocaoTotal && !confirmarRemocao) return;

    salvandoEquipeRef.current = true;
    setSalvandoEquipe(true);
    setMensagemEquipe('');
    try {
      const estado = await canteiroService.saveResponsaveis(
        id,
        idsResponsaveis,
        versaoEquipe,
        confirmarRemocao,
      );
      setResponsaveis(estado.responsaveis);
      setIdsResponsaveis(estado.responsaveis.map((aluno) => aluno.id));
      setVersaoEquipe(estado.versao);
      setMensagemEquipe('Equipe responsável salva com sucesso.');
    } catch (erro) {
      setMensagemEquipe(erro instanceof Error ? erro.message : 'Não foi possível salvar a equipe.');
    } finally {
      salvandoEquipeRef.current = false;
      setSalvandoEquipe(false);
    }
  };

  if (carregandoCanteiro) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f8f3] p-6 text-center font-sans">
        <div role="status" className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
          <p className="text-sm font-semibold text-[#27633b]">Carregando canteiro...</p>
        </div>
      </div>
    );
  }

  if (erroCanteiro) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f8f3] p-6 text-center font-sans">
        <div role="alert" className="rounded-2xl border border-amber-200 bg-white p-8 shadow-xl max-w-md">
          <h2 className="text-xl font-bold text-slate-800">Acesso indisponível</h2>
          <p className="mt-2 text-sm text-slate-600">{erroCanteiro}</p>
          <BackButton
            to={backPath}
            variant="solid"
            className="mt-6 w-full justify-center py-3 text-sm rounded-xl"
          />
        </div>
      </div>
    );
  }

  if (!canteiro) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f8f3] p-6 text-center font-sans">
        <div className="rounded-2xl border border-emerald-100 bg-white p-8 shadow-xl max-w-md">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-[#27633b]">
            <Sprout className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-2xl font-bold text-slate-800">Canteiro não encontrado</h2>
          <p className="mt-2 text-sm text-slate-500">
            O identificador solicitado não corresponde a nenhum canteiro ou setor cadastrado.
          </p>
          <BackButton
            to={backPath}
            variant="solid"
            className="mt-6 w-full justify-center py-3 text-sm rounded-xl"
          />
        </div>
      </div>
    );
  }

  const modeloDaFicha = modelosCultivo.find((modelo) => modelo.id === fichaInicial?.modeloCultivoId) || null;
  const modeloExibido = modeloSelecionado || modeloDaFicha;
  const cicloDiasExibido = modeloExibido?.cicloDias || canteiro.diasPrevistosColheita;
  const dataPlantioExibida = parseDataPlantio(fichaInicial?.dataPlantio);
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const diasPlantioExibidos = dataPlantioExibida && !Number.isNaN(dataPlantioExibida.getTime())
    ? Math.max(0, Math.floor((hoje.getTime() - dataPlantioExibida.getTime()) / 86_400_000))
    : canteiro.diasPlantio;
  const progressoCiclo = Math.min(100, Math.round((diasPlantioExibidos / Math.max(cicloDiasExibido, 1)) * 100));
  const culturaExibida = modeloExibido?.cultura?.trim() || fichaInicial?.cultura?.trim() || canteiro.cultura;
  const nomeCientificoExibido = modeloExibido?.variedade?.trim() || fichaInicial?.variedade?.trim() || canteiro.variedade;
  const setorExibido = obterSetorPorCultura(culturaExibida, canteiro.setor);
  const equipeExibida: AlunoResumo[] = responsaveis.length > 0
    ? responsaveis
    : canteiro.estudanteLider
      ? [{ id: `fallback-${canteiro.id}`, nome: canteiro.estudanteLider, email: '' }]
      : [];

  return (
    <div className="min-h-screen bg-[#f5f8f3] text-slate-800 pb-16 font-sans print:min-h-0 print:bg-white print:p-0 print:m-0">
      {/* ======================================================== */}
      {/* 1. TOP NAVIGATION: MENU E BOTÃO VOLTAR                  */}
      {/* ======================================================== */}
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-4 sm:px-6 print:hidden">
        <div className="flex items-center gap-3">
          {/* Botão Menu */}
          <button
            onClick={() => setIsMenuOpen(true)}
            aria-label="Abrir menu do sistema"
            className="group flex h-11 items-center gap-2 rounded-2xl bg-[#27633b] px-4 text-white shadow-md shadow-[#27633b]/20 hover:bg-[#1a4428] hover:scale-105 active:scale-95 transition"
            title="Menu do Sistema Terrarium"
          >
            <Menu className="h-4 w-4 transition group-hover:rotate-6" />
            <span className="text-xs font-bold tracking-wider uppercase">Menu</span>
          </button>

          {/* Botão Reutilizável de Voltar */}
          <BackButton to={backPath} />
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. CONTEÚDO PRINCIPAL                                    */}
      {/* ======================================================== */}
      <main className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 print:max-w-none print:m-0 print:p-0">

        {/* HERO SECTION */}
        <div className="relative overflow-hidden rounded-3xl border border-emerald-900/10 bg-gradient-to-br from-white via-emerald-50/20 to-emerald-100/30 p-6 sm:p-8 shadow-sm print:hidden">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">

            {/* Informações Básicas do Canteiro */}
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#27633b] font-mono text-sm font-bold text-white shadow-sm">
                  {canteiro.codigo}
                </span>
                {setorExibido && (
                  <span className="rounded-lg bg-emerald-100/80 px-2.5 py-1 text-xs font-semibold text-[#1a4428]">
                    {setorExibido}
                  </span>
                )}
                <span
                  style={{ backgroundColor: `${canteiro.statusColor}18`, color: canteiro.statusColor }}
                  className="rounded-lg px-3 py-1 text-xs font-bold"
                >
                  {canteiro.statusLabel}
                </span>
              </div>

              <div>
                <h1 className="break-words text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  {culturaExibida}
                </h1>
                {nomeCientificoExibido && (
                  <p className="mt-1 text-sm font-medium italic text-slate-500">
                    Nome científico: {nomeCientificoExibido}
                  </p>
                )}
              </div>
            </div>

            {/* Grupo Responsável e Turma (Diretamente no card maior) */}
            <div className="min-w-0 flex-1 space-y-3 sm:max-w-[380px] sm:min-w-[240px] sm:text-right">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Grupo Responsável:
                </span>
                <div className="mt-1 flex flex-wrap justify-start gap-1.5 sm:justify-end">
                  {equipeExibida.length > 0 ? equipeExibida.map((aluno) => (
                    <span
                      key={aluno.id}
                      className="max-w-full break-words rounded-lg bg-white/75 px-2 py-1 text-sm font-bold text-slate-900 shadow-sm"
                    >
                      {aluno.nome}
                    </span>
                  )) : (
                    <span className="text-sm font-semibold text-slate-500">Equipe não definida</span>
                  )}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Turma:
                </span>
                <p className="text-sm font-semibold text-slate-700 mt-0.5">
                  {canteiro.turmaResponsavel}
                </p>
              </div>
            </div>

          </div>

          {/* Ciclo Fenológico Progress Bar */}
          <div className="mt-6 border-t border-emerald-900/10 pt-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-2">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#27633b]" />
                <span>Ciclo Fenológico: {diasPlantioExibidos} de {cicloDiasExibido} dias estimados</span>
              </div>
              <span className="text-[#27633b] font-bold">{progressoCiclo}% completo</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200/80 p-0.5">
              <div
                style={{ width: `${progressoCiclo}%`, backgroundColor: canteiro.statusColor }}
                className="h-full rounded-full transition-all duration-700 shadow-sm"
              />
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* 3. SEÇÃO PRINCIPAL (LARGURA TOTAL): ABAS E FICHA DE CAMPO*/}
        {/* ======================================================== */}
        <div className="mt-8 space-y-6">
          {user && carregandoFicha && (
            <div className="rounded-xl border border-emerald-100 bg-white p-4 text-sm text-slate-600 shadow-sm">
              Carregando a ficha persistida do servidor...
            </div>
          )}

          {user && erroFicha && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-sm">
              {erroFicha}
            </div>
          )}

          {user && profile === 'professor' && !erroFicha && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Equipe responsável pelo canteiro</h2>
                  <p className="text-xs text-slate-500">Selecione até três alunos. Todos os selecionados poderão editar a ficha.</p>
                </div>
                <button
                  onClick={salvarEquipe}
                  disabled={salvandoEquipe || idsResponsaveis.length > 3}
                  className="rounded-xl bg-[#27633b] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1a4428] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {salvandoEquipe ? 'Salvando...' : 'Salvar equipe'}
                </button>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {alunos.map((aluno) => {
                  const selecionado = idsResponsaveis.includes(aluno.id);
                  return (
                    <label key={aluno.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-100 p-2 text-xs hover:bg-emerald-50">
                      <input
                        type="checkbox"
                        checked={selecionado}
                        onChange={() => setIdsResponsaveis((atuais) => selecionado
                          ? atuais.filter((idAluno) => idAluno !== aluno.id)
                          : [...atuais, aluno.id])}
                      />
                      <span className="min-w-0">
                        <span className="block font-semibold text-slate-800">{aluno.nome}</span>
                        <span className="block truncate text-slate-500">{aluno.email}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {idsResponsaveis.length > 3 && (
                <p className="mt-2 text-xs font-semibold text-red-700">A equipe deve possuir no máximo três alunos.</p>
              )}
              {mensagemEquipe && <p className="mt-2 text-xs font-semibold text-emerald-700">{mensagemEquipe}</p>}
            </section>
          )}

          {/* Navegação entre Abas (Sem "Parâmetros Agronômicos") */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto print:hidden">
            <button
              onClick={() => setActiveTab('ficha')}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition shrink-0 ${activeTab === 'ficha'
                  ? 'bg-[#27633b] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Ficha de Campo (Olericultura)</span>
            </button>
            <button
              onClick={() => setActiveTab('cronograma')}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition shrink-0 ${activeTab === 'cronograma'
                  ? 'bg-[#27633b] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Cronograma Semanal</span>
            </button>
            <button
              onClick={() => setActiveTab('historico')}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition shrink-0 ${activeTab === 'historico'
                  ? 'bg-[#27633b] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              Histórico & Linha do Tempo
            </button>
          </div>

          {/* Aba 1: Ficha de Campo Oficial do Professor George Guimarães */}
          {activeTab === 'ficha' && (
            <FichaCampoOlericultura
              canteiro={canteiro}
              perfil={profile}
              fichaInicial={fichaInicial}
              podeEditar={user ? podeEditar : false}
              onSalvar={user ? salvarFicha : undefined}
              modelosCultivo={modelosCultivo}
              onSalvarModelo={profile === 'professor' ? salvarModelo : undefined}
              onModeloSelecionado={setModeloSelecionado}
            />
          )}

          {/* Aba 2: Cronograma Semanal de Manejo (Substitui 'Manejo & Irrigação') */}
          {activeTab === 'cronograma' && (
            <CronogramaSemanal
              canteiroId={canteiro.id}
              modo="individual"
              perfil={profile}
            />
          )}

          {/* Aba 3: Histórico e Tarefas dos Alunos */}
          {activeTab === 'historico' && (
            <div className="space-y-6">
              <HistoricoFichaTimeline
                eventos={eventosFicha}
                carregando={carregandoHistoricoFicha}
                erro={erroHistoricoFicha}
              />
              {/* Tarefas e Visto do Professor */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Tarefas Práticas Registradas pelos Alunos
                    </h3>
                    <p className="text-xs text-slate-400">
                      Acompanhe as atividades dos alunos e assine o visto pedagógico
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                    {tarefasAlunos.filter((t) => t.vistoProfessor).length}/{tarefasAlunos.length} com Visto
                  </span>
                </div>

                {tarefasAlunos.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    Nenhuma tarefa lançada pelos alunos para este canteiro ainda.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {tarefasAlunos.map((tarefa) => (
                      <div
                        key={tarefa.id}
                        className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border p-3.5 transition ${
                          tarefa.concluida ? 'bg-emerald-50/40 border-emerald-200' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-xs font-bold ${
                                tarefa.concluida ? 'line-through text-slate-500' : 'text-slate-900'
                              }`}
                            >
                              {tarefa.titulo}
                            </span>
                            <span className="rounded-md bg-stone-200/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                              {tarefa.tipo}
                            </span>
                          </div>
                          {tarefa.descricao && (
                            <p className="mt-0.5 text-xs text-slate-500">{tarefa.descricao}</p>
                          )}
                          <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-400">
                            <span>Aluno: <strong>{tarefa.alunoNome}</strong> ({tarefa.alunoEmail})</span>
                            {tarefa.dataLimite && <span>Prazo: {tarefa.dataLimite}</span>}
                          </div>
                        </div>

                        <div>
                          {tarefa.vistoProfessor ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800">
                              <UserCheck className="h-4 w-4" />
                              <span>Visto concedido ({tarefa.vistoPor})</span>
                            </span>
                          ) : profile === 'professor' ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleDarVisto(tarefa.id)}
                              leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                            >
                              Dar Visto Docente
                            </Button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                              <Clock className="h-3.5 w-3.5" />
                              <span>Aguardando Visto</span>
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Diário de Campo / Linha do Tempo */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
                <h3 className="text-base font-bold text-slate-900">Linha do Tempo das Intervenções</h3>
                <ol className="relative border-l border-emerald-200 ml-3 space-y-5 text-xs">
                  {historicoAlunos.map((h) => (
                    <li key={h.id} className="ml-5">
                      <div className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-600" />
                      <span className="font-semibold text-slate-400">
                        {new Date(h.dataHora).toLocaleDateString('pt-BR')} às {new Date(h.dataHora).toLocaleTimeString('pt-BR')} &bull; por {h.alunoNome}
                      </span>
                      <h4 className="font-bold text-slate-800">{h.acao}</h4>
                      <p className="text-slate-500">{h.detalhes}</p>
                    </li>
                  ))}
                  <li className="ml-5">
                    <div className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-slate-400" />
                    <span className="font-semibold text-slate-400">{canteiro.dataPlantio}</span>
                    <h4 className="font-bold text-slate-800">Preparo do canteiro e plantio inicial</h4>
                    <p className="text-slate-500">Incorporação de composto orgânico da baia 4 da UEP.</p>
                  </li>
                </ol>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Menu Lateral Deslizante (TerrariumMenu) */}
      <TerrariumMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onFocusLocation={() => navigate(backPath)}
      />
    </div>
  );
};
