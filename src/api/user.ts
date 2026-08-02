import { apiGet } from '../lib/http';
import type { UserProfileVO } from '../types/api';
import type { AxiosRequestConfig } from 'axios';

/** 当前用户资料（手机号已脱敏） */
export function getMe(config?: AxiosRequestConfig): Promise<UserProfileVO> {
  return apiGet<UserProfileVO>('/api/v1/user/me', config);
}
