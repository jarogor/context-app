import type { UiElement, UiNode } from '@context/ui-schema';
import { isUiText } from '@context/ui-schema';

function controlName(node: UiElement): string | null {
  const name = node.props?.name;
  return typeof name === 'string' && name.length > 0 ? name : null;
}

function initialValue(node: UiElement): unknown {
  if (node.type === 'Checkbox') {
    return node.props?.checked === true;
  }
  const value = node.props?.value;
  return value === undefined || value === null ? '' : value;
}

export function collectValues(
  nodes: UiNode[],
  into: Record<string, unknown> = {},
): Record<string, unknown> {
  for (const node of nodes) {
    if (isUiText(node)) {
      continue;
    }
    const name = controlName(node);
    if (name && !(name in into)) {
      into[name] = initialValue(node);
    }
    if (node.children && node.children.length > 0) {
      collectValues(node.children, into);
    }
  }
  return into;
}

export function snapshot(values: Record<string, unknown>): Record<string, unknown> {
  return { ...values };
}
