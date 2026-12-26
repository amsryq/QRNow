import { View } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { useMessages } from "../../theme/Localization";
import { Button, Glyph, Label, useTheme } from "../primitives/kit";
import type { IconName } from "../primitives/kit";

export function HowItWorksSheet() {
  const messages = useMessages();
  const copy = messages.sheets.howItWorks;
  const { sheets } = useApp();
  const { dark, colors: c } = useTheme();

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
      <View layout={{ gap: 14, paddingVertical: 4 }}>
        {steps.map((step) => (
          <View
            key={step.title}
            layout={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}
          >
            <View
              layout={{
                width: 36,
                height: 36,
                alignItems: "center",
                justifyContent: "center",
              }}
              style={{
                cornerRadius: 12,
                background: c.surface,
              }}
            >
              <Glyph name={step.icon} size={18} color={c.blue} />
            </View>
            <View layout={{ flex: 1, gap: 2 }}>
              <Label font="copy" weight="bold">
                {step.title}
              </Label>
              <Label muted font="meta">
                {step.body}
              </Label>
            </View>
          </View>
        ))}
      </View>
      <View
        layout={{
          paddingHorizontal: 12,
          paddingVertical: 10,
          flexDirection: "row",
          gap: 8,
          alignItems: "flex-start",
        }}
        style={{
          background: dark ? "#2C2312" : "#FFF6E5",
          cornerRadius: 12,
        }}
      >
        <View layout={{ marginTop: 2 }}>
          <Glyph name="Cloud" size={16} color={dark ? "#F2C265" : "#B07800"} />
        </View>
        <Label font="meta" color={dark ? "#F7DFAD" : "#6B4A00"} grow>
          {copy.cloudWarning}
        </Label>
      </View>
      <Button variant="primary" label={messages.app.gotIt} on={sheets.back} />
    </>
  );
}
