import type { ProjectRecord } from './types.js';

export interface ProjectStore {
  list(): Promise<ProjectRecord[]>;
  get(id: string): Promise<ProjectRecord | undefined>;
  put(project: ProjectRecord): Promise<ProjectRecord>;
  remove(id: string): Promise<boolean>;
}

export class InMemoryProjectStore implements ProjectStore {
  private readonly projects = new Map<string, ProjectRecord>();

  async list(): Promise<ProjectRecord[]> {
    return [...this.projects.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<ProjectRecord | undefined> {
    return this.projects.get(id);
  }

  async put(project: ProjectRecord): Promise<ProjectRecord> {
    this.projects.set(project.id, project);
    return project;
  }

  async remove(id: string): Promise<boolean> {
    return this.projects.delete(id);
  }
}
