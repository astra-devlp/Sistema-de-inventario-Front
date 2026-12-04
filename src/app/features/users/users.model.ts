import type { UserRole } from '@core/auth/auth.model';

/** `PATCH /users` es cerrado (422 con campos de más); `is_active` solo se envía al editar. */
export interface UserPayload {
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  phone: string | null;
  is_active?: boolean;
}
