import type {
  AuthenticatedUser,
  CreateInspectionInput,
  InspectionListItem,
  InspectionResult,
  Lga,
  PageMeta,
  RegisterInput,
  Role,
  School,
  UpdateUserInput,
  UserStatus,
  UserSummary,
  Zone,
} from './types';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

async function request<T>(
  path: string,
  init?: RequestInit,
  retried = false,
): Promise<T> {
  const isFormData = init?.body instanceof FormData;
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  });

  if (res.status === 204) return undefined as T;

  const body = await res.json().catch(() => ({}));

  if (
    res.status === 401 &&
    !retried &&
    path !== '/auth/refresh' &&
    path !== '/auth/login'
  ) {
    try {
      await request('/auth/refresh', { method: 'POST' }, true);
      return request<T>(path, init, true);
    } catch {
      throw new ApiClientError(401, 'Session expired. Please log in again.');
    }
  }

  if (!res.ok) {
    const rawMessage = body?.error?.message ?? body?.message;
    const message = Array.isArray(rawMessage)
      ? (rawMessage[0] as string)
      : ((rawMessage as string | undefined) ?? 'An unexpected error occurred');
    throw new ApiClientError(res.status, message);
  }

  return (body as { data: T }).data;
}

// For endpoints that return { data, meta } (paginated lists).
async function requestWithMeta<T>(
  path: string,
  retried = false,
): Promise<{ data: T; meta: PageMeta }> {
  const res = await fetch(`${BASE_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });

  const body = await res.json().catch(() => ({}));

  if (res.status === 401 && !retried && path !== '/auth/refresh' && path !== '/auth/login') {
    try {
      await request('/auth/refresh', { method: 'POST' }, true);
      return requestWithMeta<T>(path, true);
    } catch {
      throw new ApiClientError(401, 'Session expired. Please log in again.');
    }
  }

  if (!res.ok) {
    const rawMessage = body?.error?.message ?? body?.message;
    const message = Array.isArray(rawMessage)
      ? (rawMessage[0] as string)
      : ((rawMessage as string | undefined) ?? 'An unexpected error occurred');
    throw new ApiClientError(res.status, message);
  }

  return body as { data: T; meta: PageMeta };
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<AuthenticatedUser>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),

    register: (input: RegisterInput) =>
      request<AuthenticatedUser>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      }),

    me: () => request<AuthenticatedUser>('/auth/me'),

    refresh: () => request<void>('/auth/refresh', { method: 'POST' }),

    logout: () => request<void>('/auth/logout', { method: 'POST' }),
  },

  lgas: {
    findAll: (zoneId?: string) =>
      request<Lga[]>(zoneId ? `/lgas?zoneId=${encodeURIComponent(zoneId)}` : '/lgas'),
  },

  schools: {
    findAll: (lgaId?: string, search?: string) => {
      const params = new URLSearchParams();
      if (lgaId) params.set('lgaId', lgaId);
      if (search) params.set('search', search);
      const qs = params.toString();
      return request<School[]>(qs ? `/schools?${qs}` : '/schools');
    },
  },

  inspections: {
    findAll: (params?: { page?: number; pageSize?: number; schoolId?: string; lgaId?: string }) => {
      const qs = new URLSearchParams();
      if (params?.page) qs.set('page', String(params.page));
      if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
      if (params?.schoolId) qs.set('schoolId', params.schoolId);
      if (params?.lgaId) qs.set('lgaId', params.lgaId);
      const q = qs.toString();
      return requestWithMeta<InspectionListItem[]>(`/inspections${q ? `?${q}` : ''}`);
    },

    create: (input: CreateInspectionInput) =>
      request<InspectionResult>('/inspections', {
        method: 'POST',
        body: JSON.stringify(input),
      }),

    uploadMedia: (inspectionId: string, file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      return request<{ id: string }>(`/inspections/${inspectionId}/media`, {
        method: 'POST',
        body: formData,
      });
    },
  },

  zones: {
    findAll: () => request<Zone[]>('/zones'),
  },

  users: {
    findAll: (params?: { role?: Role; status?: UserStatus }) => {
      const qs = new URLSearchParams();
      if (params?.role) qs.set('role', params.role);
      if (params?.status) qs.set('status', params.status);
      const q = qs.toString();
      return request<UserSummary[]>(`/users${q ? `?${q}` : ''}`);
    },
    findPending: () => request<UserSummary[]>('/users/pending'),
    approve: (id: string) =>
      request<UserSummary>(`/users/${id}/approve`, { method: 'POST' }),
    reject: (id: string) =>
      request<UserSummary>(`/users/${id}/reject`, { method: 'POST' }),
    update: (id: string, input: UpdateUserInput) =>
      request<UserSummary>(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
  },
};
