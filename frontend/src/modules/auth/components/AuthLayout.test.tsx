import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import packageJson from '../../../../package.json';
import { AuthLayout } from './AuthLayout';

describe('AuthLayout', () => {
  it('exibe a versão sincronizada no rodapé', () => {
    render(
      <AuthLayout>
        <div>Formulário de autenticação</div>
      </AuthLayout>
    );

    expect(screen.getByText(`Terrarium v${packageJson.version}`)).toBeInTheDocument();
  });

  it('renderiza o modo mapa centralizado com ondas verdes, marca e identificação institucional', () => {
    render(
      <AuthLayout variant="map">
        <div>Formulário de login</div>
      </AuthLayout>
    );

    const main = screen.getByRole('main');
    expect(main.className).toContain('items-center');
    expect(main.className).toContain('justify-center');
    expect(screen.getByTestId('login-map-backdrop')).toBeInTheDocument();
    expect(screen.getByTestId('login-organic-waves')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Terrarium' })).toBeInTheDocument();
    expect(screen.getByText('Gestão de UEPs - Vegetais')).toBeInTheDocument();
    expect(screen.getByText('IFPE')).toBeInTheDocument();
    expect(screen.getByText('Belo Jardim')).toBeInTheDocument();
    expect(screen.queryByText(`Terrarium v${packageJson.version}`)).not.toBeInTheDocument();
  });

  it('oculta o cabeçalho da marca no modo mapa quando hideBrandHeader está ativo', () => {
    render(
      <AuthLayout variant="map" hideBrandHeader>
        <div>Conteúdo sem cabeçalho da marca</div>
      </AuthLayout>
    );

    expect(screen.getByTestId('login-map-backdrop')).toBeInTheDocument();
    expect(screen.getByTestId('login-organic-waves')).toBeInTheDocument();
    expect(screen.getByText('Conteúdo sem cabeçalho da marca')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Terrarium' })).not.toBeInTheDocument();
    expect(screen.queryByText('Gestão de UEPs - Vegetais')).not.toBeInTheDocument();
  });
});
