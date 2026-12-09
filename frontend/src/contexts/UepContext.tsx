import React, { createContext, useContext, useMemo } from 'react';
import { UepType } from '../types/uep';
import { AuthContext } from './AuthContext';

export interface UepContextType {
  selectedUep: UepType | null;
  setSelectedUep: (uep: UepType) => void;
  clearSelectedUep: () => void;
}

export const UepContext = createContext<UepContextType | undefined>(undefined);

interface UepProviderProps {
  children: React.ReactNode;
  initialUep?: UepType;
}

const noop = () => {};

/**
 * Expõe a UEP autoritativa confirmada pela sessão autenticada do backend (`user.uep`).
 *
 * REQUISITO APPSEC (Issue #247):
 * Não lê nem grava `sessionStorage`/`localStorage` e não permite alteração manual
 * de UEP pelo cliente como fonte de autorização.
 */
export const UepProvider: React.FC<UepProviderProps> = ({ children, initialUep }) => {
  const authContext = useContext(AuthContext);

  const authoritativeUep: UepType | null = useMemo(() => {
    const backendUep = authContext?.user?.uep;
    if (backendUep === 'olericultura' || backendUep === 'fruticultura') {
      return backendUep;
    }
    return initialUep ?? null;
  }, [authContext?.user?.uep, initialUep]);

  return (
    <UepContext.Provider
      value={{
        selectedUep: authoritativeUep,
        setSelectedUep: noop,
        clearSelectedUep: noop,
      }}
    >
      {children}
    </UepContext.Provider>
  );
};

export const useUep = (): UepContextType => {
  const context = useContext(UepContext);
  if (!context) {
    throw new Error('useUep deve ser utilizado dentro de um <UepProvider>');
  }
  return context;
};
