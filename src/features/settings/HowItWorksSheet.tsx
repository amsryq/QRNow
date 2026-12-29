import { View } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { useMessages } from "../../i18n/Localization";
import { radii, shape, spacing } from "../../ui/theme/tokens";
import { Button } from "../../ui/components/Button";
import { Glyph } from "../../ui/components/Glyph";
import { HAIRLINE } from "../../ui/theme/layout";
import { Label } from "../../ui/components/Label";
import { useColors } from "../../ui/theme/ThemeProvider";
import type { IconName } from "../../ui/components/Glyph";

export function HowItWorksSheet() {
  const messages = useMessages();
  const copy = messages.sheets.howItWorks;
  const { sheets } = useApp();
  const c = useColors();

  const steps: ReadonlyArray<{
    icon: IconName;
    title: string;
    body: string;
  }> = [
    { icon: "Smartphone", title: copy.tapBankTitle, body: copy.tapBankBody },
    { icon: "Image", title: copy.scanGalleryTitle, body: copy.scanGalleryBody },
    { icon: "Clock", title: copy.cleanupTitle, body: copy.cleanupBody },
  ];

  return (
    <>
      <View
        layout={{
          padding: spacing.lg,
          gap: spacing.lg,
          borderWidth: HAIRLINE,
        }}
        style={{
          background: c.card,
          cornerRadius: radii.tile,
          borderColor: c.outlineVariant,
        }}
      >
        {steps.map((step) => (
          <View
            key={step.title}
            layout={{
              flexDirection: "row",
              gap: spacing.md,
              alignItems: "flex-start",
            }}
          >
            <View
              layout={{
                width: 40,
                height: 40,
                alignItems: "center",
                justifyContent: "center",
              }}
              style={{
                cornerRadius: shape.medium,
                background: c.primaryContainer,
              }}
            >
              <Glyph name={step.icon} size={20} color={c.onPrimaryContainer} />
            </View>
            <View layout={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
              <Label font="titleMediumEmphasized" color={c.onSurface}>
                {step.title}
              </Label>
              <Label color={c.onSurfaceVariant} font="bodyMedium">
                {step.body}
              </Label>
            </View>
          </View>
        ))}
      </View>
      <View
        layout={{
          paddingHorizontal: spacing.md + 2,
          paddingVertical: spacing.md,
          flexDirection: "row",
          gap: spacing.sm + 2,
          alignItems: "flex-start",
          borderWidth: HAIRLINE,
        }}
        style={{
          background: c.warningContainer,
          borderColor: c.warningOutline,
          cornerRadius: shape.large,
        }}
      >
        <View layout={{ marginTop: 2 }}>
          <Glyph name="Cloud" size={18} color={c.warning} />
        </View>
        <Label font="bodySmall" color={c.onWarningContainer} grow>
          {copy.cloudWarning}
        </Label>
      </View>
      <View layout={{ marginTop: spacing.xs }}>
        <Button variant="primary" label={messages.app.gotIt} on={sheets.back} />
      </View>
    </>
  );
}
