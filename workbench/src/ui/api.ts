// ABOUTME: 页面唯一数据出口：经 page.fetch 调用本 App API，统一拆解业务错误信封。

import { pageConnection } from './connection';
import { isApiErrorEnvelope } from '../contracts/simcity';

export class ApiError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const page = await pageConnection;
  const init: RequestInit = { method, headers: { 'content-type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const response = await page.fetch(path, init);
  let value: unknown = null;
  try {
    value = await response.json();
  } catch {
    throw new ApiError('RESPONSE_INVALID', '服务响应格式不正确，请稍后重试');
  }
  if (isApiErrorEnvelope(value)) {
    throw new ApiError(value.error.code, value.error.message ?? value.error.code);
  }
  if (!response.ok) {
    throw new ApiError(`HTTP_${response.status}`, '服务暂时不可用，请稍后重试');
  }
  return value as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>('GET', path);
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>('POST', path, body ?? {});
}

export function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return request<T>('PUT', path, body ?? {});
}

export function apiDelete<T>(path: string, body?: unknown): Promise<T> {
  return request<T>('DELETE', path, body ?? {});
}
