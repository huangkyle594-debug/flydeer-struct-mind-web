/** 错误码常量（与 flydeer-web / 后端对齐，仅列前端需要分支的） */
export const ErrorCode = {
  AUTH_ACCESS_TOKEN: 30010,
  AUTH_REFRESH_TOKEN: 30020,
  NEED_LOGIN: 31010,
  NEED_VERIFY: 31020,
  BAD_REQUEST: 40000,
  UNKNOWN: 999999,
  NETWORK: -1,
} as const;

export class ApiError extends Error {
  readonly code: number;
  readonly httpStatus: number;

  constructor(code: number, message: string, httpStatus: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}
