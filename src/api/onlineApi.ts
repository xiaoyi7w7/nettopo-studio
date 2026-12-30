import { ExternalIconPack, GlobalDeviceModel, Project } from '../types';

export interface AuthUser {
  username: string;
  role: 'admin' | 'user';
  canViewOnline: boolean;
  canEditOnline: boolean;
  createdAt: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  username: string;
  action: string;
  projectId: string;
  projectName: string;
  detail: string;
}

const TOKEN_STORAGE_KEY = 'nettopo_auth_token_v2';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra ?? {}),
  };
}

async function parseJsonOrThrow(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

export async function apiRegister(
  username: string,
  passwordHash: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, passwordHash }),
  });
  return parseJsonOrThrow(res);
}

export async function apiLogin(
  username: string,
  passwordHash: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, passwordHash }),
  });
  return parseJsonOrThrow(res);
}

export async function apiFetchMe(): Promise<AuthUser> {
  const res = await fetch('/api/auth/me', { headers: authHeaders() });
  const data = await parseJsonOrThrow(res);
  return data.user;
}

export async function apiListUsers(): Promise<AuthUser[]> {
  const res = await fetch('/api/users', { headers: authHeaders() });
  const data = await parseJsonOrThrow(res);
  return data.users ?? [];
}

export async function apiSetUserPermission(
  username: string,
  perms: { canViewOnline?: boolean; canEditOnline?: boolean }
): Promise<AuthUser> {
  const res = await fetch(`/api/users/${encodeURIComponent(username)}/permission`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(perms),
  });
  const data = await parseJsonOrThrow(res);
  return data.user;
}

export async function apiFetchAuditLogs(projectId?: string): Promise<AuditLogEntry[]> {
  const url = projectId
    ? `/api/projects/${encodeURIComponent(projectId)}/logs`
    : '/api/logs';
  const res = await fetch(url, { headers: authHeaders() });
  const data = await parseJsonOrThrow(res);
  return data.logs ?? [];
}

export async function apiFetchOnlineProjects(): Promise<Project[]> {
  const res = await fetch('/api/projects', { headers: authHeaders() });
  const data = await parseJsonOrThrow(res);
  return data.projects ?? [];
}

export async function apiFetchOnlineProject(id: string): Promise<Project> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
    headers: authHeaders(),
  });
  const data = await parseJsonOrThrow(res);
  return data.project;
}

export async function apiSaveOnlineProject(
  project: Project,
  auditDetail?: string
): Promise<Project> {
  const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      ...project,
      storage: 'online',
      ...(auditDetail ? { _auditDetail: auditDetail } : {}),
    }),
  });
  const data = await parseJsonOrThrow(res);
  return data.project;
}

export async function apiBatchUploadOnlineProjects(projects: Project[]): Promise<Project[]> {
  const res = await fetch('/api/projects/batch', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ projects }),
  });
  const data = await parseJsonOrThrow(res);
  return data.projects ?? [];
}

export async function apiDeleteOnlineProject(id: string): Promise<void> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  await parseJsonOrThrow(res);
}

// ===== 云端共享设备型号库 API =====
export async function apiFetchDeviceModels(): Promise<GlobalDeviceModel[]> {
  const res = await fetch('/api/device-models', { headers: authHeaders() });
  const data = await parseJsonOrThrow(res);
  return data.models ?? [];
}

export async function apiSaveDeviceModel(model: GlobalDeviceModel): Promise<GlobalDeviceModel> {
  const res = await fetch(`/api/device-models/${encodeURIComponent(model.id)}`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(model),
  });
  const data = await parseJsonOrThrow(res);
  return data.model;
}

export async function apiBatchSyncDeviceModels(
  models: GlobalDeviceModel[]
): Promise<GlobalDeviceModel[]> {
  const res = await fetch('/api/device-models/batch', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ models }),
  });
  const data = await parseJsonOrThrow(res);
  return data.models ?? [];
}

export async function apiDeleteDeviceModel(id: string): Promise<void> {
  const res = await fetch(`/api/device-models/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  await parseJsonOrThrow(res);
}

// ===== 云端共享外挂图标库 API =====
export async function apiFetchCustomIconPacks(): Promise<ExternalIconPack[]> {
  const res = await fetch('/api/icon-packs', { headers: authHeaders() });
  const data = await parseJsonOrThrow(res);
  return data.packs ?? [];
}

export async function apiUploadCustomIconPack(
  name: string,
  icons: Array<{ name: string; dataUrl: string }>
): Promise<ExternalIconPack> {
  const res = await fetch('/api/icon-packs', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ name, icons }),
  });
  const data = await parseJsonOrThrow(res);
  return data.pack;
}

export async function apiDeleteCustomIconPack(id: string): Promise<void> {
  const res = await fetch(`/api/icon-packs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  await parseJsonOrThrow(res);
}
