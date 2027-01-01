import { currentLocale } from './locale.svelte';
import type { Locale } from './locale';
import type { Dictionary, Message, MessageKey, MessageParams, PluralForms } from './messages';
import { en } from './dict/en';
import { RU } from './messages';

const DICTIONARIES: Record<Locale, Dictionary> = {
  ru: RU,
  en,
};

export function pluralForm(locale: Locale, count: number): keyof PluralForms {
  const value = Math.abs(count);
  const integer = Number.isInteger(value);
  if (locale === 'ru') {
    if (!integer) {
      return 'other';
    }
    const mod10 = value % 10;
    const mod100 = value % 100;
    if (mod10 === 1 && mod100 !== 11) {
      return 'one';
    }
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
      return 'few';
    }
    return 'many';
  }
  return integer && value === 1 ? 'one' : 'other';
}

function pick(message: Message, locale: Locale, count: number | undefined): string {
  if (typeof message === 'string') {
    return message;
  }
  if (count === undefined) {
    return message.other;
  }
  const form = pluralForm(locale, count);
  if (form === 'few' && message.few === undefined) {
    return message.other;
  }
  if (form === 'many' && message.many === undefined) {
    return message.other;
  }
  if (form === 'one' && message.one === undefined) {
    return message.other;
  }
  return message[form] ?? message.other;
}

export function interpolate(text: string, params: MessageParams = {}): string {
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

export function translate(
  key: MessageKey,
  params: MessageParams = {},
  locale: Locale = currentLocale(),
): string {
  const message = DICTIONARIES[locale][key] ?? RU[key] ?? key;
  const count = typeof params.count === 'number' ? params.count : undefined;
  return interpolate(pick(message, locale, count), params);
}

export const t = translate;

export function isMessageKey(value: unknown): value is MessageKey {
  return typeof value === 'string' && Object.hasOwn(RU, value);
}

export function localize(value: string, params: MessageParams = {}): string {
  return isMessageKey(value) ? translate(value, params) : value;
}
