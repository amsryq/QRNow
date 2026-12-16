import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LibraryController } from "../../state/useLibrary";
import type { ThemePreference } from "../../domain/library";
import { useMessages } from "../../theme/Localization";
import { Action, Label, ListGroup, useColors } from "../primitives/kit";
import type { IconName } from "../primitives/kit";

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  icon: IconName;
}> = [
  { value: "System", icon: "Smartphone" },
  { value: "Light", icon: "Sun" },
  { value: "Dark", icon: "Moon" },
];

export function SettingsScreen({ library }: { library: LibraryController }) {
  const safe = useSafeAreaInsets();
  const c = useColors();
  const messages = useMessages();
  const { theme, setTheme, removeCopy } = library;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.paper,
        paddingLeft: safe.left,
        paddingRight: safe.right,
      }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          gap: 10,
          paddingBottom: 24 + safe.bottom,
        }}
      >
        <Label font="heading">{messages.settings.appearance}</Label>
        <ListGroup>
          {THEME_OPTIONS.map((option) => (
            <Action
              key={option.value}
              label={messages.settings.themes[option.value]}
              icon={option.icon}
              selected={theme === option.value}
              on={() => setTheme(option.value)}
            />
          ))}
        </ListGroup>
        <Label font="heading" style={{ marginTop: 16 }}>
          {messages.settings.temporary}
        </Label>
        <Label muted>{messages.settings.copyHint}</Label>
        <Action
          variant="destructive"
          icon="Trash2"
          label={messages.settings.removeCopy}
          on={removeCopy}
        />
      </ScrollView>
    </View>
  );
}
