import { create } from "zustand";
import { persist } from "zustand/middleware";

export type TodoStatus = "idea" | "building";

export interface TodoItem {
  id: string;
  text: string;
  status: TodoStatus;
  at: number;
}

interface TodoState {
  /** Per project key (the sidebar group's key). Finished items are removed, not kept. */
  byProject: Record<string, TodoItem[]>;
  add: (project: string, text: string) => string | null;
  edit: (project: string, id: string, text: string) => void;
  setStatus: (project: string, id: string, status: TodoStatus) => void;
  remove: (project: string, id: string) => void;
}

const NONE: ReadonlyArray<TodoItem> = [];

export const useTodos = create<TodoState>()(
  persist(
    (set) => ({
      byProject: {},
      add: (project, text) => {
        const clean = text.trim();
        if (!clean) return null;
        const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
        set((state) => ({
          byProject: {
            ...state.byProject,
            [project]: [
              { id, text: clean, status: "idea", at: Date.now() },
              ...(state.byProject[project] ?? []),
            ],
          },
        }));
        return id;
      },
      edit: (project, id, text) =>
        set((state) => ({
          byProject: {
            ...state.byProject,
            [project]: (state.byProject[project] ?? []).map((item) =>
              item.id === id ? { ...item, text } : item,
            ),
          },
        })),
      setStatus: (project, id, status) =>
        set((state) => ({
          byProject: {
            ...state.byProject,
            [project]: (state.byProject[project] ?? []).map((item) =>
              item.id === id ? { ...item, status } : item,
            ),
          },
        })),
      remove: (project, id) =>
        set((state) => ({
          byProject: {
            ...state.byProject,
            [project]: (state.byProject[project] ?? []).filter((item) => item.id !== id),
          },
        })),
    }),
    { name: "t3-workshop:todos:v1", version: 1 },
  ),
);

export function useProjectTodos(project: string): ReadonlyArray<TodoItem> {
  return useTodos((state) => state.byProject[project] ?? NONE);
}

export function useTodoCount(project: string): number {
  return useTodos((state) => state.byProject[project]?.length ?? 0);
}

/** The store's actions, for handlers that run outside render. */
export const todoActions = () => useTodos.getState();
