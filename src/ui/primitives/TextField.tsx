import { useState } from "react";
import type { ReactNode } from "react";
import { TextInput, View } from "react-native";
import { radii } from "../../theme/tokens";
import { row, useColors } from "./kit";

const fieldHeight = 50;

export function TextField({
  value: controlled,
  onFocus,
  onBlur,
  accessibilityLabel,
  placeholder,
  onChangeText,
  leading,
  trailing,
  marginBottom,
  style,
}: {
  value?: string;
  onFocus?: () => void;
  onBlur?: () => void;
  accessibilityLabel?: string;
  placeholder?: string;
  onChangeText: (text: string) => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  marginBottom?: number;
  style?: object;
}) {
  const c = useColors();
  const [value, setValue] = useState("");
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
          setValue(proposed);
          onChangeText(proposed);
        }}
      />
      {trailing}
    </View>
  );
}
