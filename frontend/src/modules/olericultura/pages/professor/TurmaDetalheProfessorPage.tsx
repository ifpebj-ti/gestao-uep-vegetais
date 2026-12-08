import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Users,
  GraduationCap,
  Copy,
  CheckCircle2,
  Calendar,
  ArrowLeft,
  AlertCircle,
  Info,
} from 'lucide-react';
import { BackButton } from '../../../../components/BackButton';
import { Button } from '../../../../components/Button';
import { turmaService, Turma } from '../../../../services/turmaService';

export const TurmaDetalheProfessorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [turma, setTurma] = useState<Turma | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const carregarTurma = useCallback(async () => {
    if (!id) {
      setTurma(null);
      setCarregando(false);
      return;
    }

    setCarregando(true);
    setErro(null);
    try {
      // O backend retorna apenas turmas autorizadas ao professor/ADMIN autenticado.
      const turmas = await turmaService.listarTurmas();
      const encontrada = turmas.find((t) => t.id === id) ?? null;
      setTurma(encontrada);
    } catch (err: unknown) {
      setTurma(null);
      setErro(
        err instanceof Error ? err.message : 'Não foi possível carregar os detalhes da turma.'
      );
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    void carregarTurma();
  }, [carregarTurma]);

  const handleCopiarCodigo = () => {
    if (!turma) return;
    navigator.clipboard.writeText(turma.codigo);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  };

  if (carregando) {
    return (
      <div className="min-h-screen bg-[#f4f1e7] flex items-center justify-center p-4">
        <div role="status" className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#27633b] border-t-transparent" />
          <p className="mt-3 text-xs font-semibold text-[#27633b]">
            Carregando detalhes da turma...
          </p>
        </div>
      </div>
    );
  }

  if (erro) {
    return (
      <div className="min-h-screen bg-[#f4f1e7] flex items-center justify-center p-4">
        <div role="alert" className="max-w-md w-full bg-white rounded-3xl p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-12 w-12 text-red-500" />
          <h2 className="mt-4 text-xl font-extrabold text-slate-900">Erro ao carregar turma</h2>
          <p className="mt-2 text-xs text-slate-500">{erro}</p>
          <div className="mt-6">
            <Button
              variant="primary"
              size="md"
              onClick={() => navigate('/olericultura/professor/turmas')}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Voltar para Minhas Turmas
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!turma) {
    return (
      <div className="min-h-screen bg-[#f4f1e7] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-12 w-12 text-amber-500" />
          <h2 className="mt-4 text-xl font-extrabold text-slate-900">Turma não encontrada</h2>
          <p className="mt-2 text-xs text-slate-500">
            A turma solicitada não existe ou você não possui permissão para visualizá-la.
          </p>
          <div className="mt-6">
            <Button
              variant="primary"
              size="md"
              onClick={() => navigate('/olericultura/professor/turmas')}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Voltar para Minhas Turmas
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f1e7] text-slate-800 font-sans">
      {/* Header Superior */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-emerald-950/10 bg-white/90 px-4 backdrop-blur-md sm:px-6 shadow-xs">
        <div className="flex items-center gap-3">
          <BackButton to="/olericultura/professor/turmas" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-extrabold text-slate-900 text-lg">{turma.nome}</h1>
              <span className="rounded-full bg-[#27633b]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#27633b]">
                {turma.uep === 'olericultura' ? 'Horta / Olericultura' : 'Pomar / Fruticultura'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Semestre {turma.anoSemestre} &bull; Código: <strong>{turma.codigo}</strong>
            </p>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Painel Resumo da Turma */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {/* Card do Código de Acesso */}
          <div className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block">
                Código de Acesso dos Alunos
              </span>
              <p className="mt-2 text-3xl font-extrabold font-mono tracking-wider text-[#27633b]">
                {turma.codigo}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Compartilhe este código para os alunos ingressarem na turma.
              </p>
            </div>
            <div className="mt-4">
              <Button
                type="button"
                variant={copiado ? 'primary' : 'outline'}
                size="sm"
                fullWidth
                onClick={handleCopiarCodigo}
                leftIcon={copiado ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              >
                {copiado ? 'Código Copiado!' : 'Copiar Código'}
              </Button>
            </div>
          </div>

          {/* Card Total de Alunos */}
          <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Alunos Matriculados
              </span>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">
                {turma.quantidadeAlunos}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Discentes vinculados a esta turma no servidor.
              </p>
            </div>
            <div className="mt-4 flex items-center gap-1.5 text-xs text-emerald-700 font-bold">
              <Users className="h-4 w-4" />
              <span>Turma ativa no semestre {turma.anoSemestre}</span>
            </div>
          </div>

          {/* Card Informações Gerais */}
          <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Docente Responsável
              </span>
              <p className="mt-2 text-base font-extrabold text-slate-900">
                {turma.professorNome}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                UEP {turma.uep === 'olericultura' ? 'Olericultura' : 'Fruticultura'}
              </p>
            </div>
            <div className="mt-4 flex items-center gap-1 text-[11px] text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              <span>Criada em {new Date(turma.criadaEm).toLocaleDateString('pt-BR')}</span>
            </div>
          </div>
        </div>

        {/* Seção: Gestão detalhada de discentes (aguardando endpoint dedicado no backend) */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-[#27633b]" />
            <h2 className="text-lg font-bold text-slate-900">
              Alunos da Turma ({turma.quantidadeAlunos})
            </h2>
          </div>

          <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <Info className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-3 text-base font-bold text-slate-700">
              Listagem individual e remoção de alunos ainda indisponíveis nesta versão
            </h3>
            <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
              O vínculo de novos estudantes funciona normalmente pelo código{' '}
              <strong>{turma.codigo}</strong>. A gestão individual de discentes e exclusão de turmas
              será habilitada quando os respectivos endpoints estiverem disponíveis no servidor.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
