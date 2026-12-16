import { useState } from "react";
import { Keyboard, ScrollView, View } from "react-native";
import { useMessages } from "../../theme/Localization";
import { details } from "../../domain/library";
import type { Entry } from "../../domain/library";
import { usePlatform } from "../../platform/qrPlatform";
import type { LibraryController } from "../../state/useLibrary";
import { Action, Glyph, Label, Tap, useColors } from "../primitives/kit";
import { TextField } from "../primitives/TextField";

export function Editor({
  item,
  library,
  tell,
}: {
  item: Entry;
  library: Pick<LibraryController, "payees" | "save" | "saved">;
  tell: (message: string) => void;
}) {
  const [name, setName] = useState(item.name);
  const [payeeId, setPayeeId] = useState(item.payeeId);
  const [lookup, setLookup] = useState<string>();
  const [show, setShow] = useState(false);
  const [qrType, setType] = useState(item.qrType ?? "Personal");
  const { sheets } = useMessages();
  const platform = usePlatform();
  const c = useColors();
  const { code, subtitle } = details(item);
  const linkedPayee = library.payees.find(
    (p) => p.id === item.payeeId && p.lookupKey,
  );
  const query = name.trim().toLowerCase();
  const matches = library.payees.filter(
    (p) =>
      p.id !== item.payeeId &&
      (p.cachedName ?? p.manualName).toLowerCase().includes(query),
  );

  async function pick() {
    Keyboard.dismiss();
    setShow(false);
    try {
      const [key, label] = await platform.pick("contact");
      if (!key || !label?.trim()) {
        return;
      }
      setName(label.trim());
      setPayeeId(undefined);
      setLookup(key);
    } catch {
      tell(sheets.payee.contactFailed);
    }
  }

  return (
    <>
      <Label muted>
        {(code?.qrName ?? item.name) +
          " · " +
          subtitle +
          " · QR #" +
          item.payload.slice(-4)}
      </Label>
      <Label font="name">{sheets.editor.name}</Label>
      <View style={{ gap: 16 }}>
        {linkedPayee ? (
          <View style={{ gap: 6 }}>
            <Label font="item">
              {linkedPayee.cachedName ?? linkedPayee.manualName}
            </Label>
            <Label muted font="meta">
              {sheets.payee.linkedHint}
            </Label>
          </View>
        ) : (
          <TextField
            value={name}
            accessibilityLabel={sheets.editor.name}
            style={{ borderWidth: 1, borderColor: show ? c.blue : c.line }}
            onFocus={() => setShow(true)}
            onBlur={() => setShow(false)}
            onChangeText={(text) => {
              setName(text);
              setPayeeId(undefined);
              setLookup(undefined);
              setShow(true);
            }}
            trailing={
              <Tap
                on={() => void pick()}
                accessibilityLabel={sheets.payee.linkContact}
                style={{ width: 52, height: 48, justifyContent: "center" }}
              >
                <View
                  style={{
                    borderLeftWidth: 1,
                    borderLeftColor: c.secondary,
                    alignItems: "center",
                  }}
                >
                  <Glyph name="Contact" color={c.blue} />
                </View>
              </Tap>
            }
          />
        )}
        <View
          style={{
            flexDirection: "row",
            backgroundColor: c.surface,
            borderRadius: 14,
            padding: 4,
          }}
        >
          {(["Personal", "Business"] as const).map((option) => (
            <Tap
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: qrType === option }}
              on={() => {
                Keyboard.dismiss();
                setShow(false);
                setType(option);
              }}
              style={{
                flex: 1,
                flexDirection: "row",
                gap: 6,
                justifyContent: "center",
                alignItems: "center",
                minHeight: 44,
                borderRadius: 10,
                backgroundColor: qrType === option ? c.selected : c.surface,
              }}
            >
              {qrType === option && (
                <Glyph name="Check" size={18} color={c.blue} />
              )}
              <Label color={qrType === option ? c.blue : c.ink}>
                {sheets.editor[option]}
              </Label>
            </Tap>
          ))}
        </View>
        <Action
          variant="primary"
          label={sheets.editor.saveChanges}
          on={() => {
            const value = name.trim() || code?.qrName || item.name;
            library.save(
              {
                ...item,
                name: value,
                qrType,
                payeeId,
                contactId: lookup,
                contact: lookup ? value : undefined,
              },
              payeeId,
            );
          }}
        />
        {!linkedPayee && show && matches.length > 0 && (
          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            style={{
              position: "absolute",
              top: 54,
              left: 0,
              right: 0,
              maxHeight: 142,
              elevation: 6,
              zIndex: 2,
              backgroundColor: c.paper,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: c.line,
            }}
          >
            {matches.map((p) => {
              const label = p.cachedName ?? p.manualName;
              const sample = library.saved.find((e) => e.payeeId === p.id);
              return (
                <Tap
                  key={p.id}
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    minHeight: 50,
                  }}
                  on={() => {
                    setName(label);
                    setPayeeId(p.id);
                    setLookup(undefined);
                    setShow(false);
                    Keyboard.dismiss();
                  }}
                >
                  <Label font="item">{label}</Label>
                  {sample && (
                    <Label font="meta" muted>
                      {details(sample).subtitle +
                        " · #" +
                        sample.payload.slice(-4)}
                    </Label>
                  )}
                </Tap>
              );
            })}
          </ScrollView>
        )}
      </View>
    </>
  );
}
