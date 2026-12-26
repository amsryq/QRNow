import {
  ScrollView,
  ScrollViewContent,
  View,
  useSafeAreaInsets,
} from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import type { ThemePreference } from "../../domain/model";
import { useLanguage, useMessages } from "../../theme/Localization";
import { Label, ListGroup, ListRow, useColors } from "../primitives/kit";
import type { IconName } from "../primitives/kit";

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  icon: IconName;
}> = [
  { value: "System", icon: "Smartphone" },
  { value: "Light", icon: "Sun" },
  { value: "Dark", icon: "Moon" },
];

export function SettingsScreen() {
  const safe = useSafeAreaInsets();
  const c = useColors();
  const messages = useMessages();
  const { isMalay, setMalay } = useLanguage();
  const { state, engine } = useApp();

  return (
    <View
      layout={{
        flex: 1,
        paddingLeft: safe.left,
        paddingRight: safe.right,
      }}
      style={{ background: c.paper }}
    >
      <ScrollView contentInsetAdjustmentBehavior="never" layout={{ flex: 1 }}>
        <ScrollViewContent
          layout={{
            paddingHorizontal: 20,
            paddingTop: 16,
            gap: 10,
            paddingBottom: 24 + safe.bottom,
          }}
        >
          <Label font="heading">{messages.settings.appearance}</Label>
          <ListGroup>
            {THEME_OPTIONS.map((option) => (
              <ListRow
                key={option.value}
                label={messages.settings.themes[option.value]}
                icon={option.icon}
                selected={state.theme === option.value}
                on={() => {
                  void engine.setTheme(option.value);
                }}
              />
            ))}
          </ListGroup>
          <Label font="heading" layout={{ marginTop: 16 }}>
            {messages.settings.language}
          </Label>
          <ListGroup>
            <ListRow
              label="English"
              selected={!isMalay}
              on={() => setMalay?.(false)}
            />
            <ListRow
              label="Bahasa Melayu"
              selected={isMalay}
              on={() => setMalay?.(true)}
            />
          </ListGroup>
          <Label font="heading" layout={{ marginTop: 16 }}>
            {messages.settings.temporary}
          </Label>
          <Label muted>{messages.settings.copyHint}</Label>
          <ListRow
            variant="destructive"
            icon="Trash2"
            label={messages.settings.removeCopy}
            on={() => {
              void engine.removeTempHandoffCopy();
            }}
          />
        </ScrollViewContent>
      </ScrollView>
    </View>
  );
}
