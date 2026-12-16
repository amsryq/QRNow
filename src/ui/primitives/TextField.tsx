import { useState } from "react";
import type { ReactNode } from "react";
import { TextInput, View } from "react-native";
import { radii } from "../../theme/tokens";
import { useColors } from "./kit";
import { row } from "./kitSupport";

const fieldHeight = 50;

export function TextField({
  defaultValue,
  value: controlled,
  onFocus,
  onBlur,
  accessibilityLabel,
  placeholder,
  onChangeText,
  sanitize,
  leading,
  trailing,
  marginBottom,
  style,
}: {
  defaultValue?: string;
  value?: string;
  onFocus?: () => void;
  onBlur?: () => void;
  accessibilityLabel?: string;
  placeholder?: string;
  onChangeText: (text: string) => void;
  sanitize?: (proposedText: string) => string;
  leading?: ReactNode;
  trailing?: ReactNode;
  marginBottom?: number;
  style?: object;
}) {
  const c = useColors();
  const [value, setValue] = useState(defaultValue ?? "");
  return (
    <View
      style={[
        {
          backgroundColor: c.mist,
          borderRadius: radii.field,
          ...row,
          height: fieldHeight,
          paddingLeft: leading ? 14 : 12,
          paddingRight: trailing ? 0 : 12,
          marginBottom,
        },
        style,
      ]}
    >
      {leading}
      <TextInput
        style={{
          flex: 1,
          height: fieldHeight,
          paddingVertical: 0,
          color: c.ink,
        }}
        value={controlled ?? value}
        onFocus={onFocus}
        onBlur={onBlur}
        accessibilityLabel={accessibilityLabel}
        placeholder={placeholder}
        placeholderTextColor={c.secondary}
        onChangeText={(proposed) => {
          const next = sanitize ? sanitize(proposed) : proposed;
          setValue(next);
          onChangeText(next);
        }}
      />
      {trailing}
    </View>
  );
}
