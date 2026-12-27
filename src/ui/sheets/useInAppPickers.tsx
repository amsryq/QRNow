import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AppAdapters,
  CaptureResult,
  ContactRecord,
} from "../../domain/ports";
import { ContactPickerSheet } from "./ContactPickerSheet";
import { PhotoPickerSheet } from "./PhotoPickerSheet";

export type ActivePickerRequest =
  | {
      readonly kind: "photo";
      readonly id: number;
      readonly resolve: (result: CaptureResult) => void;
    }
  | {
      readonly kind: "contact";
      readonly id: number;
      readonly resolve: (contact: ContactRecord | null) => void;
    };

export type PickerSettlement =
  | { readonly kind: "photo"; readonly result: CaptureResult }
  | { readonly kind: "contact"; readonly contact: ContactRecord | null };

export function useInAppPickers(adapters: AppAdapters) {
  const [request, setRequest] = useState<ActivePickerRequest | null>(null);
  const requestRef = useRef<ActivePickerRequest | null>(null);
  const openingRef = useRef(false);
  const nextIdRef = useRef(0);
  const cancelledAt = useRef(0);

  const settleRequest = useCallback(
    (id: number, settlement: PickerSettlement) => {
      const current = requestRef.current;
      if (!current || current.id !== id) {
        return;
      }
      requestRef.current = null;
      setRequest(null);
      if (current.kind === "photo" && settlement.kind === "photo") {
        current.resolve(settlement.result);
      } else if (current.kind === "contact" && settlement.kind === "contact") {
        current.resolve(settlement.contact);
      }
    },
    [],
  );

  const cancelPicker = useCallback(() => {
    cancelledAt.current++;
    const current = requestRef.current;
    if (current) {
      settleRequest(
        current.id,
        current.kind === "photo"
          ? { kind: "photo", result: { kind: "cancelled" } }
          : { kind: "contact", contact: null },
      );
    }
  }, [settleRequest]);

  useEffect(
    () => () => {
      const current = requestRef.current;
      if (!current) {
        return;
      }
      requestRef.current = null;
      if (current.kind === "photo") {
        current.resolve({ kind: "cancelled" });
      } else {
        current.resolve(null);
      }
    },
    [],
  );

  const openPhotoPicker = useCallback(async (): Promise<CaptureResult> => {
    if (requestRef.current || openingRef.current) {
      return { kind: "cancelled" };
    }
    const { listPhotos, decodePhoto, ensurePhotoAccess } = adapters.qrMedia;
    if (!listPhotos || !decodePhoto) {
      return adapters.qrMedia.captureQr?.() ?? { kind: "cancelled" };
    }
    openingRef.current = true;
    const generation = cancelledAt.current;
    try {
      const granted = !ensurePhotoAccess || (await ensurePhotoAccess());
      if (requestRef.current || generation !== cancelledAt.current) {
        return { kind: "cancelled" };
      }
      if (!granted) {
        return adapters.qrMedia.pickSystemPhoto
          ? await adapters.qrMedia.pickSystemPhoto()
          : { kind: "permission" };
      }
      return await new Promise<CaptureResult>((resolve) => {
        const id = ++nextIdRef.current;
        const next: ActivePickerRequest = { kind: "photo", id, resolve };
        requestRef.current = next;
        setRequest(next);
      });
    } finally {
      openingRef.current = false;
    }
  }, [adapters]);

  const openContactPicker =
    useCallback(async (): Promise<ContactRecord | null> => {
      if (requestRef.current || openingRef.current) {
        return null;
      }
      const { searchContacts, ensureReadAccess, pickContact } =
        adapters.contacts;
      if (!searchContacts) {
        return pickContact();
      }
      openingRef.current = true;
      const generation = cancelledAt.current;
      try {
        if (!(await ensureReadAccess())) {
          throw new Error("contacts_permission_denied");
        }
        if (requestRef.current || generation !== cancelledAt.current) {
          return null;
        }
        return await new Promise<ContactRecord | null>((resolve) => {
          const id = ++nextIdRef.current;
          const next: ActivePickerRequest = { kind: "contact", id, resolve };
          requestRef.current = next;
          setRequest(next);
        });
      } finally {
        openingRef.current = false;
      }
    }, [adapters]);

  return {
    request,
    cancelPicker,
    settleRequest,
    openPhotoPicker,
    openContactPicker,
  };
}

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
