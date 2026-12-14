/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type Category = string;

export interface CategoryDefinition {
  label: string;
  iconName?: string; // Storing icon name as string for custom ones
  color?: string;
}

export type RecurrenceType = 'none' | 'daily' | 'weekly' | 'monthly' | 'workdays' | 'mon-sat';

export interface AgendaItem {
  id: string;
  text: string;
  timestamp: number; 
  scheduledDate?: string; 
  category: Category;
  completedDates: string[]; // ISO date strings (yyyy-MM-dd)
  completedAtByDate?: Record<string, number>; // Completion timestamp by date key (yyyy-MM-dd)
  exceptionDates?: string[]; // ISO date strings to skip in recurring items
  recurrence: RecurrenceType;
  image?: string; // base64 string
  extraImages?: string[];
}

export interface UserPreferences {
  categories: string[];
}

export interface NotesData {
  content: string;
  updatedAt: number | null;
  documents?: NoteDocument[];
}

export interface NoteDocument {
  id: string;
  title: string;
  kind: 'text' | 'checklist';
  content: string;
  items: { id: string; text: string; checked: boolean }[];
  pendingItem?: string;
  conePhotoIds?: string[];
  updatedAt: number;
}
