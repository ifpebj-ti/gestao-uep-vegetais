import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthContext, AuthContextType } from './AuthContext';
import { UepProvider, useUep } from './UepContext';
import { UepType } from '../types/uep';

const UepConsumer: React.FC = () => {
  const { selectedUep, setSelectedUep, clearSelectedUep } = useUep();
  return (
    <div>
      <div data-testid="selected-uep">{selectedUep ?? 'NENHUMA'}</div>
      <button type="button" onClick={() => setSelectedUep('fruticultura')}>
        Tentar Fruticultura
      </button>
      <button type="button" onClick={() => setSelectedUep('olericultura')}>
        Tentar Olericultura
      </button>
      <button type="button" onClick={() => clearSelectedUep()}>
        Limpar UEP
      </button>
    </div>
  );
};

const buildAuthValue = (uep?: string): AuthContextType => ({
  user: {
    token: 'jwt-token',
    nome: 'Usuária Teste',
    email: 'usuario@example.test',
    role: 'ALUNO',
    uep,
  },
  isAuthenticated: true,
  isLoading: false,
  login: vi.fn(),
  loginWithGoogle: vi.fn(),
  completeMfaLogin: vi.fn(),
  logout: vi.fn(),
  refreshSession: vi.fn(),
});

describe('UepContext - Escopo Autoritativo em Memória (Issue #247)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('deve lançar erro explícito quando useUep for chamado fora de <UepProvider>', () => {
    const SemProvider: React.FC = () => {
      useUep();
      return null;
    };

    expect(() => render(<SemProvider />)).toThrow(
      /useUep deve ser utilizado dentro de um <UepProvider>/i
    );
  });

  it('SEGURANÇA: deve ignorar terrarium_selected_uep gravada em sessionStorage ou localStorage', () => {
    sessionStorage.setItem('terrarium_selected_uep', 'fruticultura');
    localStorage.setItem('terrarium_selected_uep', 'olericultura');

    render(
      <AuthContext.Provider value={buildAuthValue(undefined)}>
        <UepProvider>
          <UepConsumer />
        </UepProvider>
      </AuthContext.Provider>
    );

    expect(screen.getByTestId('selected-uep').textContent).toBe('NENHUMA');
  });

  it('SEGURANÇA: deve derivar selectedUep exclusivamente de AuthContext.user.uep', () => {
    const { rerender } = render(
      <AuthContext.Provider value={buildAuthValue('olericultura')}>
        <UepProvider initialUep={'fruticultura' as UepType}>
          <UepConsumer />
        </UepProvider>
      </AuthContext.Provider>
    );

    expect(screen.getByTestId('selected-uep').textContent).toBe('olericultura');

    rerender(
      <AuthContext.Provider value={buildAuthValue('fruticultura')}>
        <UepProvider initialUep={'olericultura' as UepType}>
          <UepConsumer />
        </UepProvider>
      </AuthContext.Provider>
    );

    expect(screen.getByTestId('selected-uep').textContent).toBe('fruticultura');
  });

  it('SEGURANÇA: setSelectedUep e clearSelectedUep devem ser no-ops sem gravar em storage', () => {
    render(
      <AuthContext.Provider value={buildAuthValue('olericultura')}>
        <UepProvider>
          <UepConsumer />
        </UepProvider>
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole('button', { name: /tentar fruticultura/i }));
    expect(screen.getByTestId('selected-uep').textContent).toBe('olericultura');
    expect(sessionStorage.getItem('terrarium_selected_uep')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /limpar uep/i }));
    expect(screen.getByTestId('selected-uep').textContent).toBe('olericultura');
  });

  it('deve utilizar initialUep somente quando user.uep estiver ausente ou inválido', () => {
    render(
      <AuthContext.Provider value={buildAuthValue('invalida')}>
        <UepProvider initialUep="fruticultura">
          <UepConsumer />
        </UepProvider>
      </AuthContext.Provider>
    );

    expect(screen.getByTestId('selected-uep').textContent).toBe('fruticultura');
  });
});
