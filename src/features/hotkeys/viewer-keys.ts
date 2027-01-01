export const VIEWER_CHANNEL = 'context-project';

export const VIEWER_BINDINGS_TYPE = 'hotkey-bindings';

export const VIEWER_COMMAND_TYPE = 'command';

export interface ViewerBinding {
  id: string;
  code: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

export interface ViewerBindingsMessage {
  channel: string;
  type: typeof VIEWER_BINDINGS_TYPE;
  value: ViewerBinding[];
}

export interface ViewerCommandMessage {
  channel: string;
  type: typeof VIEWER_COMMAND_TYPE;
  value: { id: string };
}

export function viewerBindingsMessage(bindings: readonly ViewerBinding[]): ViewerBindingsMessage {
  return { channel: VIEWER_CHANNEL, type: VIEWER_BINDINGS_TYPE, value: [...bindings] };
}

export function viewerCommand(id: string): ViewerCommandMessage {
  return { channel: VIEWER_CHANNEL, type: VIEWER_COMMAND_TYPE, value: { id } };
}
