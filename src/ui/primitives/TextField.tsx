import type { ReactNode } from "react";
import { TextInput, View } from "nitro-ui-renderer";
import { radii } from "../../theme/tokens";
import { row, useColors } from "./kit";

const fieldHeight = 50;

// Android's editTextStyle supplies ink and secondary for the native editor.
// Keep the editor mounted so theme changes preserve selection and composition.
export function TextField({
  defaultValue,
  placeholder,
  onChangeText,
  sanitize,
  leading,
  trailing,
  marginBottom,
}: {
  defaultValue?: string;
  placeholder?: string;
  onChangeText: (text: string) => void;
  sanitize?: (proposedText: string) => string;
  leading?: ReactNode;
  trailing?: ReactNode;
  marginBottom?: number;
}) {
  const c = useColors();
  return (
    <View
      style={{ background: c.mist, cornerRadius: radii.field }}
      layout={{
        ...row,
        height: fieldHeight,
        paddingLeft: leading ? 14 : 12,
        paddingRight: trailing ? 0 : 12,
        marginBottom,
      }}
    >
      {leading}
      <TextInput
        layout={{ flex: 1, height: fieldHeight }}
        defaultValue={defaultValue}
        placeholder={placeholder}
        onBeforeTextChange={
          sanitize ? (e) => sanitize(e.proposedText) : undefined
        }
        onTextChanged={(e) => onChangeText(e.text)}
      />
      {trailing}
    </View>
  );
}
