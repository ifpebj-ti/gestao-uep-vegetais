import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './apiClient';
import { adminService, isEmailInstitucionalDocente } from './adminService';

describe('adminService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('valida formatos de e-mail institucional docente sem conceder papéis', () => {
    expect(isEmailInstitucionalDocente('docente@belojardim.ifpe.edu.br')).toBe(true);
    expect(isEmailInstitucionalDocente('  DOCENTE@IFPE.EDU.BR ')).toBe(true);
    expect(isEmailInstitucionalDocente('estudante@discente.ifpe.edu.br')).toBe(false);
    expect(isEmailInstitucionalDocente('@ifpe.edu.br')).toBe(false);
    expect(isEmailInstitucionalDocente('invalido')).toBe(false);
  });

  it('aciona os endpoints administrativos de professores corretamente', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue([]);
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({});
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValue({});
    const reqSpy = vi.spyOn(apiClient, 'request').mockResolvedValue({});

    await adminService.listarProfessores();
    expect(getSpy).toHaveBeenCalledWith('/admin/professores');

    await adminService.criarProfessor({
      nome: 'Docente Novo',
      email: 'docente@belojardim.ifpe.edu.br',
      uep: 'olericultura',
    });
    expect(postSpy).toHaveBeenCalledWith('/admin/professores', {
      nome: 'Docente Novo',
      email: 'docente@belojardim.ifpe.edu.br',
      uep: 'olericultura',
    });

    await adminService.atualizarProfessor('prof-1', {
      nome: 'Docente Atualizado',
      email: 'docente@belojardim.ifpe.edu.br',
      uep: 'fruticultura',
    });
    expect(putSpy).toHaveBeenCalledWith('/admin/professores/prof-1', {
      nome: 'Docente Atualizado',
      email: 'docente@belojardim.ifpe.edu.br',
      uep: 'fruticultura',
    });

    await adminService.alterarUep('prof-1', 'olericultura');
    expect(reqSpy).toHaveBeenCalledWith('/admin/professores/prof-1/uep', {
      method: 'PATCH',
      body: JSON.stringify({ uep: 'olericultura' }),
    });

    await adminService.reenviarConvite('prof-1');
    expect(postSpy).toHaveBeenCalledWith('/admin/professores/prof-1/reenviar-convite');

    await adminService.alterarStatus('prof-1', false);
    expect(reqSpy).toHaveBeenCalledWith('/admin/professores/prof-1/status', {
      method: 'PATCH',
      body: JSON.stringify({ ativo: false }),
    });
  });
});
