import type { AppMessages } from "../../i18n/messages";
import type { LibraryItem, Payee } from "../../types/models";
import type { IconName } from "../../ui/iconNames";
import type { PayeeMatchCandidate } from "../payees/matching";
import { payeeDisplayName } from "../payees/model";

export type ScanMenuOption = {
  readonly key: string;
  readonly label: string;
  readonly icon?: IconName;
  readonly variant?: "row" | "destructive" | "accent";
  readonly testID?: string;
  readonly on: () => void;
};

export type ScanPrimaryAction = {
  readonly icon?: IconName;
  readonly eyebrow?: string;
  readonly label: string;
  readonly testID?: string;
  readonly on: () => void;
};

export function countActivePayees(
  payees: ReadonlyArray<Payee>,
  items: ReadonlyArray<LibraryItem>,
): number {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.kind === "qr") {
      ids.add(item.payeeId);
    }
  }
  return payees.filter((p) => ids.has(p.id)).length;
}

export function buildScanPrimaryAction({
  autoMatch,
  messages,
  onSaveNew,
  onSaveToPayee,
}: {
  readonly autoMatch: PayeeMatchCandidate | null;
  readonly messages: AppMessages;
  readonly onSaveNew: () => void;
  readonly onSaveToPayee: (payeeId: string) => void;
}): ScanPrimaryAction {
  const copy = messages.sheets.payee;
  if (!autoMatch) {
    return {
      icon: "Check",
      label: copy.save,
      testID: "save-scan-primary",
      on: onSaveNew,
    };
  }
  const name = payeeDisplayName(autoMatch.payee);
  const inlineLabel = copy.addToPayee(name);
  if (!messages.isMalay && inlineLabel.length <= 16) {
    return {
      icon: "Plus",
      label: inlineLabel,
      testID: "save-scan-primary",
      on: () => onSaveToPayee(autoMatch.payee.id),
    };
  }
  if (inlineLabel.length <= 19) {
    return {
      label: inlineLabel,
      testID: "save-scan-primary",
      on: () => onSaveToPayee(autoMatch.payee.id),
    };
  }
  return {
    eyebrow: copy.addToPrefix,
    label: name,
    testID: "save-scan-primary",
    on: () => onSaveToPayee(autoMatch.payee.id),
  };
}

export function buildScanSaveMenu({
  autoMatch,
  candidates,
  activePayeeCount,
  includeTestIDs = false,
  messages,
  onSaveNew,
  onSaveToPayee,
  onPickPayee,
  onSaveToContact,
  onEditBeforeSaving,
  onDismiss,
}: {
  readonly autoMatch: PayeeMatchCandidate | null;
  readonly candidates: ReadonlyArray<PayeeMatchCandidate>;
  readonly activePayeeCount: number;
  readonly includeTestIDs?: boolean;
  readonly messages: AppMessages;
  readonly onSaveNew: () => void;
  readonly onSaveToPayee: (payeeId: string) => void;
  readonly onPickPayee: () => void;
  readonly onSaveToContact?: () => void;
  readonly onEditBeforeSaving: () => void;
  readonly onDismiss?: () => void;
}): Array<ScanMenuOption> {
  const copy = messages.sheets.payee;
  const items: Array<ScanMenuOption> = [];
  const possibleMatches = autoMatch ? [] : candidates.slice(0, 2);

  if (autoMatch) {
    items.push({
      key: "save-new",
      label: copy.saveAsNew,
      icon: "Plus",
      testID: includeTestIDs ? "save-scan-new" : undefined,
      on: onSaveNew,
    });
    if (activePayeeCount > 1) {
      items.push({
        key: "choose-other",
        label: copy.chooseAnotherPayee,
        icon: "ArrowRightLeft",
        testID: includeTestIDs ? "save-scan-existing" : undefined,
        on: onPickPayee,
      });
    }
  } else {
    for (const candidate of possibleMatches) {
      items.push({
        key: `match:${candidate.payee.id}`,
        label: copy.addToPayee(payeeDisplayName(candidate.payee)),
        icon: "Plus",
        variant: "accent",
        on: () => onSaveToPayee(candidate.payee.id),
      });
    }
    if (activePayeeCount > possibleMatches.length) {
      items.push({
        key: "choose-existing",
        label: copy.addToExisting,
        icon: "ArrowRightLeft",
        testID: includeTestIDs ? "save-scan-existing" : undefined,
        on: onPickPayee,
      });
    }
  }

  if (onSaveToContact) {
    items.push({
      key: "save-contact",
      label: copy.saveToContact,
      icon: "Contact",
      testID: includeTestIDs ? "save-scan-contact" : undefined,
      on: onSaveToContact,
    });
  }

  items.push({
    key: "edit-first",
    label: copy.editBeforeSaving,
    icon: "Pencil",
    testID: includeTestIDs ? "save-scan-edit" : undefined,
    on: onEditBeforeSaving,
  });

  if (onDismiss) {
    items.push({
      key: "dismiss",
      label: messages.sheets.recent.dismiss,
      icon: "X",
      on: onDismiss,
    });
  }

  return items;
}
