import { APP_CONFIG } from '../config/constants';
import { authService } from './authService';
import { fetchApi } from './fetchApi';

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  skipAuth?: boolean;
}

export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'HTTP_ERROR'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE'
  | (string & {});

export class ApiError extends Error {
  status: number;
  data: unknown;
  code: ApiErrorCode;

  constructor(message: string, status: number, data?: unknown, code: ApiErrorCode = 'HTTP_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.code = code;
  }
}

export const apiClient = {
  baseUrl: APP_CONFIG.apiBaseUrl,

  async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const { timeoutMs = 15000, skipAuth = false, headers = {}, ...customConfig } = options;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const fullUrl = endpoint.startsWith('http')
      ? endpoint
      : `${this.baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

    const requestHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(headers as Record<string, string>),
    };

    if (!skipAuth) {
      const session = authService.getSession();
      if (session?.token) {
        requestHeaders['Authorization'] = `Bearer ${session.token}`;
      }
    }

    try {
      const response = await fetchApi(fullUrl, {
        ...customConfig,
        headers: requestHeaders,
        signal: controller.signal,
      });

      // Interceptor de 401 (Sessão Expirada / Token Inválido)
      if (response.status === 401 && !skipAuth) {
        authService.logout();
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
          window.location.href = '/login?expired=true';
        }
        throw new ApiError('Sessão expirada. Por favor, autentique-se novamente.', 401, undefined, 'UNAUTHORIZED');
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        const errorMessage =
          errorData?.message ||
          errorData?.erro ||
          `Erro ${response.status}: Requisição falhou.`;
        const errorCode: ApiErrorCode =
          typeof errorData?.codigo === 'string' && errorData.codigo.trim()
            ? errorData.codigo
            : 'HTTP_ERROR';
        throw new ApiError(errorMessage, response.status, errorData, errorCode);
      }

      // Se a resposta for 204 No Content
      if (response.status === 204) {
        return {} as T;
      }

      try {
        return (await response.json()) as T;
      } catch (parseError: unknown) {
        throw new ApiError(
          'Resposta inválida recebida do servidor.',
          response.status,
          parseError,
          'INVALID_RESPONSE'
        );
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ApiError(
          'A requisição excedeu o tempo limite (timeout). Verifique sua conexão.',
          408,
          err,
          'TIMEOUT'
        );
      }
      throw new ApiError(
        'Não foi possível comunicar com o servidor. Verifique sua conexão com a internet.',
        0,
        err,
        'NETWORK_ERROR'
      );
    } finally {
      clearTimeout(timeoutId);
    }
  },

  get<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  },

  post<T>(endpoint: string, data?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: data !== undefined ? JSON.stringify(data) : undefined,
    });
  },

  put<T>(endpoint: string, data?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: data !== undefined ? JSON.stringify(data) : undefined,
    });
  },

  delete<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  },
};
