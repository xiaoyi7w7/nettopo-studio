import Dexie, { Table } from 'dexie';
import { GlobalDeviceModel, Project } from '../types';

class NetTopoDatabase extends Dexie {
  projects!: Table<Project, string>;
  deviceModels!: Table<GlobalDeviceModel, string>;

  constructor() {
    super('NetTopoStudioDB');
    this.version(1).stores({
      projects: 'id, name, updatedAt',
    });
    this.version(2).stores({
      projects: 'id, name, updatedAt',
      deviceModels: 'id, model, brand, category, updatedAt',
    });
  }
}

export const db = new NetTopoDatabase();
