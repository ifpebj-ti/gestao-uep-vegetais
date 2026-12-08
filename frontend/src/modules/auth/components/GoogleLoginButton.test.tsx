import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const googleLoginMock = vi.fn();

vi.mock('@react-oauth/google', () => ({
  GoogleLogin: (props: {
    onSuccess: (response: { credential?: string }) => void;
    onError: () => void;
  }) => {
    googleLoginMock(props);
    return (
      <div>
        <button
          type="button"
          data-testid="google-oauth-success"
          onClick={() => props.onSuccess({ credential: 'google-id-token-valido' })}
        >
          Simular retorno Google válido
        </button>
        <button
          type="button"
          data-testid="google-oauth-empty"
          onClick={() => props.onSuccess({})}
        >
          Simular retorno Google sem token
        </button>
        <button
          type="button"
          data-testid="google-oauth-error"
          onClick={() => props.onError()}
        >
          Simular erro Google
        </button>
      </div>
    );
  },
}));

describe('GoogleLoginButton', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    googleLoginMock.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('deve desabilitar o botão e informar indisponibilidade quando VITE_GOOGLE_CLIENT_ID estiver ausente', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    const { GoogleLoginButton } = await import('./GoogleLoginButton');

    const onSuccess = vi.fn();
    const onError = vi.fn();

    render(<GoogleLoginButton onSuccess={onSuccess} onError={onError} />);

    const button = screen.getByRole('button', { name: /continuar com google/i });
    expect(button).toBeDisabled();
    expect(screen.getByText(/login com google indisponível neste ambiente/i)).toBeInTheDocument();
    expect(googleLoginMock).not.toHaveBeenCalled();

    fireEvent.click(button);
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('deve renderizar a integração real do Google quando VITE_GOOGLE_CLIENT_ID estiver configurado', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-google-client-id.apps.googleusercontent.com');
    const { GoogleLoginButton } = await import('./GoogleLoginButton');

    const onSuccess = vi.fn();
    const onError = vi.fn();

    render(<GoogleLoginButton onSuccess={onSuccess} onError={onError} />);

    expect(googleLoginMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Continuar com Google')).toBeInTheDocument();
    expect(
      screen.queryByText(/login com google indisponível neste ambiente/i)
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('google-oauth-success'));
    expect(onSuccess).toHaveBeenCalledWith('google-id-token-valido');

    fireEvent.click(screen.getByTestId('google-oauth-empty'));
    expect(onError).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('google-oauth-error'));
    expect(onError).toHaveBeenCalledTimes(2);
  });
});
