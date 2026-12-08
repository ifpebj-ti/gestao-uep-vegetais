import React from 'react';
import { GoogleLogin, CredentialResponse } from '@react-oauth/google';

interface GoogleLoginButtonProps {
  onSuccess: (credential: string) => void;
  onError: () => void;
  disabled?: boolean;
}

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

const GoogleOfficialIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 256 262"
    aria-hidden="true"
    className={className}
  >
    <path
      fill="#4285F4"
      d="M255.878 133.451c0-10.734-.871-18.567-2.756-26.69H130.55v48.448h71.947c-1.45 12.04-9.283 30.172-26.69 42.356l-.244 1.622 38.755 30.023 2.685.268c24.659-22.774 38.875-56.282 38.875-96.027"
    />
    <path
      fill="#34A853"
      d="M130.55 261.1c35.248 0 64.839-11.605 86.453-31.622l-41.196-31.913c-11.024 7.688-25.82 13.055-45.257 13.055-34.523 0-63.824-22.773-74.269-54.25l-1.531.13-40.298 31.187-.527 1.465C35.393 231.798 79.49 261.1 130.55 261.1"
    />
    <path
      fill="#FBBC05"
      d="M56.281 156.37c-2.756-8.123-4.351-16.827-4.351-25.82 0-8.994 1.595-17.697 4.206-25.82l-.073-1.73L15.26 71.312l-1.335.635C5.077 89.644 0 109.517 0 130.55s5.077 40.905 13.925 58.602l42.356-32.782"
    />
    <path
      fill="#EB4335"
      d="M130.55 50.479c24.514 0 41.05 10.589 50.479 19.438l36.844-35.974C195.245 12.91 165.798 0 130.55 0 79.49 0 35.393 29.301 13.925 71.947l42.211 32.783c10.59-31.477 39.891-54.251 74.414-54.251"
    />
  </svg>
);

export const GoogleLoginButton: React.FC<GoogleLoginButtonProps> = ({
  onSuccess,
  onError,
  disabled = false,
}) => {
  if (!googleClientId) {
    return (
      <div className="space-y-1.5">
        <button
          type="button"
          disabled
          title="Login com Google indisponível neste ambiente"
          className="relative flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#27633b] via-[#1f5534] to-[#174b32] px-4 text-sm font-bold text-white opacity-75 shadow-md shadow-[#174b32]/20"
        >
          <span className="absolute left-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-white shadow-xs">
            <GoogleOfficialIcon className="h-4 w-4" />
          </span>
          <span>Continuar com Google</span>
        </button>
        <p className="text-center text-[11px] text-slate-400">
          Login com Google indisponível neste ambiente
        </p>
      </div>
    );
  }

  const handleSuccess = (response: CredentialResponse) => {
    if (!response.credential) {
      onError();
      return;
    }
    onSuccess(response.credential);
  };

  return (
    <div
      className={`group relative h-12 w-full overflow-hidden rounded-xl focus-within:ring-2 focus-within:ring-[#27633b]/40 focus-within:ring-offset-2 ${
        disabled ? 'pointer-events-none opacity-65' : ''
      }`}
    >
      {/* Apresentação visual verde institucional alinhada à identidade do Terrarium */}
      <div
        aria-hidden="true"
        className="pointer-events-none flex h-full w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#27633b] via-[#1f5534] to-[#174b32] px-4 text-sm font-bold text-white shadow-md shadow-[#174b32]/25 transition group-hover:from-[#1f5534] group-hover:to-[#123c27]"
      >
        <span className="absolute left-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-white shadow-xs">
          <GoogleOfficialIcon className="h-4 w-4" />
        </span>
        <span>Continuar com Google</span>
      </div>

      {/* Camada interativa oficial do Google Identity Services (fluxo real preservado) */}
      <div className="absolute inset-0 flex items-center justify-center opacity-[0.001]">
        <GoogleLogin
          onSuccess={handleSuccess}
          onError={onError}
          text="continue_with"
          theme="outline"
          size="large"
          shape="rectangular"
          width="400"
        />
      </div>
    </div>
  );
};
