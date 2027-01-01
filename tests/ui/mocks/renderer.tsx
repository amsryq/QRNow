import {
  createElement,
  useCallback,
  useImperativeHandle,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode, Ref } from "react";

export type MockFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type MockInsets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type MockApplicationState = "active" | "inactive" | "background";

export type MockAnimator = {
  startAnimation: jest.Mock<void, [number?]>;
  pauseAnimation: jest.Mock<void, []>;
  stopAnimation: jest.Mock<void, [boolean?]>;
};

export type MockViewRef = {
  opacity: number;
  cornerRadius: number;
  getFrame: () => MockFrame;
  getFrameInWindow: () => MockFrame;
  setFrame: jest.Mock<void, [MockFrame]>;
  setTranslation: jest.Mock<void, [number, number, number]>;
  setScale: jest.Mock<void, [number, number, number]>;
  setRotation: jest.Mock<void, [number]>;
  setBackgroundColor: jest.Mock<void, [number?]>;
  animate: jest.Mock<
    MockAnimator,
    [number, AnimationCurve, () => void]
  >;
  animateSpring: jest.Mock<MockAnimator, [number, number, () => void]>;
  dispose: jest.Mock<void, []>;
};

export type MockTextInputRef = {
  isFocused: boolean;
  text: string;
  setText: jest.Mock<void, [string]>;
  focus: jest.Mock<void, []>;
  blur: jest.Mock<void, []>;
  dispose: jest.Mock<void, []>;
};

export enum GestureRecognizerState {
  Possible = 0,
  Began = 1,
  Changed = 2,
  Ended = 3,
  Cancelled = 4,
  Failed = 5,
}

export enum AnimationCurve {
  Linear = 0,
  EaseIn = 1,
  EaseOut = 2,
  EaseInOut = 3,
}

export class GestureRecognizer {
  numberOfTouches = 1;
  isEnabled = true;
  state: GestureRecognizerState = GestureRecognizerState.Possible;
  location = () => ({ x: 0, y: 0 });
  dispose = jest.fn();
}

class ScrollPan extends GestureRecognizer {
  readonly kind = "scroll";
}

export function isScrollPan(value: unknown): value is ScrollPan {
  return typeof value === "object" && value !== null && "kind" in value && value.kind === "scroll";
}

export class TapGestureRecognizer extends GestureRecognizer {
  readonly kind = "tap";
  onTap?: (recognizer: TapGestureRecognizer, view: MockViewRef) => void;
}

export function isTapGestureRecognizer(
  value: unknown,
): value is TapGestureRecognizer {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "tap"
  );
}

export function isMockTextInputRef(
  value: unknown,
): value is MockTextInputRef {
  return (
    typeof value === "object" &&
    value !== null &&
    "text" in value &&
    typeof value.text === "string" &&
    "isFocused" in value &&
    typeof value.isFocused === "boolean" &&
    "setText" in value &&
    typeof value.setText === "function" &&
    "focus" in value &&
    typeof value.focus === "function" &&
    "blur" in value &&
    typeof value.blur === "function" &&
    "dispose" in value &&
    typeof value.dispose === "function"
  );
}

export class PanGestureRecognizer extends GestureRecognizer {
  shouldRecognizeSimultaneouslyWith?: (
    recognizer: PanGestureRecognizer,
    other: GestureRecognizer,
  ) => boolean;
  gestureRecognizerShouldBegin?: (
    recognizer: PanGestureRecognizer,
    view: MockViewRef,
  ) => boolean;
  onPan?: (recognizer: PanGestureRecognizer, view: MockViewRef) => void;
  translation = (_inView: MockViewRef) => ({ x: 0, y: 0 });
  velocity = (_inView: MockViewRef) => ({ x: 0, y: 0 });
}

export class LongPressGestureRecognizer extends GestureRecognizer {
  readonly kind = "longPress";
  minimumPressDuration = 0.5;
  allowableMovement = 10;
  shouldRecognizeSimultaneouslyWith?: (
    recognizer: LongPressGestureRecognizer,
    other: GestureRecognizer,
  ) => boolean;
  onLongPress?: (
    recognizer: LongPressGestureRecognizer,
    view: MockViewRef,
  ) => void;
}

export function isLongPressGestureRecognizer(
  value: unknown,
): value is LongPressGestureRecognizer {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "longPress"
  );
}

let colorScheme: "light" | "dark" = "light";
const colorSchemeListeners = new Set<() => void>();

let keyboardInset = 0;
const keyboardListeners = new Set<() => void>();

let safeAreaInsets: MockInsets = { top: 0, right: 0, bottom: 0, left: 0 };
let windowSize = { width: 390, height: 844 };
const sizeListeners = new Set<(size: { width: number; height: number }) => void>();

let appState: MockApplicationState = "active";
const appStateListeners = new Set<(state: MockApplicationState) => void>();

let viewSizeDefault = { width: 390, height: 400 };
let autoRunAnimations = true;

export const animationSpy = jest.fn<
  void,
  [
    {
      kind: "timing" | "spring";
      duration: number;
      curveOrDamping: number;
      animator: MockAnimator;
    },
  ]
>();

export function createMockViewRef(
  getFrame: () => MockFrame = () => ({
    x: 0,
    y: 0,
    width: windowSize.width,
    height: windowSize.height,
  }),
): MockViewRef {
  const viewRef: MockViewRef = {
    opacity: 1,
    cornerRadius: 0,
    getFrame,
    getFrameInWindow: getFrame,
    setFrame: jest.fn<void, [MockFrame]>(),
    setTranslation: jest.fn<void, [number, number, number]>(),
    setScale: jest.fn<void, [number, number, number]>(),
    setRotation: jest.fn<void, [number]>(),
    setBackgroundColor: jest.fn<void, [number?]>(),
    animate: jest.fn((duration, curve, animations) => {
      const animator: MockAnimator = {
        startAnimation: jest.fn(() => {
          if (autoRunAnimations) {
            animations();
          }
        }),
        pauseAnimation: jest.fn<void, []>(),
        stopAnimation: jest.fn<void, [boolean?]>(),
      };
      animationSpy({
        kind: "timing",
        duration,
        curveOrDamping: curve,
        animator,
      });
      return animator;
    }),
    animateSpring: jest.fn((duration, damping, animations) => {
      const animator: MockAnimator = {
        startAnimation: jest.fn(() => {
          if (autoRunAnimations) {
            animations();
          }
        }),
        pauseAnimation: jest.fn<void, []>(),
        stopAnimation: jest.fn<void, [boolean?]>(),
      };
      animationSpy({
        kind: "spring",
        duration,
        curveOrDamping: damping,
        animator,
      });
      return animator;
    }),
    dispose: jest.fn<void, []>(),
  };
  return viewRef;
}

const rootContext = {
  view: {
    getFrame: (): MockFrame => ({
      x: 0,
      y: 0,
      width: windowSize.width,
      height: windowSize.height,
    }),
  },
  addOnSizeChangedListener: (
    listener: (size: { width: number; height: number }) => void,
  ) => {
    sizeListeners.add(listener);
    return {
      remove: () => {
        sizeListeners.delete(listener);
      },
    };
  },
};

export const Appearance = {
  getColorScheme: () => colorScheme,
  setColorScheme: jest.fn((next: "auto" | "light" | "dark") => {
    colorScheme = next === "dark" ? "dark" : "light";
    for (const listener of colorSchemeListeners) {
      listener();
    }
  }),
};

export const Application = {
  supportsShadows: true,
  get state(): MockApplicationState {
    return appState;
  },
  addOnStateChangedListener(
    listener: (state: MockApplicationState) => void,
  ) {
    appStateListeners.add(listener);
    return {
      remove: () => {
        appStateListeners.delete(listener);
      },
    };
  },
};

export const Keyboard = {
  dismiss: jest.fn(),
};

export function processColor(_color: string | number): number {
  return 0xff_ff_ff_ff;
}

function createMockBitmap() {
  return {
    width: 1,
    height: 1,
    dispose: jest.fn(),
  };
}

export const ImageFactory = {
  loadFromEncodedImageData: jest.fn(() => createMockBitmap()),
  loadFromEncodedImageDataAsync: jest.fn(async () => createMockBitmap()),
  loadFromFileAsync: jest.fn(async () => createMockBitmap()),
  loadFromResources: jest.fn(() => createMockBitmap()),
};

export function useColorScheme(): "light" | "dark" {
  return useSyncExternalStore(
    (notify) => {
      colorSchemeListeners.add(notify);
      return () => {
        colorSchemeListeners.delete(notify);
      };
    },
    () => colorScheme,
  );
}

export function useKeyboardInset(): number {
  return useSyncExternalStore(
    (notify) => {
      keyboardListeners.add(notify);
      return () => {
        keyboardListeners.delete(notify);
      };
    },
    () => keyboardInset,
  );
}

export function useSafeAreaInsets(): MockInsets {
  return safeAreaInsets;
}

export function useRootContext() {
  return rootContext;
}

export function useViewSize() {
  const [size] = useState(viewSizeDefault);
  const ref = useCallback((_view: MockViewRef | null) => {
    return () => {};
  }, []);
  return { ref, size };
}

export function setMockColorScheme(next: "light" | "dark") {
  colorScheme = next;
  for (const listener of colorSchemeListeners) {
    listener();
  }
}

export function setMockKeyboardInset(next: number) {
  keyboardInset = next;
  for (const listener of keyboardListeners) {
    listener();
  }
}

export function setMockSafeAreaInsets(next: MockInsets) {
  safeAreaInsets = next;
}

export function setMockWindowSize(width: number, height: number) {
  windowSize = { width, height };
  for (const listener of sizeListeners) {
    listener(windowSize);
  }
}

export function setMockApplicationState(next: MockApplicationState) {
  appState = next;
  for (const listener of appStateListeners) {
    listener(next);
  }
}

export function setMockViewSizeDefault(width: number, height: number) {
  viewSizeDefault = { width, height };
}

export function setMockAutoRunAnimations(enabled: boolean) {
  autoRunAnimations = enabled;
}

export function resetRendererMocks() {
  colorScheme = "light";
  colorSchemeListeners.clear();
  keyboardInset = 0;
  keyboardListeners.clear();
  safeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  windowSize = { width: 390, height: 844 };
  sizeListeners.clear();
  appState = "active";
  appStateListeners.clear();
  viewSizeDefault = { width: 390, height: 400 };
  autoRunAnimations = true;
  Appearance.setColorScheme.mockClear();
  Keyboard.dismiss.mockClear();
  ImageFactory.loadFromEncodedImageData.mockClear();
  ImageFactory.loadFromEncodedImageDataAsync.mockClear();
  ImageFactory.loadFromFileAsync.mockClear();
  ImageFactory.loadFromResources.mockClear();
  animationSpy.mockClear();
}

export type MockLayout = {
  alignSelf?: string;
  flex?: number;
  height?: number;
  marginHorizontal?: number;
  paddingVertical?: number;
};

export type MockStyle = {
  alignSelf?: string;
  background?: string;
  cornerRadius?: number;
};

export type MockViewProps = {
  ref?: Ref<MockViewRef>;
  layout?: MockLayout;
  style?: MockStyle;
  gestureRecognizers?: ReadonlyArray<GestureRecognizer>;
  isUserInteractionEnabled?: boolean;
  children?: ReactNode;
};

export type MockTextProps = {
  layout?: MockLayout;
  style?: MockStyle;
  children?: ReactNode;
};

export type MockImageProps = {
  layout?: MockLayout;
  style?: MockStyle;
  source?: object;
};

export type MockTextInputProps = {
  ref?: Ref<MockTextInputRef>;
  defaultValue?: string;
  placeholder?: string;
  layout?: MockLayout;
  style?: MockStyle;
  onTextChanged?: (change: { text: string }) => void;
};

export function View({ ref, children, ...props }: MockViewProps) {
  const [instance] = useState<MockViewRef>(() => createMockViewRef());
  useImperativeHandle(ref, () => instance, [instance]);
  return createElement("nitro-view", props, children);
}

export function Text({ children, ...props }: MockTextProps) {
  return createElement("nitro-text", props, children);
}

export function Image(props: MockImageProps) {
  return createElement("nitro-image", props);
}

export function ScrollView({
  ref,
  children,
  ...props
}: MockViewProps & {
  onScroll?: (event: { contentOffset: { x: number; y: number } }) => void;
}) {
  const [instance] = useState(() => ({
    ...createMockViewRef(),
    panGestureRecognizer: new ScrollPan(),
  }));
  useImperativeHandle(ref, () => instance, [instance]);
  return createElement("nitro-scroll-view", {
    ...props,
    panGestureRecognizer: instance.panGestureRecognizer,
  }, children);
}

export function ScrollViewContent({ ref, children, ...props }: MockViewProps) {
  const [instance] = useState<MockViewRef>(() => createMockViewRef());
  useImperativeHandle(ref, () => instance, [instance]);
  return createElement("nitro-scroll-view-content", props, children);
}

export function TextInput({
  ref,
  defaultValue,
  onTextChanged,
  ...props
}: MockTextInputProps) {
  const [text, setText] = useState(defaultValue ?? "");
  const [instance] = useState<MockTextInputRef>(() => {
    const input: MockTextInputRef = {
      isFocused: false,
      text: defaultValue ?? "",
      setText: jest.fn<void, [string]>((value) => {
        input.text = value;
        setText(value);
      }),
      focus: jest.fn<void, []>(() => {
        input.isFocused = true;
      }),
      blur: jest.fn<void, []>(() => {
        input.isFocused = false;
      }),
      dispose: jest.fn<void, []>(),
    };
    return input;
  });
  useImperativeHandle(ref, () => instance, [instance]);
  return createElement("nitro-text-input", {
    ...props,
    defaultValue,
    value: text,
    onTextChanged: (change: { text: string }) => {
      instance.setText(change.text);
      onTextChanged?.(change);
    },
    _ref: instance,
  });
}

export const viewPropsSetters = {};

export function registerView<V extends object, P extends object>(
  name: string,
  _factory: () => V,
  _setters: Partial<{ [K in keyof P]: (view: V, value: P[K]) => void }>,
) {
  function RegisteredView(props: P) {
    return createElement(name, props);
  }
  RegisteredView.displayName = name;
  return RegisteredView;
}
