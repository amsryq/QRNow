import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { TextInput, View } from "nitro-ui-renderer";
import type { StyleProps, TextInputRef } from "nitro-ui-renderer";
import { libraryStore } from "../../native/store";
import { radii } from "../theme/tokens";
import { row } from "../theme/layout";
import { useColors } from "../theme/ThemeProvider";
import type { LayoutProps } from "../theme/layout";

const fieldHeight = 50;

export function TextField({
  value: controlled,
  onSubmit,
  accessibilityLabel,
  onFocus,
  onBlur,
  placeholder,
  onChangeText,
  leading,
  trailing,
  marginBottom,
  layout,
  style,
}: {
  value?: string;
  onSubmit?: () => void;
  accessibilityLabel?: string;
  onFocus?: () => void;
  onBlur?: () => void;
  placeholder?: string;
  onChangeText: (text: string) => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  marginBottom?: number;
  layout?: LayoutProps;
  style?: StyleProps;
}) {
  const c = useColors();
  const inputRef = useRef<TextInputRef>(null);
  const lastValueRef = useRef(controlled ?? "");
  const callbacksRef = useRef({ onFocus, onBlur, onSubmit });
  const search = !!onSubmit;

  useLayoutEffect(() => {
    callbacksRef.current = { onFocus, onBlur, onSubmit };
  });

  useLayoutEffect(() => {
    const editor = inputRef.current;
    if (editor) {
      libraryStore.configureInput(
        editor,
        c.onSurface,
        c.onSurfaceVariant,
        accessibilityLabel ?? "",
        search,
        () => callbacksRef.current.onSubmit?.(),
        (focused) => {
          const handlers = callbacksRef.current;
          if (focused) {
            handlers.onFocus?.();
          } else {
            handlers.onBlur?.();
          }
        },
      );
    }
  }, [c.onSurface, c.onSurfaceVariant, accessibilityLabel, search]);

  useLayoutEffect(() => {
    if (controlled !== undefined && controlled !== lastValueRef.current) {
      inputRef.current?.setText(controlled);
      lastValueRef.current = controlled;
    }
  }, [controlled]);

  return (
    <View
      layout={{
        ...row,
        height: fieldHeight,
        paddingLeft: leading ? 14 : 12,
        paddingRight: trailing ? 0 : 12,
        marginBottom,
        ...layout,
      }}
      style={{
        background: c.surfaceContainerHigh,
        cornerRadius: radii.field,
        ...style,
      }}
    >
      {leading}
      <TextInput
        ref={inputRef}
        defaultValue={controlled ?? ""}
        placeholder={placeholder}
        layout={{
          flex: 1,
          height: fieldHeight,
          marginHorizontal: 4,
          paddingVertical: 0,
        }}
        onTextChanged={(change) => {
          lastValueRef.current = change.text;
          onChangeText(change.text);
        }}
      />
      {trailing}
    </View>
  );
}
