import { ru } from './dict/ru';

export interface PluralForms {
  one: string;
  few?: string;
  many?: string;
  other: string;
}

export type Message = string | PluralForms;

export type MessageKey = keyof typeof ru;

export type Dictionary = Record<MessageKey, Message>;

export type MessageParams = Record<string, string | number>;

export const RU: Dictionary = ru;
