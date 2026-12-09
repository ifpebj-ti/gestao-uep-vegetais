export interface RegistroColheitaItem {
  id: string;
  canteiroId: string;
  canteiroCodigo: string;
  cultura: string;
  variedade: string;
  turma: string;
  responsavel: string;
  dataColheita: string;
  kgProduzidos: number;
  kgPrevistos: number;
  destino: string;
  observacao?: string;
  status: 'colhido' | 'pronto_colheita' | 'em_ciclo';
}

const STORAGE_KEY = 'terrarium_uep_registros_colheita_v2';

// Sem seeds operacionais ou nomes pessoais no bundle público (Issue #247).
export const REGISTROS_COLHEITA_INICIAIS: RegistroColheitaItem[] = [];

function gerarIdColheita(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `colheita-${crypto.randomUUID()}`;
  }
  return `colheita-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function carregarRegistrosColheita(): RegistroColheitaItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const salvo = window.localStorage.getItem(STORAGE_KEY);
    if (!salvo) return [];
    const parsed = JSON.parse(salvo);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback vazio em caso de erro de leitura no localStorage
  }
  return [];
}

export function salvarRegistrosColheita(registros: RegistroColheitaItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(registros));
  } catch {
    // Ignorar falha de quota
  }
}

export function obterColheitasDoCanteiro(canteiroId: string, canteiroCodigo?: string): RegistroColheitaItem[] {
  const todos = carregarRegistrosColheita();
  return todos.filter(
    (item) =>
      item.canteiroId === canteiroId ||
      (canteiroCodigo && item.canteiroCodigo.toLowerCase() === canteiroCodigo.toLowerCase())
  );
}

/**
 * Salva (ou atualiza) a colheita única daquele canteiro no ciclo atual.
 */
export function adicionarRegistroColheita(novo: Omit<RegistroColheitaItem, 'id'>): RegistroColheitaItem[] {
  const atuais = carregarRegistrosColheita();
  const semEsteCanteiro = atuais.filter(
    (item) =>
      item.canteiroId !== novo.canteiroId &&
      item.canteiroCodigo.toLowerCase() !== novo.canteiroCodigo.toLowerCase()
  );
  const itemComId: RegistroColheitaItem = {
    ...novo,
    id: gerarIdColheita(),
  };
  const atualizados = [itemComId, ...semEsteCanteiro];
  salvarRegistrosColheita(atualizados);
  return atualizados;
}

export function removerRegistroColheita(id: string): RegistroColheitaItem[] {
  const atuais = carregarRegistrosColheita();
  const atualizados = atuais.filter((item) => item.id !== id);
  salvarRegistrosColheita(atualizados);
  return atualizados;
}
