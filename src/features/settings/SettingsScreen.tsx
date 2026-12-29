import {
  ScrollView,
  ScrollViewContent,
  View,
  useSafeAreaInsets,
} from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import type { ThemePreference } from "../../types/models";
import { useLanguage, useMessages } from "../../i18n/Localization";
import { shape, spacing } from "../../ui/theme/tokens";
import { Glyph } from "../../ui/components/Glyph";
import { Label } from "../../ui/components/Label";
import { ListGroup } from "../../ui/components/ListGroup";
import { ListRow } from "../../ui/components/ListRow";
import { useColors } from "../../ui/theme/ThemeProvider";
import type { IconName } from "../../ui/components/Glyph";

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
      style={{ background: c.surface }}
    >
      <ScrollView contentInsetAdjustmentBehavior="never" layout={{ flex: 1 }}>
        <ScrollViewContent
          layout={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.lg,
            gap: spacing.xl,
            paddingBottom: spacing.xxl + safe.bottom,
          }}
        >
          <View layout={{ gap: spacing.sm }}>
            <Label
              font="titleSmall"
              color={c.primary}
              layout={{ paddingHorizontal: spacing.xs }}
            >
              {messages.settings.appearance}
            </Label>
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
          </View>
          <View layout={{ gap: spacing.sm }}>
            <Label
              font="titleSmall"
              color={c.primary}
              layout={{ paddingHorizontal: spacing.xs }}
            >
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
          </View>
          <View layout={{ gap: spacing.sm }}>
            <Label
              font="titleSmall"
              color={c.primary}
              layout={{ paddingHorizontal: spacing.xs }}
            >
              {messages.settings.temporary}
            </Label>
            <View
              layout={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: spacing.sm + 2,
                paddingHorizontal: spacing.md + 2,
                paddingVertical: spacing.md,
              }}
              style={{
                background: c.surfaceContainerLow,
                cornerRadius: shape.large,
              }}
            >
              <View layout={{ marginTop: 2 }}>
                <Glyph name="Info" size={16} color={c.onSurfaceVariant} />
              </View>
              <Label font="bodyMedium" color={c.onSurfaceVariant} grow>
                {messages.settings.copyHint}
              </Label>
            </View>
            <ListGroup>
              <ListRow
                variant="destructive"
                icon="Trash2"
                label={messages.settings.removeCopy}
                on={() => {
                  void engine.removeTempHandoffCopy();
                }}
              />
            </ListGroup>
          </View>
        </ScrollViewContent>
      </ScrollView>
    </View>
  );
}
