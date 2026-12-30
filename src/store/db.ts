import Dexie, { Table } from 'dexie';
import { ExternalIconPack, GlobalDeviceModel, Project } from '../types';

class NetTopoDatabase extends Dexie {
  projects!: Table<Project, string>;
  deviceModels!: Table<GlobalDeviceModel, string>;
  customIconPacks!: Table<ExternalIconPack, string>;

  constructor() {
    super('NetTopoStudioDB');
    this.version(1).stores({
      projects: 'id, name, updatedAt',
    });
    this.version(2).stores({
      projects: 'id, name, updatedAt',
      deviceModels: 'id, model, brand, category, updatedAt',
    });
    this.version(3).stores({
      projects: 'id, name, updatedAt',
      deviceModels: 'id, model, brand, category, updatedAt',
      customIconPacks: 'id, name, createdAt',
    });
  }
}

export const db = new NetTopoDatabase();
