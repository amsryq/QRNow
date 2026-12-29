import { useApp } from "../../app/AppProvider";
import { useMessages } from "../../i18n/Localization";
import { Label } from "../../ui/components/Label";
import { PayeeEditor } from "./PayeeEditor";

export function PayeeSheet({ payeeId }: { readonly payeeId: string }) {
  const messages = useMessages();
  const { state } = useApp();
  const payee = state.payees.find((item) => item.id === payeeId);

  if (!payee) {
    return <Label muted>{messages.sheets.payee.empty}</Label>;
  }

  return <PayeeEditor key={`${payee.id}:${payee.manualName}`} payee={payee} />;
}
