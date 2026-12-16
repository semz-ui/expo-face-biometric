import { request } from './client';
import { FALLBACK_COMPANY_ID } from './config';
import type { ClockResponse, Employee } from './types';
import type { Fix } from '@/location/get-location';

export type ClockType = 'clock-in' | 'clock-out';

/** Records the clock-in/out. Returns the server's message for display. */
export async function clockEmployee(
  token: string,
  employee: Employee,
  type: ClockType,
  location: Fix,
): Promise<string | undefined> {
  const res = await request<ClockResponse>('/attendance/clock-employee', {
    method: 'POST',
    token,
    query: { company_id: employee.companyId ?? FALLBACK_COMPANY_ID },
    body: {
      employee_id: employee.id,
      type,
      latitude: location.latitude,
      longitude: location.longitude,
      accuracy: location.accuracy,
    },
  });
  return res.message;
}
