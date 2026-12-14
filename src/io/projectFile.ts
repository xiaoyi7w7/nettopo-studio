import { saveAs } from 'file-saver';
import { Project } from '../types';

export function exportProjectJson(project: Project) {
  const json = JSON.stringify(project, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  saveAs(blob, `${project.name}.nettopo.json`);
}

export async function parseProjectJsonFile(file: File): Promise<Project> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Project;
  if (!parsed || !Array.isArray(parsed.devices) || !Array.isArray(parsed.edges)) {
    throw new Error('无效的 .nettopo.json 工程文件');
  }
  return parsed;
}
