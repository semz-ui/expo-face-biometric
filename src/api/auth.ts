import { request } from './client';
import { toEmployee, toToken, type Employee, type LoginResponse, type ProfileResponse } from './types';

export async function login(email: string, password: string): Promise<string> {
  return toToken(await request<LoginResponse>('/auth/login', {
    method: 'POST',
    // Same extra fields the other mobile apps send with a login.
    body: { email, password, mobile: true, version: '4' },
  }));
}

export async function getProfile(token: string): Promise<Employee> {
  return toEmployee(await request<ProfileResponse>('/auth/profile', { token }));
}
