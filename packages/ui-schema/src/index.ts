export const UI_SCHEMA_VERSION = 1;

export type UiNode = UiElement | UiText;

export interface UiText {
  type: '#text';
  value: string;
}

export interface UiElement {
  type: string;
  props?: Record<string, unknown>;
  children?: UiNode[];
  on?: Record<string, string>;
}

export function isUiText(node: UiNode): node is UiText {
  return node.type === '#text';
}

export interface UiIntent {
  space: string;
  id: string;
  action: string;
  values: Record<string, unknown>;
}

export interface UiComponentSpec {
  name: string;
  props: string[];
  events: string[];
  children: boolean;
}

export interface UiSpaceSpec {
  id: string;
  title: string;
  components: string[];
}

export interface UiSpaceDeclaration {
  space: string;
  id: string;
  title?: string;
  description?: string;
  nodes: UiNode[];
}

export interface ButtonProps {
  label: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
}

export * from './catalog';
