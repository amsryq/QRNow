import type { ReactElement } from "react";
import { act, create } from "react-test-renderer";
import type { ReactTestInstance, ReactTestRenderer } from "react-test-renderer";
import type { LibraryItem, Payee, ScanEvent } from "../../src/domain/model";
import type { AppAdapters, LibraryRepository } from "../../src/domain/ports";
import { Label, ListRow, Button, IconButton, Tap } from "../../src/ui/primitives/kit";
import {
  MaterialControl,
} from "../../src/ui/primitives/MaterialControl";
import type { MaterialControlModel } from "../../src/ui/primitives/MaterialControl";
import { makePayee } from "../factories";
import cases from "../fixtures/qr-cases.json";
import {
  GestureRecognizerState,
  TextInput,
  createMockViewRef,
  isLongPressGestureRecognizer,
  isMockTextInputRef,
  isTapGestureRecognizer,
} from "./renderer";
import type {
  LongPressGestureRecognizer,
  MockTextInputRef,
  TapGestureRecognizer,
} from "./renderer";

export function createFakeAdapters(options?: {
  items?: Array<LibraryItem>;
  payees?: Array<Payee>;
  getPendingCount?: () => number;
  launchPayeeId?: string | null;
}) {
  const items = options?.items ?? [];
  const payees = options?.payees ?? [];
  const getPendingCount = options?.getPendingCount ?? (() => 0);
  const launchPayeeId = options?.launchPayeeId ?? null;

  const buildScans = (): Array<ScanEvent> => {
    const pending = getPendingCount();
    if (!pending) {
      return [];
    }
    return [
      ...Array.from({ length: pending }, (_, id) => ({
        id,
        payload: cases[id % cases.length].raw,
        timestamp: 1000,
        payeeId: null,
        status: "UNHANDLED" as const,
      })),
      ...(["SAVED", "DISMISSED"] as const).map((status, i) => ({
        id: i + 10,
        payload: cases[0].raw,
        timestamp: 500,
        payeeId: null,
        status,
      })),
    ];
  };

  const removeItem = jest.fn(async (_id: string) => true);
  const openRepository = jest.fn(async (): Promise<LibraryRepository> => ({
    loadSnapshot: async () => ({
      theme: "System",
      payees,
      items,
      unhandledScanCount: getPendingCount(),
      history: buildScans(),
    }),
    saveQr: async () => {
      throw new Error("not_used");
    },
    saveBookmark: async () => {
      throw new Error("not_used");
    },
    setFavorite: async () => true,
    markQrUsed: async () => true,
    removeItem,
    recordScan: async () => {
      throw new Error("not_used");
    },
    dismissScan: async () => 0,
    resolveSavedScans: async () => undefined,
    listScans: async () => buildScans(),
    renamePayee: async (payeeId, manualName) => makePayee(payeeId, manualName),
    linkPayeeContact: async () => null,
    unlinkPayeeContact: async () => true,
    setTheme: async () => undefined,
  }));

  const captureQr = jest.fn(async () => ({ kind: "cancelled" as const }));
  const foregroundListeners = new Set<() => void>();

  const adapters: AppAdapters = {
    openRepository,
    qrMedia: {
      captureQr,
      renderQr: jest.fn(async () => ({
        uri: "file:///preview.png",
        exportImage: jest.fn(async () => true),
        release: jest.fn(),
      })),
      availableBanks: async () => ["cimb"],
      openBankApp: jest.fn(async () => "missing_app" as const),
      removeTempHandoffCopy: jest.fn(async () => true),
    },
    contacts: {
      hasReadAccess: jest.fn(async () => false),
      ensureReadAccess: jest.fn(async () => false),
      pickContact: jest.fn(async () => null),
      resolveContact: jest.fn(async () => null),
      syncConnectedApps: jest.fn(async () => true),
      consumeLaunchPayeeId: jest.fn(async () => launchPayeeId),
    },
    directory: {
      resolve: async () => null,
      search: async () => ({ items: [], hasMore: false }),
    },
    system: {
      isMalay: () => false,
      setMalay: () => {},
      shareListing: jest.fn(async () => undefined),
      openListingUrl: jest.fn(async () => undefined),
      setColorScheme: jest.fn(),
      onForeground: (listener) => {
        foregroundListeners.add(listener);
        return () => {
          foregroundListeners.delete(listener);
        };
      },
    },
  };

  return {
    adapters,
    openRepository,
    removeItem,
    captureQr,
    triggerForeground: () => {
      for (const listener of foregroundListeners) {
        listener();
      }
    },
  };
}

export function propsOf<P extends object>(
  node: ReactTestInstance,
  component: React.ComponentType<P>,
) {
  function matchesComponent(
    value: ReactTestInstance,
  ): value is ReactTestInstance & { props: P } {
    return value.type === component;
  }
  if (!matchesComponent(node)) {
    throw new Error("Unexpected component");
  }
  return node.props;
}

export type RenderedScreen = {
  readonly renderer: ReactTestRenderer;
  readonly root: ReactTestInstance;
  readonly rerender: (element: ReactElement) => Promise<void>;
  readonly unmount: () => Promise<void>;
};

export async function renderScreen(
  element: ReactElement,
): Promise<RenderedScreen> {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(element);
  });
  return {
    renderer,
    get root() {
      return renderer.root;
    },
    async rerender(next: ReactElement) {
      await act(async () => {
        renderer.update(next);
      });
    },
    async unmount() {
      await act(async () => {
        renderer.unmount();
      });
    },
  };
}

function isHostType(value: unknown, expected: string): boolean {
  return value === expected;
}

export function findTapRecognizer(
  node: ReactTestInstance,
): TapGestureRecognizer | undefined {
  const candidates = node.findAll(
    (item) =>
      isHostType(item.type, "nitro-view") &&
      Array.isArray(item.props.gestureRecognizers) &&
      item.props.gestureRecognizers.some(isTapGestureRecognizer),
  );
  const target = candidates[0];
  if (!target) {
    return undefined;
  }
  const recognizers: unknown = target.props.gestureRecognizers;
  if (!Array.isArray(recognizers)) {
    return undefined;
  }
  return recognizers.find(isTapGestureRecognizer);
}

export function pressNode(node: ReactTestInstance) {
  const tap = findTapRecognizer(node);
  if (!tap?.onTap) {
    throw new Error("Expected a pressable NitroUI node with TapGestureRecognizer");
  }
  tap.onTap(tap, createMockViewRef());
}

export async function press(node: ReactTestInstance) {
  await act(async () => {
    pressNode(node);
  });
}

export function findLongPressRecognizer(
  node: ReactTestInstance,
): LongPressGestureRecognizer | undefined {
  const candidates = node.findAll(
    (item) =>
      isHostType(item.type, "nitro-view") &&
      Array.isArray(item.props.gestureRecognizers) &&
      item.props.gestureRecognizers.some(isLongPressGestureRecognizer),
  );
  const target = candidates[0];
  if (!target) {
    return undefined;
  }
  const recognizers: unknown = target.props.gestureRecognizers;
  if (!Array.isArray(recognizers)) {
    return undefined;
  }
  return recognizers.find(isLongPressGestureRecognizer);
}

export async function longPress(node: ReactTestInstance) {
  const gesture = findLongPressRecognizer(node);
  if (!gesture?.onLongPress) {
    throw new Error("Expected a NitroUI node with LongPressGestureRecognizer");
  }
  await act(async () => {
    gesture.state = GestureRecognizerState.Began;
    gesture.onLongPress?.(gesture, createMockViewRef());
  });
}

export function findTapByTestId(
  root: ReactTestInstance,
  testID: string,
): ReactTestInstance {
  const match = root
    .findAllByType(Tap)
    .find((node) => propsOf(node, Tap).testID === testID);
  if (!match) {
    throw new Error(`Missing Tap with testID "${testID}"`);
  }
  return match;
}

export function findTapByText(
  root: ReactTestInstance,
  text: string,
): ReactTestInstance {
  const match = root
    .findAllByType(Tap)
    .find((node) => allLabels(node).includes(text));
  if (!match) {
    throw new Error(`Missing Tap containing text "${text}"`);
  }
  return match;
}

function isTextChangedHandler(
  value: unknown,
): value is (change: { text: string }) => void {
  return typeof value === "function";
}

function isScrollHandler(
  value: unknown,
): value is (event: { contentOffset: { x: number; y: number } }) => void {
  return typeof value === "function";
}

function getInputInstance(node: ReactTestInstance): {
  node: ReactTestInstance;
  ref: MockTextInputRef;
} {
  const input = isHostType(node.type, "nitro-text-input")
    ? node
    : node.find((item) => isHostType(item.type, "nitro-text-input"));
  const ref: unknown = input.props._ref;
  if (!isMockTextInputRef(ref)) {
    throw new Error("Expected mocked TextInput ref");
  }
  return { node: input, ref };
}

export function getInputValue(node: ReactTestInstance): string {
  return getInputInstance(node).ref.text;
}

export function typeTextSync(node: ReactTestInstance, text: string) {
  const { node: input } = getInputInstance(node);
  const handler: unknown = input.props.onTextChanged;
  if (!isTextChangedHandler(handler)) {
    throw new Error("Expected TextInput onTextChanged handler");
  }
  handler({ text });
}

export async function typeText(node: ReactTestInstance, text: string) {
  await act(async () => {
    typeTextSync(node, text);
  });
}

export function focusInput(node: ReactTestInstance) {
  const { ref } = getInputInstance(node);
  ref.focus();
}

export function blurInput(node: ReactTestInstance) {
  const { ref } = getInputInstance(node);
  ref.blur();
}

export function findTextInputByPlaceholder(
  root: ReactTestInstance,
  placeholder: string,
): ReactTestInstance {
  return root.find(
    (node) =>
      node.type === TextInput && node.props.placeholder === placeholder,
  );
}

export function allLabels(root: ReactTestInstance): Array<string> {
  return root
    .findAllByType(Label)
    .map((node) => String(propsOf(node, Label).children));
}

export function findLabel(
  root: ReactTestInstance,
  text: string,
): ReactTestInstance | undefined {
  return root.findAllByType(Label).find(
    (node) => propsOf(node, Label).children === text,
  );
}

export function findButton(
  root: ReactTestInstance,
  label: string,
): ReactTestInstance {
  const match = root
    .findAllByType(Button)
    .find((node) => propsOf(node, Button).label === label);
  if (!match) {
    throw new Error(`Missing Button with label "${label}"`);
  }
  return match;
}

export function findIconButton(
  root: ReactTestInstance,
  label: string,
): ReactTestInstance {
  const match = root
    .findAllByType(IconButton)
    .find((node) => propsOf(node, IconButton).label === label);
  if (!match) {
    throw new Error(`Missing IconButton with label "${label}"`);
  }
  return match;
}

export function findListRow(
  root: ReactTestInstance,
  label: string,
): ReactTestInstance {
  const match = root
    .findAllByType(ListRow)
    .find((node) => propsOf(node, ListRow).label === label);
  if (!match) {
    throw new Error(`Missing ListRow with label "${label}"`);
  }
  return match;
}

export function findControls(
  root: ReactTestInstance,
  kind: MaterialControlModel["kind"],
): Array<ReactTestInstance> {
  return root
    .findAllByType(MaterialControl)
    .filter((node) => propsOf(node, MaterialControl).model.kind === kind);
}

export function findControl(
  root: ReactTestInstance,
  kind: MaterialControlModel["kind"],
): ReactTestInstance {
  const match = findControls(root, kind)[0];
  if (!match) {
    throw new Error(`Missing MaterialControl with kind "${kind}"`);
  }
  return match;
}

export async function scrollTo(node: ReactTestInstance, y: number) {
  const scroller = isHostType(node.type, "nitro-scroll-view")
    ? node
    : node.find((item) => isHostType(item.type, "nitro-scroll-view"));
  const onScroll: unknown = scroller.props.onScroll;
  if (!isScrollHandler(onScroll)) {
    throw new Error("Expected ScrollView onScroll handler");
  }
  await act(async () => {
    onScroll({ contentOffset: { x: 0, y } });
  });
}

export function findSheetCloseButton(sheet: ReactTestInstance) {
  const match = sheet
    .findAllByType(IconButton)
    .find((node) => propsOf(node, IconButton).icon === "X");
  if (!match) {
    throw new Error("Missing sheet close IconButton");
  }
  return match;
}
