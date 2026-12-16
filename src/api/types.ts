/**
 * The only place that knows the taxit API's field names.
 * Raw types list just the fields the app reads: the real responses also hold
 * bank and pension details, which the app must never keep or log.
 */

type Envelope<T> = { code?: number; message?: string; data?: T };

export type LoginResponse = Envelope<{ token?: string }>;

export type ProfileResponse = Envelope<{
  company_id?: string;
  first_name?: string;
  last_name?: string;
  attendance_image_url?: string | null;
  employee?: { _id?: string; designation?: string | null; staff_id?: string | null } | null;
}>;

export type ClockResponse = Envelope<unknown>;

export type Employee = {
  id: string;
  firstName: string;
  lastName: string;
  designation?: string;
  staffId?: string;
  companyId?: string;
  attendanceImageUrl: string;
};

export class ProfileError extends Error {}

export function toToken(res: LoginResponse): string {
  const token = res.data?.token;
  if (!token) throw new Error('Login succeeded but no token came back. Contact support.');
  return token;
}

export function toEmployee(res: ProfileResponse): Employee {
  const d = res.data;
  const id = d?.employee?._id;
  if (!d || !id) throw new ProfileError('This account is not set up as an employee. Contact HR.');
  if (!d.attendance_image_url) throw new ProfileError('No attendance photo on file. Ask HR to add one.');
  return {
    id,
    firstName: d.first_name ?? '',
    lastName: d.last_name ?? '',
    designation: d.employee?.designation ?? undefined,
    staffId: d.employee?.staff_id ?? undefined,
    companyId: d.company_id,
    attendanceImageUrl: d.attendance_image_url,
  };
}
