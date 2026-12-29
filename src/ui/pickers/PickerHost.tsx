import type { AppAdapters } from "../../app/adapters";
import { ContactPickerSheet } from "./ContactPickerSheet";
import { PhotoPickerSheet } from "./PhotoPickerSheet";
import type { ActivePickerRequest, PickerSettlement } from "./useInAppPickers";

export function PickerHost({
  request,
  adapters,
  onSettle,
}: {
  readonly request: ActivePickerRequest | null;
  readonly adapters: AppAdapters;
  readonly onSettle: (id: number, settlement: PickerSettlement) => void;
}) {
  if (!request) {
    return null;
  }
  if (request.kind === "photo") {
    const { listPhotos, decodePhoto, isPartialPhotoAccess } = adapters.qrMedia;
    if (!listPhotos || !decodePhoto) {
      return null;
    }
    return (
      <PhotoPickerSheet
        key={request.id}
        listPhotos={listPhotos}
        pickSystemPhoto={adapters.qrMedia.pickSystemPhoto}
        onForeground={adapters.system.onForeground}
        decodePhoto={decodePhoto}
        isPartialPhotoAccess={isPartialPhotoAccess}
        onSettle={(result) =>
          onSettle(request.id, { kind: "photo", result })
        }
      />
    );
  }
  const { searchContacts } = adapters.contacts;
  if (!searchContacts) {
    return null;
  }
  return (
    <ContactPickerSheet
      key={request.id}
      searchContacts={searchContacts}
      onSettle={(contact) =>
        onSettle(request.id, { kind: "contact", contact })
      }
    />
  );
}
