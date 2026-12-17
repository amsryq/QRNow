import type {
  HandoffOutcome,
  InvalidReason,
  UnsupportedReason,
} from "../domain/duitnow";

export function createMessages(isMalay: boolean) {
  const t = (en: string, bm: string) => (isMalay ? bm : en);

  const decodeMessage = t(
    "Couldn’t read a complete QR. Try a clearer photo.",
    "Kod QR tidak dapat dibaca. Cuba foto yang lebih jelas.",
  );
  const checksumMessage = t(
    "The checksum failed. Ask for the original QR.",
    "Semakan kod gagal. Minta kod QR asal.",
  );
  const unsupportedMessage = t(
    "This QR isn’t supported. Choose a domestic DuitNow QR.",
    "Kod ini tidak disokong. Pilih kod QR DuitNow tempatan.",
  );
  const billMessage = t(
    "Bill payments aren’t supported. Use the original in your bank app.",
    "Bayaran bil tidak disokong. Gunakan kod asal dalam aplikasi bank.",
  );
  const cleanupFailureMessage = t(
    "Removal couldn’t be confirmed. Check Pictures/QRNow and remove only the temporary copy.",
    "Pemadaman tidak dapat disahkan. Semak Pictures/QRNow dan padam salinan sementara sahaja.",
  );

  const captureNotices: Record<
    "multiple" | "decode_failed" | "permission",
    string
  > = {
    multiple: t(
      "Several codes found. Crop the photo to one QR and try again.",
      "Beberapa kod ditemui. Pangkas foto kepada satu kod QR dan cuba lagi.",
    ),
    permission: t(
      "Allow photo access to choose a QR image.",
      "Benarkan akses foto untuk memilih imej QR.",
    ),
    decode_failed: decodeMessage,
  };

  const qrRejections: Record<InvalidReason | UnsupportedReason, string> = {
    input: decodeMessage,
    structure: decodeMessage,
    checksum: checksumMessage,
    missing: decodeMessage,
    amount: decodeMessage,
    field: decodeMessage,
    unrelated: unsupportedMessage,
    format: unsupportedMessage,
    network: unsupportedMessage,
    method: unsupportedMessage,
    nameLength: unsupportedMessage,
    bill: billMessage,
    cashOut: unsupportedMessage,
    feature: unsupportedMessage,
    integrity: unsupportedMessage,
  };

  const handoffNotices: Record<HandoffOutcome, string> = {
    opened: t(
      "In MAE, choose the newest QRNow image in the scanner. Check the recipient and amount.",
      "Dalam pengimbas MAE, pilih imej QRNow terkini. Semak penerima dan jumlah.",
    ),
    blocked: unsupportedMessage,
    missing_app: t(
      "MAE isn’t available. No copy was created.",
      "MAE tidak tersedia. Tiada salinan dibuat.",
    ),
    unavailable: t(
      "Gallery handoff needs Android 10 or later. Use the original.",
      "Fungsi ini memerlukan Android 10 atau lebih baharu. Gunakan kod asal.",
    ),
    mismatch: t(
      "Couldn’t reproduce the QR exactly. Use the original.",
      "Kod QR tidak dapat disalin dengan tepat. Gunakan kod asal.",
    ),
    storage: t(
      "Couldn’t save a temporary copy. Check storage and try again.",
      "Salinan sementara tidak dapat disimpan. Semak storan dan cuba lagi.",
    ),
    pending: t(
      "A previous copy is still in the gallery. Finish using it before removing it.",
      "Salinan sebelumnya masih dalam galeri. Selesai menggunakannya sebelum memadamnya.",
    ),
    launch: t(
      "MAE didn’t open. The copy was removed. Try again.",
      "MAE tidak dibuka. Salinan telah dipadam. Cuba lagi.",
    ),
    cleanup: cleanupFailureMessage,
  };

  const cleanupNotices: Record<"removed" | "cleanup", string> = {
    removed: t(
      "No temporary copy remains tracked.",
      "Tiada lagi salinan sementara dalam rekod.",
    ),
    cleanup: cleanupFailureMessage,
  };

  return {
    t,
    captureNotices,
    qrRejections,
    handoffNotices,
    cleanupNotices,
    app: {
      brand: "QRNow",
      working: t("Working…", "Memproses…"),
      actionFailed: "Could not complete the action. Try again.",
      storageOpenFailed: "Could not open the library. Restart QRNow to retry.",
      directoryUnavailable: "Directory unavailable. Try again.",
    },
    tabs: {
      saved: "Saved",
      discover: "Discover",
    },
    library: {
      addQr: "Add QR",
      favorites: "Favorites",
      discoverHeading: "Donation listings",
      resultsHeading: "Results",
      searchSavedPlaceholder: "Search saved QRs",
      searchDiscoverPlaceholder: "Search donation listings",
      discoverTitle: "Discover",
      discoverNotice: "Search terms go to sedekah.je",
      searchButton: "Search",
      sortNewest: "Newest",
      sortRecentlyUsed: "Recently used",
      emptySaved: "Add your first QR to find it here.",
      noMatches: "No matches",
      clearSearch: "Clear search and filters",
      payeesHeading: t("Payees", "Penerima"),
      unknownProvider: t("Unknown", "Tidak diketahui"),
      unavailableQr: t("Unavailable", "Tidak tersedia"),
      qrCount: (count: number) =>
        isMalay ? `${count} kod QR` : `${count} QR${count === 1 ? "" : "s"}`,
      unhandledScans: (count: number) =>
        isMalay
          ? `${count} imbasan perlu disemak`
          : `${count} ${count === 1 ? "scan needs" : "scans need"} review`,
      savedToast: "Saved to library",
      updatedToast: "Changes saved",
      removedToast: "Removed from library",
    },
    settings: {
      title: "Settings",
      back: t("Back", "Kembali"),
      appearance: "Appearance",
      themes: {
        System: "System",
        Light: "Light",
        Dark: "Dark",
      } as const,
      temporary: t("Temporary QR image", "Imej QR sementara"),
      copyHint: t(
        "Remove the gallery copy created for MAE. Your saved QRs stay in the library.",
        "Padam salinan galeri yang dibuat untuk MAE. Kod QR tersimpan kekal dalam pustaka.",
      ),
      removeCopy: "Remove temporary copy",
    },
    sheets: {
      close: t("Close sheet", "Tutup panel"),
      titles: {
        add: "Add QR",
        recent: "Recent scans",
        stashes: t("Stashes", "Simpanan sementara"),
        payee: t("Payee", "Penerima"),
        sort: "Sort by",
        filters: "Filters",
        details: "QR details",
        duplicate: "Already saved",
        listing: "Donation listing",
        scan: "Recent scan",
        scanned: "QR scanned",
        fixed: "Amount included",
        temporary: "Temporary QR",
        delete: "Delete QR?",
        edit: "Edit details",
        preview: "Share QR",
      },
      add: {
        scanCamera: t("Scan QR", "Imbas QR"),
        choosePhoto: t("Choose photo", "Pilih foto"),
      },
      pickers: {
        retry: t("Try again", "Cuba lagi"),
        photoEmpty: t("No photos available", "Tiada foto tersedia"),
        photoPartial: t(
          "Showing selected photos",
          "Memaparkan foto yang dipilih",
        ),
        photoDecoding: t("Reading QR…", "Membaca kod QR…"),
        photoFailed: t("Could not load photos", "Foto tidak dapat dimuatkan"),
        photoItem: (index: number) =>
          isMalay ? `Foto ${index + 1}` : `Photo ${index + 1}`,
        contactTitle: t("Choose contact", "Pilih kenalan"),
        contactSearch: t("Search contacts", "Cari kenalan"),
        contactClearSearch: t("Clear search", "Kosongkan carian"),
        contactEmpty: t("No contacts found", "Tiada kenalan ditemui"),
      },
      stashes: {
        subtitle: t(
          "Continue where you left off",
          "Sambung dari tempat terakhir",
        ),
        later: t("Maybe later", "Nanti dulu"),
        done: t("All caught up", "Semua sudah disemak"),
        close: t("Done", "Selesai"),
      },
      recent: {
        empty: t(
          "No scans yet. Scanned codes and their status appear here.",
          "Belum ada imbasan. Kod yang diimbas dan statusnya akan dipaparkan di sini.",
        ),
        addQr: "Add QR",
        loadMore: t("Load older scans", "Muatkan imbasan lama"),
        save: t("Save to library", "Simpan ke pustaka"),
        dismiss: t("Dismiss", "Tolak"),
        status: {
          UNHANDLED: t("Needs review", "Perlu disemak"),
          SAVED: t("Saved", "Disimpan"),
          DISMISSED: t("Dismissed", "Ditolak"),
        } as const,
        unknown: t("QR code", "Kod QR"),
      },
      payee: {
        empty: t(
          "This payee has no saved QR codes yet.",
          "Penerima ini belum mempunyai kod QR tersimpan.",
        ),
        edit: t("Edit payee", "Edit penerima"),
        linkedHint: t(
          "Unlink this contact to change the name.",
          "Nyahpaut kenalan ini untuk menukar nama.",
        ),
        nameLabel: t("Rename payee", "Namakan semula penerima"),
        saveName: t("Save name", "Simpan nama"),
        linkContact: t("Link phone contact", "Pautkan kenalan telefon"),
        unlinkContact: t("Unlink contact", "Nyahpaut kenalan"),
        linkedContact: t("Phone contact", "Kenalan telefon"),
        openedFromConnectedApp: t(
          "Opened from Connected Apps",
          "Dibuka daripada Aplikasi Bersambung",
        ),
        qrCodes: t("QR codes", "Kod QR"),
        chooseQr: t("Choose a QR code", "Pilih kod QR"),
        blankName: t("Enter a payee name", "Masukkan nama penerima"),
        contactFailed: t(
          "Could not open contacts",
          "Kenalan tidak dapat dibuka",
        ),
      },
      sort: {
        newest: "Newest",
        recentlyUsed: "Recently used",
      },
      filters: {
        typeHeading: "Type",
        savedGroups: [
          "All",
          "Personal",
          "Business",
          "Bookmarks",
          "Favorites",
        ] as const,
        discoverGroups: ["All", "Masjid", "Surau"] as const,
        stateHeading: "State",
        allOption: "All",
        apply: "Apply filters",
      },
      entry: {
        deletePrompt: (name: string) =>
          `Remove ${name} from your library? Shared copies will remain.`,
        deleteConfirm: "Delete from library",
        openListing: "Open on sedekah.je",
        openListingFailed: "Unable to open listing",
        removeBookmark: "Remove bookmark",
        bookmarkListing: "Bookmark listing",
        qrUnavailable: "QR unavailable",
        duplicateNote: "Exact match. Your saved details are unchanged.",
        nameInQr: t("Name in QR", "Nama dalam kod QR"),
        referencePrefix: "Check this reference before reuse · ",
        sensitiveWarning: "This QR includes private contact information.",
        dynamicNotice:
          "This QR may expire. Use the original in your bank app or ask for a fresh code.",
        fixedNotice:
          "This QR includes an amount. Use the original in your bank app.",
        tryAnotherQr: "Try another QR",
        linkedPrefix: "Linked to ",
        bankPickerTitle: t("Choose bank app", "Pilih aplikasi bank"),
        handoffSteps: t(
          "In MAE, choose the newest QRNow image and verify the recipient and amount.",
          "Dalam MAE, pilih imej QRNow terkini dan semak penerima serta jumlah.",
        ),
        handoffDisclaimer:
          "The gallery copy may sync to the cloud. Deletion is scheduled after 5 minutes and may be delayed.",
        saveToLibrary: "Save to library",
        editDetails: "Edit details",
        managePayee: t("View payee", "Lihat penerima"),
        shareQr: "Share QR",
        dismissScan: t("Dismiss scan", "Tolak imbasan"),
        addFavorite: "Add to favorites",
        removeFavorite: "Remove from favorites",
      },
      editor: {
        name: t("Name", "Nama"),
        Personal: t("Personal", "Peribadi"),
        Business: t("Business", "Perniagaan"),
        saveChanges: "Save changes",
      },
      preview: {
        renderFailed: "Could not reproduce this QR.",
        shareOpened: "Share sheet opened",
        imageSaved: "Image saved",
        exportFailed: "Could not export image",
        saveImage: "Save image",
        share: "Share",
      },
    },
    format: {
      currencyAmount: (amount: string) => `RM ${amount}`,
      amountFromSen: (sen: number) => `RM${(sen / 100).toFixed(2)}`,
      timestamp: (timestamp: number) =>
        new Date(timestamp).toLocaleString(isMalay ? "ms-MY" : "en-MY", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }),
    },
  };
}

export type AppMessages = ReturnType<typeof createMessages>;

export const messagesByLanguage = {
  en: createMessages(false),
  ms: createMessages(true),
};

export type AppNotice =
  | {
      readonly kind: "capture";
      readonly reason: "multiple" | "decode_failed" | "permission";
    }
  | {
      readonly kind: "qr_rejected";
      readonly reason: InvalidReason | UnsupportedReason;
    }
  | { readonly kind: "handoff"; readonly outcome: HandoffOutcome }
  | { readonly kind: "cleanup"; readonly outcome: "removed" | "cleanup" }
  | { readonly kind: "action_failed" }
  | { readonly kind: "storage_open_failed" }
  | { readonly kind: "saved" }
  | { readonly kind: "updated" }
  | { readonly kind: "removed" }
  | { readonly kind: "listing_open_failed" };

export function resolveNoticeMessage(
  notice: AppNotice,
  messages: AppMessages,
): string {
  switch (notice.kind) {
    case "capture":
      return messages.captureNotices[notice.reason];
    case "qr_rejected":
      return messages.qrRejections[notice.reason];
    case "handoff":
      return messages.handoffNotices[notice.outcome];
    case "cleanup":
      return messages.cleanupNotices[notice.outcome];
    case "action_failed":
      return messages.app.actionFailed;
    case "storage_open_failed":
      return messages.app.storageOpenFailed;
    case "saved":
      return messages.library.savedToast;
    case "updated":
      return messages.library.updatedToast;
    case "removed":
      return messages.library.removedToast;
    case "listing_open_failed":
      return messages.sheets.entry.openListingFailed;
  }
}
