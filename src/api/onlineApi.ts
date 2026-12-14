import { Project } from '../types';

export async function apiFetchOnlineProjects(): Promise<Project[]> {
  const res = await fetch('/api/projects');
  if (!res.ok) throw new Error(`拉取在线项目失败 (${res.status})`);
  const data = (await res.json()) as { projects: Project[] };
  return data.projects ?? [];
}

export async function apiFetchOnlineProject(id: string): Promise<Project> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`拉取在线项目详情失败 (${res.status})`);
  const data = (await res.json()) as { project: Project };
  return data.project;
}

export async function apiSaveOnlineProject(project: Project): Promise<Project> {
  const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...project, storage: 'online' }),
  });
  if (!res.ok) throw new Error(`保存在线项目失败 (${res.status})`);
  const data = (await res.json()) as { project: Project };
  return data.project;
}

export async function apiBatchUploadOnlineProjects(projects: Project[]): Promise<Project[]> {
  const res = await fetch('/api/projects/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projects }),
  });
  if (!res.ok) throw new Error(`批量同步在线项目失败 (${res.status})`);
  const data = (await res.json()) as { projects: Project[] };
  return data.projects ?? [];
}

export async function apiDeleteOnlineProject(id: string): Promise<void> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(`删除在线项目失败 (${res.status})`);
}
