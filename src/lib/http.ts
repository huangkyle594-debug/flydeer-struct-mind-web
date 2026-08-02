import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import type { ApiResult, JwtTokenVO } from '../types/api';
import { tokenStore } from './tokenStore';
import { ApiError, ErrorCode } from './apiError';

declare module 'axios' {
  export interface AxiosRequestConfig {
    /** 该请求已因刷新重放过一次，避免死循环 */
    _retry?: boolean;
    /** 静默请求：bootstrap 等场景不额外提示 */
    silent?: boolean;
  }
}

/**
 * 统一 axios 实例：用户 me 与业务 /api/struct-mind/v1 共用。
 * 路径写全 /api/...（vite 代理不 rewrite），refresh cookie Path 依赖路径原样。
 */
export const http = axios.create({
  baseURL: '/',
  timeout: 15000,
});

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStore.get();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise: Promise<string> | null = null;

function ensureRefreshed(): Promise<string> {
  refreshPromise ??= axios
    .post<ApiResult<JwtTokenVO>>('/api/v1/auth/refresh', null, { withCredentials: true })
    .then((res) => {
      const body = res.data;
      if (body.code !== 0 || !body.data?.accessToken) {
        throw new ApiError(body.code || ErrorCode.AUTH_REFRESH_TOKEN, body.message || '刷新登录态失败', res.status);
      }
      tokenStore.set(body.data.accessToken);
      return body.data.accessToken;
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

function isAuthPath(url: string | undefined): boolean {
  return !!url && url.startsWith('/api/v1/auth/');
}

function shouldRefresh(status: number, code: number | undefined): boolean {
  return status === 401 || code === ErrorCode.AUTH_ACCESS_TOKEN;
}

http.interceptors.response.use(
  (response) => {
    const body = response.data as ApiResult<unknown>;
    if (body && typeof body.code === 'number' && body.code !== 0) {
      return Promise.reject(new ApiError(body.code, body.message, response.status));
    }
    return response;
  },
  async (error: AxiosError<ApiResult<unknown>>) => {
    const config = error.config as (AxiosRequestConfig & InternalAxiosRequestConfig) | undefined;

    if (!error.response || !config) {
      return Promise.reject(new ApiError(ErrorCode.NETWORK, '网络异常，请检查网络后重试', 0));
    }

    const { status, data: body } = error.response;
    const code = body?.code;

    if (shouldRefresh(status, code) && !config._retry && !isAuthPath(config.url)) {
      config._retry = true;
      try {
        const token = await ensureRefreshed();
        config.headers.Authorization = `Bearer ${token}`;
        return http(config);
      } catch {
        tokenStore.clear();
        return Promise.reject(new ApiError(ErrorCode.NEED_LOGIN, '登录已过期', 401));
      }
    }

    if (body && typeof body.code === 'number') {
      return Promise.reject(new ApiError(body.code, body.message, status));
    }
    return Promise.reject(new ApiError(ErrorCode.UNKNOWN, '系统异常，请稍后重试', status));
  },
);

export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const res = await http.get<ApiResult<T>>(url, config);
  return res.data.data;
}

export async function apiPost<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const res = await http.post<ApiResult<T>>(url, data, config);
  return res.data.data;
}

export async function apiPatch<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const res = await http.patch<ApiResult<T>>(url, data, config);
  return res.data.data;
}

export async function apiPut<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const res = await http.put<ApiResult<T>>(url, data, config);
  return res.data.data;
}

export async function apiDelete<T = null>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const res = await http.delete<ApiResult<T>>(url, config);
  return res.data.data;
}
