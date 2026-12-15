import type { AppMessages } from "../../theme/messages";
import { details } from "../../domain/library";
import type { Entry } from "../../domain/library";
import type { EntityRowData, TileItemData } from "../primitives/Collection";

export function entryInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
}

export function toEntityRow(
  entry: Entry,
  onOpen: (entry: Entry) => void,
): EntityRowData {
  return {
    key: entry.id,
    title: entry.name,
    subtitle: entry.kind && entry.city ? entry.city : undefined,
    avatarIcon: entry.kind ? "Bookmark" : undefined,
    avatarText: entry.kind ? undefined : entryInitials(entry.name),
    trailingIcon: entry.fav ? "Star" : "ChevronRight",
    trailingAccent: Boolean(entry.fav),
    onPress: () => onOpen(entry),
  };
}

export function toFavoriteTile(
  entry: Entry,
  messages: AppMessages,
  onOpen: (entry: Entry) => void,
): TileItemData {
  const amount = details(entry).code?.amountText;
  return {
    key: entry.id,
    title: entry.name,
    badge: amount ? messages.format.currencyAmount(amount) : undefined,
    avatarIcon: entry.kind ? "Bookmark" : undefined,
    avatarText: entry.kind ? undefined : entryInitials(entry.name),
    trailingIcon: amount ? undefined : "Star",
    onPress: () => onOpen(entry),
  };
}

