import type {
  HandoffOutcome,
  InvalidReason,
  UnsupportedReason,
} from "../domain/duitnow";

const malayGroups = new Map([
  ["All", "Semua"],
  ["One QR", "Satu QR"],
  ["Multiple QRs", "Lebih daripada satu QR"],
]);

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
    "decode_failed" | "permission",
    string
  > = {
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
      "If your bank scanner supports gallery import, choose the newest QRNow image. Check the recipient and amount.",
      "Jika pengimbas bank menyokong import galeri, pilih imej QRNow terkini. Semak penerima dan jumlah.",
    ),
    blocked: unsupportedMessage,
    missing_app: t(
      "The bank app isn’t available. No copy was created.",
      "Aplikasi bank tidak tersedia. Tiada salinan dibuat.",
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
    launch: t(
      "The bank app didn’t open. The copy was removed. Try again.",
      "Aplikasi bank tidak dibuka. Salinan telah dipadam. Cuba lagi.",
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
    isMalay,
    t,
    captureNotices,
    qrRejections,
    handoffNotices,
    cleanupNotices,
    app: {
      brand: "QRNow",
      openInQrNow: t("Open in QRNow", "Buka dalam QRNow"),
      cancel: t("Cancel", "Batal"),
      gotIt: t("Got it", "Faham"),
      working: t("Working…", "Memproses…"),
      actionFailed: t(
        "Could not complete the action. Try again.",
        "Tindakan gagal. Cuba lagi.",
      ),
      storageOpenFailed: t(
        "Could not open the library. Restart QRNow to retry.",
        "Pustaka tidak dapat dibuka. Mulakan semula QRNow.",
      ),
      directoryUnavailable: t(
        "Directory unavailable.",
        "Direktori tidak tersedia.",
      ),
    },
    tabs: {
      saved: t("Saved", "Disimpan"),
      discover: t("Charity", "Sedekah"),
    },
    library: {
      addQr: t("Add QR", "Tambah QR"),
      favorites: t("Favorites", "Kegemaran"),
      discoverHeading: t("Mosques and surau", "Masjid dan surau"),
      resultsHeading: t("Results", "Hasil carian"),
      searchSavedPlaceholder: t("Search saved QRs", "Cari kod QR tersimpan"),
      searchDiscoverPlaceholder: t(
        "Search by name or city",
        "Cari mengikut nama atau bandar",
      ),
      directoryCredit: t("Powered by", "Dikuasakan oleh"),
      directoryInfo: t("About sedekah.je searches", "Tentang carian sedekah.je"),
      discoverNotice: t(
        "When you search, QRNow sends your search terms and filters to sedekah.je to find mosques and surau.",
        "Apabila anda membuat carian, QRNow menghantar kata carian dan penapis anda ke sedekah.je untuk mencari masjid dan surau.",
      ),
      directoryPrivacy: t(
        "Near me uses your approximate location on this device to sort results by distance. Your location and saved QRs stay on your device.",
        "Berdekatan menggunakan anggaran lokasi anda pada peranti ini untuk menyusun hasil mengikut jarak. Lokasi dan kod QR tersimpan anda kekal pada peranti ini.",
      ),
      nearby: t("Near me", "Berdekatan"),
      nearest: t("Nearby", "Berdekatan"),
      locationFailed: t("Location unavailable", "Lokasi tidak tersedia"),
      locationHelp: t("Allow approximate location and turn on location services, or search by city.", "Benarkan lokasi anggaran dan hidupkan perkhidmatan lokasi, atau cari mengikut bandar."),
      browse: t("Browse all", "Lihat semua"),
      searching: t("Searching…", "Mencari…"),
      more: t("Load more", "Muat lagi"),
      connectionHint: t("Check your connection and try again.", "Semak sambungan internet dan cuba lagi."),
      browseHint: t(
        "Near me uses your approximate location only on this device.",
        "Berdekatan hanya menggunakan anggaran lokasi anda pada peranti ini.",
      ),
      filterHint: t(
        "Browse all or narrow your search by state or type.",
        "Lihat semua atau tapis carian mengikut negeri atau jenis.",
      ),
      searchButton: t("Search", "Cari"),
      sortNewest: t("Newest", "Terbaharu"),
      sortRecentlyUsed: t("Recently used", "Baru digunakan"),
      emptySavedTitle: t("No saved QRs yet", "Belum ada kod QR tersimpan"),
      emptySaved: t(
        "Scan a DuitNow QR or choose a photo to save it here.",
        "Imbas kod QR DuitNow atau pilih foto untuk menyimpannya di sini.",
      ),
      noMatches: t("No matches", "Tiada padanan"),
      tryAgain: t("Try a different search.", "Cuba carian lain."),
      tryFilters: t(
        "Change or clear your filters to see more results.",
        "Ubah atau kosongkan penapis untuk melihat lebih banyak hasil.",
      ),
      clearFilters: t("Clear filters", "Kosongkan penapis"),
      clearQuery: t("Clear search", "Kosongkan carian"),
      payeesHeading: t("Payees", "Penerima"),
      unknownProvider: t("Unknown", "Tidak diketahui"),
      unavailableQr: t("Unavailable", "Tidak tersedia"),
      qrCount: (count: number) =>
        isMalay ? `${count} kod QR` : `${count} QR${count === 1 ? "" : "s"}`,
      unhandledScans: (count: number) =>
        isMalay
          ? `${count} imbasan perlu disemak`
          : `${count} ${count === 1 ? "scan needs" : "scans need"} review`,
      savedToast: t("Saved to library", "Disimpan ke pustaka"),
      updatedToast: t("Changes saved", "Perubahan disimpan"),
      removedToast: t("Removed from library", "Dipadam daripada pustaka"),
    },
    settings: {
      language: t("Language", "Bahasa"),
      title: t("Settings", "Tetapan"),
      back: t("Back", "Kembali"),
      appearance: t("Appearance", "Penampilan"),
      themes: {
        System: t("System", "Sistem"),
        Light: t("Light", "Cerah"),
        Dark: t("Dark", "Gelap"),
      } as const,
      temporary: t("Temporary QR image", "Imej QR sementara"),
      copyHint: t(
        "Remove the gallery copy created for your bank app. Your saved QRs stay in the library.",
        "Padam salinan galeri yang dibuat untuk aplikasi bank anda. Kod QR tersimpan kekal dalam pustaka.",
      ),
      removeCopy: t("Remove temporary copy", "Padam salinan sementara"),
    },
    sheets: {
      close: t("Close sheet", "Tutup panel"),
      titles: {
        add: t("Add QR", "Tambah QR"),
        recent: t("Recent scans", "Imbasan terkini"),
        inbox: t("QR codes found", "Kod QR ditemui"),
        stashes: t("Unsaved QRs", "QR belum disimpan"),
        payee: t("Payee", "Penerima"),
        sort: t("Sort by", "Isih mengikut"),
        filters: t("Filters", "Penapis"),
        move: t("Move QR", "Pindahkan QR"),
        details: t("QR details", "Butiran QR"),
        duplicate: t("Already saved", "Sudah disimpan"),
        listing: t("Charity details", "Butiran sedekah"),
        scan: t("Recent scan", "Imbasan terkini"),
        scanned: t("QR scanned", "QR diimbas"),
        fixed: t("Amount included", "Jumlah disertakan"),
        temporary: t("Temporary QR", "QR sementara"),
        delete: t("Delete QR?", "Padam QR?"),
        edit: t("Edit QR", "Edit QR"),
        info: t("QR info", "Maklumat QR"),
        preview: t("Share QR", "Kongsi QR"),
        howItWorks: t("How to open a payment app", "Cara membuka aplikasi pembayaran"),
      },
      add: {
        scanCamera: t("Scan QR", "Imbas QR"),
        choosePhoto: t("Choose photo", "Pilih foto"),
      },
      pickers: {
        retry: t("Try again", "Cuba lagi"),
        systemPicker: t("Use system picker", "Guna pemilih sistem"),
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
        bankTitle: t("Choose bank", "Pilih bank"),
        bankSearch: t("Search banks", "Cari bank"),
        bankEmpty: t("No banks found", "Tiada bank ditemui"),
      },
      stashes: {
        done: t("All caught up", "Semua sudah disemak"),
        save: t("Save", "Simpan"),
      },
      recent: {
        all: t("All scans", "Semua imbasan"),
        actions: t("Scan actions", "Tindakan imbasan"),
        emptyTitle: t("No scans yet", "Belum ada imbasan"),
        empty: t(
          "Scanned codes and their status appear here.",
          "Kod yang diimbas dan statusnya akan dipaparkan di sini.",
        ),
        addQr: t("Add QR", "Tambah QR"),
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
        nameLabel: t("Payee name", "Nama penerima"),
        move: t("Move to another payee", "Pindahkan ke penerima lain"),
        destination: t("Move to", "Pindahkan ke"),
        create: t("New payee", "Penerima baharu"),
        taken: t("This contact is linked to another payee", "Kenalan ini dipautkan kepada penerima lain"),
        another: t("Choose another QR", "Pilih QR lain"),
        linkContact: t("Link phone contact", "Pautkan kenalan telefon"),
        unlinkContact: t("Unlink contact", "Nyahpaut kenalan"),
        linkedContact: t("Phone contact", "Kenalan telefon"),
        openedFromConnectedApp: t(
          "From Contacts",
          "Daripada Kenalan",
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
        newest: t("Newest", "Terbaharu"),
        recentlyUsed: t("Recently used", "Baru digunakan"),
      },
      filters: {
        groupLabel: (group: string) =>
          isMalay ? (malayGroups.get(group) ?? group) : group,
        typeHeading: t("Type", "Jenis"),
        qrCountHeading: t("QRs per payee", "Bilangan QR setiap penerima"),
        savedGroups: ["All", "One QR", "Multiple QRs"] as const,
        discoverGroups: ["All", "Masjid", "Surau"] as const,
        stateHeading: t("State", "Negeri"),
        allOption: t("All", "Semua"),
        apply: t("Apply filters", "Gunakan penapis"),
      },
      entry: {
        deletePrompt: (name: string) =>
          isMalay
            ? `Padam ${name} daripada pustaka? Salinan yang dikongsi akan kekal.`
            : `Remove ${name} from your library? Shared copies will remain.`,
        deleteConfirm: t("Delete from library", "Padam daripada pustaka"),
        changed: t("This listing may have changed. Check it on sedekah.je.", "Maklumat mungkin berubah. Semak di sedekah.je."),
        rateLimit: t("Too many requests. Try again later.", "Terlalu banyak permintaan. Cuba lagi nanti."),
        openWallet: (name: string) => t(`Open ${name}`, `Buka ${name}`),
        scanWallet: (name: string) => t(`Scan with ${name}`, `Imbas dengan ${name}`),
        walletCopy: t("If your wallet supports gallery import, choose the temporary QR image.", "Jika e-dompet menyokong import galeri, pilih imej QR sementara."),
        scanOnly: t("Scan with a compatible app.", "Imbas dengan aplikasi yang serasi."),
        temporaryDonation: t("This QR may expire. Check the payment details before confirming.", "QR ini mungkin tamat tempoh. Semak butiran bayaran sebelum mengesahkan."),
        fetching: t("Getting QR from sedekah.je…", "Mendapatkan QR daripada sedekah.je…"),
        sourceOnly: t("QR unavailable here. Check the listing on sedekah.je.", "QR tidak tersedia di sini. Semak di sedekah.je."),
        confirmRecipient: t("Confirm the recipient before paying.", "Semak penerima sebelum membayar."),
        fetched: t("Fetched", "Diambil"),
        shareListingFailed: t("Could not share the listing.", "Pautan tidak dapat dikongsi."),
        shareListing: t("Share listing", "Kongsi pautan"),
        openListing: t("Open on sedekah.je", "Buka di sedekah.je"),
        openListingFailed: t(
          "Unable to open listing",
          "Senarai tidak dapat dibuka",
        ),
        removeBookmark: t("Remove bookmark", "Buang penanda buku"),
        bookmarkListing: t("Bookmark", "Penanda buku"),
        qrUnavailable: t("QR unavailable", "QR tidak tersedia"),
        duplicateNote: t(
          "Exact match. Your saved details are unchanged.",
          "Padanan tepat. Butiran tersimpan tidak berubah.",
        ),
        nameInQr: t("Name in QR", "Nama dalam kod QR"),
        dialogHint: t("Opens details", "Buka butiran"),
        referenceAdvice: t(
          "This reference is saved in the QR. If you’re paying again, check with the recipient that it still applies.",
          "Rujukan ini disimpan dalam QR. Jika anda membayar lagi, semak dengan penerima sama ada rujukan ini masih sah.",
        ),
        referenceLabel: t(
          "Check this reference before reuse",
          "Semak rujukan ini sebelum digunakan semula",
        ),
        sensitiveWarning: t(
          "This QR includes private contact information.",
          "QR ini mengandungi maklumat hubungan peribadi.",
        ),
        compatibilityWarning: t(
          "Some bank apps may reject this QR",
          "Sesetengah aplikasi bank mungkin menolak QR ini",
        ),
        compatibilityHint: t(
          "Check the recipient and amount before paying. If your app rejects this QR, ask the recipient for a new one.",
          "Semak penerima dan jumlah sebelum membayar. Jika aplikasi bank menolak QR ini, minta QR baharu daripada penerima.",
        ),
        compatibilityReasons: {
          format: t(
            "This QR uses a different payment format.",
            "QR ini menggunakan format pembayaran yang berbeza.",
          ),
          zeroAmount: t(
            "The payment amount is set to RM0.00.",
            "Jumlah bayaran ditetapkan kepada RM0.00.",
          ),
          nameLength: t(
            "The recipient’s name is longer than 25 characters.",
            "Nama penerima melebihi 25 aksara.",
          ),
          postal: t(
            "The postcode in this QR isn’t in the usual five-digit format.",
            "Poskod dalam QR ini tidak mengikut format lima digit biasa.",
          ),
          billNumber: t(
            "This QR includes a bill number that some apps can’t process.",
            "QR ini mengandungi nombor bil yang mungkin tidak dapat diproses oleh sesetengah aplikasi.",
          ),
          integrityLength: t(
            "Your bank app may not support the way this QR is verified.",
            "Format pengesahan QR ini mungkin tidak disokong oleh aplikasi bank anda.",
          ),
        },
        dynamicNotice: t(
          "This QR may expire. Use the original in your bank app or ask for a fresh code.",
          "QR ini mungkin tamat tempoh. Gunakan kod asal dalam aplikasi bank atau minta kod baharu.",
        ),
        fixedNotice: t(
          "This QR includes an amount. Use the original in your bank app.",
          "QR ini mengandungi jumlah. Gunakan kod asal dalam aplikasi bank.",
        ),
        tryAnotherQr: t("Try another QR", "Cuba QR lain"),
        linkedPrefix: t("Linked to ", "Dipautkan ke "),
        bankPickerTitle: t(
          "Open in a bank app or e-wallet",
          "Buka dalam aplikasi bank atau e-dompet",
        ),
        noBankApps: t(
          "No payment app shortcuts available. Requires Android 10+ and a listed app.",
          "Tiada pintasan aplikasi pembayaran tersedia. Perlu Android 10+ dan aplikasi tersenarai.",
        ),
        temporaryCopyNote: t(
          "Temporary gallery copy",
          "Salinan galeri sementara",
        ),
        howItWorksLink: t("How it works", "Cara ia berfungsi"),
        manageHeading: t("Manage", "Urus"),
        favorite: t("Favorite", "Kegemaran"),
        handoffDisclaimer: t(
          "The copy may sync to the cloud before QRNow removes it when you return.",
          "Salinan mungkin disegerakkan ke awan sebelum QRNow memadamnya apabila anda kembali.",
        ),
        saveToLibrary: t("Save to library", "Simpan ke pustaka"),
        editDetails: t("Edit QR", "Edit QR"),
        qrInfo: t("QR info", "Maklumat QR"),
        providerLabel: t("Bank / Provider", "Bank / Penyedia"),
        acquirerIdLabel: t("Provider ID", "ID Penyedia"),
        cityLabel: t("City", "Bandar"),
        categoryLabel: t("Category", "Kategori"),
        personalCategory: t("Personal (P2P)", "Peribadi (P2P)"),
        merchantCategory: (mcc: string) =>
          t(`Merchant (${mcc})`, `Peniaga (${mcc})`),
        referenceValueLabel: t("Reference", "Rujukan"),
        managePayee: t("View payee", "Lihat penerima"),
        shareQr: t("Share QR", "Kongsi QR"),
        dismissScan: t("Dismiss scan", "Tolak imbasan"),
        addFavorite: t("Add to favorites", "Tambah ke kegemaran"),
        removeFavorite: t("Remove from favorites", "Buang daripada kegemaran"),
      },
      editor: {
        qrName: t("QR display name", "Nama paparan QR"),
        qrNameInfo: t("About QR display name", "Tentang nama paparan QR"),
        qrNameHint: t(
          "Shown on the QR image only. Leave blank to use the original name.",
          "Hanya dipaparkan pada imej QR. Kosongkan untuk menggunakan nama asal.",
        ),
        payee: t("Payee", "Penerima"),
        bank: t("Bank", "Bank"),
        detected: t("Use bank from QR", "Gunakan bank daripada QR"),
        bankHint: t(
          "Changing the bank label keeps the same payment destination.",
          "Menukar label bank tidak mengubah destinasi bayaran.",
        ),
        Personal: t("Personal", "Peribadi"),
        Business: t("Business", "Perniagaan"),
        saveChanges: t("Save changes", "Simpan perubahan"),
      },
      preview: {
        renderFailed: t(
          "Could not reproduce this QR.",
          "Kod QR ini tidak dapat dijana semula.",
        ),
        shareOpened: t("Share sheet opened", "Panel perkongsian dibuka"),
        imageSaved: t("Image saved", "Imej disimpan"),
        exportFailed: t("Could not export image", "Imej tidak dapat dieksport"),
        saveImage: t("Save image", "Simpan imej"),
        share: t("Share", "Kongsi"),
        expandQr: t("Expand QR", "Besarkan QR"),
      },
      howItWorks: {
        tapBankTitle: t("Choose a bank or e-wallet", "Pilih bank atau e-dompet"),
        tapBankBody: t(
          "We save this QR to your gallery and open the app.",
          "Kami simpan QR ini ke galeri anda dan buka aplikasinya.",
        ),
        scanGalleryTitle: t("Scan from gallery", "Imbas daripada galeri"),
        scanGalleryBody: t(
          "If the scanner supports gallery import, pick the newest QRNow image.",
          "Jika pengimbas menyokong import galeri, pilih imej QRNow terkini.",
        ),
        cleanupTitle: t("We clean up", "Kami bersihkan"),
        cleanupBody: t(
          "QRNow removes the copy when you return, switch QRs or open another bank app. If you stay away, cleanup is scheduled after 5 minutes.",
          "QRNow memadam salinan apabila anda kembali, menukar kod QR atau membuka aplikasi bank lain. Jika anda belum kembali, pemadaman dijadualkan selepas 5 minit.",
        ),
        cloudWarning: t(
          "If your gallery backs up (for example Google Photos), the copy may upload before it's deleted.",
          "Jika galeri anda membuat sandaran (contohnya Google Photos), salinan mungkin dimuat naik sebelum dipadam.",
        ),
      },
    },
    format: {
      currencyAmount: (amount: string) => `RM ${amount}`,
      amountFromSen: (sen: number) => `RM${(sen / 100).toFixed(2)}`,
      timestamp: (timestamp: number, relative = false) => {
        const date = new Date(timestamp);
        const locale = isMalay ? "ms-MY" : "en-MY";
        if (relative) {
          const today = new Date();
          const yesterday = new Date(today);
          yesterday.setDate(today.getDate() - 1);
          const day = date.toDateString();
          const prefix =
            day === today.toDateString()
              ? t("Today", "Hari ini")
              : day === yesterday.toDateString()
                ? t("Yesterday", "Semalam")
                : undefined;
          if (prefix) {
            const time = date.toLocaleTimeString(locale, {
              hour: "numeric",
              minute: "2-digit",
            });
            return prefix + ", " + time;
          }
        }
        return date.toLocaleString(locale, {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        });
      },
    },
  };
}

export type AppMessages = ReturnType<typeof createMessages>;

let cachedEn: AppMessages | undefined;
let cachedMs: AppMessages | undefined;

export const messagesByLanguage = {
  get en(): AppMessages {
    return (cachedEn ??= createMessages(false));
  },
  get ms(): AppMessages {
    return (cachedMs ??= createMessages(true));
  },
};

export type AppNotice =
  | {
      readonly kind: "capture";
      readonly reason: "decode_failed" | "permission";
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
