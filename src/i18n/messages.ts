import type {
  HandoffOutcome,
  InvalidReason,
  UnsupportedReason,
} from "../lib/duitnow";

const malayGroups = new Map([
  ["All", "Semua"],
  ["One QR", "Satu QR"],
  ["Multiple QRs", "Lebih daripada satu QR"],
]);

export function createMessages(isMalay: boolean) {
  const t = (en: string, bm: string) => (isMalay ? bm : en);

  const decodeMessage = t(
    "Couldn’t read the whole QR. Try a clearer photo.",
    "Kod QR tidak dapat dibaca sepenuhnya. Cuba foto yang lebih jelas.",
  );
  const checksumMessage = t(
    "Couldn’t verify this QR. Ask for the original QR.",
    "Kod QR ini tidak dapat disahkan. Minta kod QR asal.",
  );
  const unsupportedMessage = t(
    "This QR isn’t supported. Choose a Malaysian DuitNow QR.",
    "Kod QR ini tidak disokong. Pilih kod QR DuitNow Malaysia.",
  );
  const billMessage = t(
    "Bill payments aren’t supported. Use the original QR in your payment app.",
    "Bayaran bil tidak disokong. Gunakan kod QR asal dalam aplikasi pembayaran anda.",
  );
  const cleanupFailureMessage = t(
    "Couldn’t confirm deletion. Check Pictures/QRNow and delete only the temporary copy.",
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
      "If your scanner supports gallery photos, choose the newest QRNow image. Check the recipient and amount.",
      "Jika pengimbas menyokong foto galeri, pilih imej QRNow terkini. Semak penerima dan jumlah.",
    ),
    blocked: unsupportedMessage,
    missing_app: t(
      "That payment app isn’t available. No copy was created.",
      "Aplikasi pembayaran itu tidak tersedia. Tiada salinan dibuat.",
    ),
    unavailable: t(
      "Opening payment apps from QRNow requires Android 10 or later. Use the original QR.",
      "Fungsi ini memerlukan Android 10 atau lebih baharu. Gunakan kod QR asal.",
    ),
    mismatch: t(
      "Couldn’t reproduce this QR exactly. Use the original QR.",
      "Kod QR ini tidak dapat dijana semula dengan tepat. Gunakan kod QR asal.",
    ),
    storage: t(
      "Couldn’t save a temporary copy. Check your storage and try again.",
      "Salinan sementara tidak dapat disimpan. Semak storan anda dan cuba lagi.",
    ),
    launch: t(
      "The payment app didn’t open, so the copy was deleted. Try again.",
      "Aplikasi pembayaran gagal dibuka, jadi salinan telah dipadam. Cuba lagi.",
    ),
    cleanup: cleanupFailureMessage,
  };

  const cleanupNotices: Record<"removed" | "cleanup", string> = {
    removed: t(
      "No temporary copy left to delete.",
      "Tiada salinan sementara untuk dipadam.",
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
      closeMenu: t("Close menu", "Tutup menu"),
      gotIt: t("Got it", "Faham"),
      working: t("Working…", "Memproses…"),
      actionFailed: t(
        "Couldn’t complete that. Try again.",
        "Tindakan tidak dapat diselesaikan. Cuba lagi.",
      ),
      storageOpenFailed: t(
        "Couldn’t open your saved QRs. Restart QRNow to try again.",
        "Kod QR tersimpan tidak dapat dibuka. Mulakan semula QRNow untuk mencuba lagi.",
      ),
      directoryUnavailable: t(
        "Couldn’t load sedekah.je",
        "sedekah.je tidak dapat dimuatkan",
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
      directoryInfo: t(
        "About sedekah.je searches",
        "Tentang carian sedekah.je",
      ),
      discoverNotice: t(
        "Opening Charity loads mosques and surau from sedekah.je. QRNow sends your selected filters and search terms to find them.",
        "Apabila anda membuka tab Sedekah, QRNow memuatkan senarai masjid dan surau daripada sedekah.je. Penapis yang dipilih dan kata carian anda akan dihantar untuk mencarinya.",
      ),
      directoryPrivacy: t(
        "Near me uses your approximate location on this device to sort results by distance. Your location and saved QRs stay on your device.",
        "Berdekatan menggunakan lokasi anggaran anda pada peranti ini untuk menyusun hasil mengikut jarak. Lokasi dan kod QR tersimpan anda kekal pada peranti ini.",
      ),
      nearby: t("Near me", "Berdekatan"),
      nearest: t("Nearby", "Berdekatan"),
      locationFailed: t("Location unavailable", "Lokasi tidak tersedia"),
      locationHelp: t(
        "Allow approximate location and turn on location services, or search by city.",
        "Benarkan lokasi anggaran dan hidupkan perkhidmatan lokasi, atau cari mengikut bandar.",
      ),
      selectedFilter: (label: string) =>
        isMalay ? label + ", dipilih" : label + ", selected",
      searching: t("Searching…", "Mencari…"),
      more: t("Load more", "Muat lagi"),
      connectionHint: t(
        "Check your connection and try again.",
        "Semak sambungan internet dan cuba lagi.",
      ),
      filterHint: t(
        "Search to see results.",
        "Buat carian untuk melihat hasil.",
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
      savedToast: t("QR saved", "Kod QR disimpan"),
      updatedToast: t("Changes saved", "Perubahan disimpan"),
      removedToast: t("QR deleted", "Kod QR dipadam"),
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
      temporary: t("Temporary gallery copy", "Salinan galeri sementara"),
      copyHint: t(
        "Delete the gallery copy created for your payment app. Your saved QRs won’t be deleted.",
        "Padam salinan galeri yang dibuat untuk aplikasi pembayaran anda. Kod QR tersimpan anda tidak akan dipadam.",
      ),
      removeCopy: t("Delete temporary copy", "Padam salinan sementara"),
    },
    sheets: {
      close: t("Close", "Tutup"),
      titles: {
        add: t("Add QR", "Tambah QR"),
        recent: t("Recent scans", "Imbasan terkini"),
        inbox: t("QR codes found", "Kod QR ditemui"),
        stashes: t("Unsaved QRs", "QR belum disimpan"),
        payee: t("Payee", "Penerima"),
        sort: t("Sort by", "Isih mengikut"),
        move: t("Move QR", "Pindahkan QR"),
        details: t("QR details", "Butiran QR"),
        duplicate: t("Already saved", "Sudah disimpan"),
        listing: t("Charity details", "Butiran sedekah"),
        scan: t("Recent scan", "Imbasan terkini"),
        scanned: t("QR scanned", "QR diimbas"),
        fixed: t("Amount included", "Jumlah disertakan"),
        temporary: t("May expire", "Mungkin tamat tempoh"),
        delete: t("Delete QR?", "Padam QR?"),
        edit: t("Edit QR", "Edit QR"),
        info: t("QR info", "Maklumat QR"),
        preview: t("Share QR", "Kongsi QR"),
        howItWorks: t(
          "How to open a payment app",
          "Cara membuka aplikasi pembayaran",
        ),
      },
      add: {
        scanCamera: t("Scan QR", "Imbas QR"),
        choosePhoto: t("Choose photo", "Pilih foto"),
      },
      scanner: {
        unavailableRetry: t(
          "Camera unavailable. Try again",
          "Kamera tidak tersedia. Cuba lagi",
        ),
        allowInSettings: t(
          "Allow camera access in Settings",
          "Benarkan akses kamera dalam Tetapan",
        ),
        allowToScan: t(
          "Allow camera access to scan",
          "Benarkan akses kamera untuk mengimbas",
        ),
        pointAtQr: t(
          "Point the camera at a DuitNow QR",
          "Halakan kamera ke kod QR DuitNow",
        ),
      },
      inbox: {
        empty: t(
          "No supported DuitNow QRs found.",
          "Tiada kod QR DuitNow yang disokong ditemui.",
        ),
      },
      shared: {
        scanningFiles: t("Scanning photos", "Mengimbas foto"),
      },
      pickers: {
        retry: t("Try again", "Cuba lagi"),
        systemPicker: t("Browse all photos", "Lihat semua foto"),
        photoEmpty: t("No photos available", "Tiada foto tersedia"),
        photoPartial: t(
          "Only selected photos are visible",
          "Hanya foto yang dibenarkan dipaparkan",
        ),
        photoDecoding: t("Reading QR…", "Membaca kod QR…"),
        photoFailed: t("Couldn’t load photos", "Foto tidak dapat dimuatkan"),
        photoItem: (index: number) =>
          isMalay ? `Foto ${index + 1}` : `Photo ${index + 1}`,
        contactTitle: t("Choose contact", "Pilih kenalan"),
        contactSearch: t("Search contacts", "Cari kenalan"),
        contactClearSearch: t("Clear search", "Kosongkan carian"),
        contactEmpty: t("No contacts found", "Tiada kenalan ditemui"),
        bankTitle: t("Choose bank", "Pilih bank"),
        bankSearch: t("Search banks", "Cari bank"),
        bankEmpty: t("No banks found", "Tiada bank ditemui"),
        payeeTitle: t("Add to payee", "Tambah kepada penerima"),
        payeeSearch: t("Search payees", "Cari penerima"),
        payeeEmpty: t("No payees found", "Tiada penerima ditemui"),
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
          "Scanned QRs and their status appear here.",
          "Kod QR yang diimbas dan statusnya akan dipaparkan di sini.",
        ),
        addQr: t("Add QR", "Tambah QR"),
        loadMore: t("Load older scans", "Muat imbasan terdahulu"),
        save: t("Save QR", "Simpan QR"),
        dismiss: t("Dismiss", "Abaikan"),
        status: {
          UNHANDLED: t("Needs review", "Perlu disemak"),
          SAVED: t("Saved", "Disimpan"),
          DISMISSED: t("Dismissed", "Diabaikan"),
        } as const,
        unknown: t("QR code", "Kod QR"),
      },
      payee: {
        empty: t(
          "This payee has no saved QRs yet.",
          "Penerima ini belum mempunyai kod QR tersimpan.",
        ),
        edit: t("Edit payee", "Edit penerima"),
        save: t("Save payee", "Simpan penerima"),
        addToPrefix: t("Add to", "Tambah kepada"),
        addToPayee: (name: string) =>
          isMalay ? `Tambah kepada ${name}` : `Add to ${name}`,
        saveOptions: t("More save options", "Pilihan simpan lain"),
        saveAsNew: t("Save as new payee", "Simpan sebagai penerima baharu"),
        addToExisting: t(
          "Add to existing payee",
          "Tambah kepada penerima sedia ada",
        ),
        chooseAnotherPayee: t("Choose another payee", "Pilih penerima lain"),
        saveToContact: t(
          "Save to phone contact",
          "Simpan ke kenalan telefon",
        ),
        editBeforeSaving: t("Edit details first", "Edit butiran dahulu"),
        matchedQr: (qrName: string) =>
          isMalay ? `Padan dengan QR: ${qrName}` : `Matches QR: ${qrName}`,
        matchedPayeeShort: (name: string) =>
          isMalay ? `Padan: ${name}` : `Matches ${name}`,
        category: t("Category", "Kategori"),
        nameLabel: t("Payee name", "Nama penerima"),
        move: t("Move to another payee", "Pindahkan kepada penerima lain"),
        destination: t("Move to", "Pindahkan kepada"),
        create: t("New payee", "Penerima baharu"),
        taken: t(
          "This contact is linked to another payee",
          "Kenalan ini dipautkan kepada penerima lain",
        ),
        editShort: t("Edit", "Edit"),
        options: t("More options", "Pilihan lain"),
        contact: t("Contact", "Kenalan"),
        addAnother: t("Add another QR", "Tambah kod QR lain"),
        remove: t("Delete payee", "Padam penerima"),
        confirmRemove: (name: string, count: number) =>
          isMalay
            ? `Padam ${name} dan semua kod QR (${count})?`
            : `Delete ${name} and all ${count} QR${count === 1 ? "" : "s"}?`,
        payWith: t("Pay with", "Bayar dengan"),
        note: t(
          "Uses a temporary gallery copy",
          "Menggunakan salinan galeri sementara",
        ),
        dismiss: t("Dismiss", "Abaikan"),
        scanned: t("Scanned QR", "QR diimbas"),
        unsaved: t("Not saved", "Belum disimpan"),
        fromRecent: t(
          "Not saved · from Recent scans",
          "Belum disimpan · daripada imbasan terkini",
        ),
        editDetails: t("Edit details", "Edit butiran"),
        moveQr: t("Move QR", "Pindah QR"),
        qrTitle: (name: string) => (isMalay ? `QR ${name}` : `${name} QR`),
        favorited: (name: string) =>
          isMalay
            ? `QR ${name} ditambah ke kegemaran`
            : `${name} QR added to favorites`,
        unfavorited: t("Removed from favorites", "Dibuang daripada kegemaran"),
        justSaved: t("Saved just now", "Baru disimpan"),
        savedName: (name: string) =>
          isMalay ? `${name} disimpan` : `Saved ${name}`,
        never: t("Not used yet", "Belum digunakan"),
        used: (time: string) =>
          isMalay ? `Digunakan ${time}` : `Used ${time}`,
        another: t("Choose another QR", "Pilih kod QR lain"),
        linkContact: t("Link phone contact", "Pautkan kenalan telefon"),
        unlinkContact: t("Unlink contact", "Nyahpaut kenalan"),
        linkedContact: t("Phone contact", "Kenalan telefon"),
        openedFromConnectedApp: t("From Contacts", "Daripada Kenalan"),
        qrCodes: t("QR codes", "Kod QR"),
        chooseQr: t("Choose a QR", "Pilih kod QR"),
        blankName: t("Enter a payee name", "Masukkan nama penerima"),
        contactFailed: t(
          "Couldn’t open contacts",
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
        discoverGroups: ["All", "Masjid", "Surau"] as const,
        stateHeading: t("State", "Negeri"),
        allOption: t("All", "Semua"),
      },
      entry: {
        deletePrompt: (name: string) =>
          isMalay
            ? `Padam ${name}? Salinan yang dikongsi akan kekal.`
            : `Delete ${name}? Shared copies will remain.`,
        deleteConfirm: t("Delete QR", "Padam QR"),
        changed: t(
          "Details may have changed. Check sedekah.je.",
          "Maklumat mungkin telah berubah. Semak di sedekah.je.",
        ),
        rateLimit: t(
          "Too many requests. Try again later.",
          "Terlalu banyak permintaan. Cuba lagi nanti.",
        ),
        openWallet: (name: string) => t(`Open ${name}`, `Buka ${name}`),
        scanWallet: (name: string) =>
          t(`Scan with ${name}`, `Imbas dengan ${name}`),
        walletCopy: t(
          "If your e-wallet supports gallery photos, choose the newest QRNow image.",
          "Jika e-dompet menyokong foto galeri, pilih imej QRNow terkini.",
        ),
        scanOnly: t(
          "Scan with a supported payment app.",
          "Imbas dengan aplikasi pembayaran yang disokong.",
        ),
        temporaryDonation: t(
          "This QR may expire. Check the payment details before confirming.",
          "Kod QR ini mungkin tamat tempoh. Semak butiran bayaran sebelum mengesahkannya.",
        ),
        fetching: t(
          "Getting QR from sedekah.je…",
          "Mendapatkan kod QR daripada sedekah.je…",
        ),
        sourceOnly: t(
          "QR unavailable here. Check sedekah.je.",
          "Kod QR tidak tersedia di sini. Semak di sedekah.je.",
        ),
        confirmRecipient: t(
          "Confirm the recipient before paying.",
          "Sahkan penerima sebelum membayar.",
        ),
        fetched: t("Fetched", "Diperoleh"),
        shareListingFailed: t(
          "Couldn’t share link",
          "Pautan tidak dapat dikongsi",
        ),
        shareListing: t("Share link", "Kongsi pautan"),
        openListing: t("Open on sedekah.je", "Buka di sedekah.je"),
        openListingFailed: t("Couldn’t open link", "Pautan tidak dapat dibuka"),
        removeBookmark: t("Remove bookmark", "Buang tanda buku"),
        bookmarkListing: t("Bookmark", "Tanda buku"),
        qrUnavailable: t("QR unavailable", "Kod QR tidak tersedia"),
        duplicateNote: t(
          "Already saved. Your details are unchanged.",
          "Sudah disimpan. Butiran anda tidak berubah.",
        ),
        nameInQr: t("Name in QR", "Nama dalam kod QR"),
        dialogHint: t("Opens details", "Buka butiran"),
        referenceAdvice: t(
          "This reference is saved in the QR. If you’re paying again, check with the recipient that it still applies.",
          "Rujukan ini disimpan dalam kod QR. Jika anda membayar semula, semak dengan penerima sama ada rujukan ini masih sah.",
        ),
        referenceLabel: t(
          "Check before paying again",
          "Semak sebelum membayar semula",
        ),
        sensitiveWarning: t(
          "This QR includes private contact information.",
          "Kod QR ini mengandungi maklumat hubungan peribadi.",
        ),
        compatibilityWarning: t(
          "Some payment apps may reject this QR",
          "Sesetengah aplikasi pembayaran mungkin menolak kod QR ini",
        ),
        compatibilityHint: t(
          "Check the recipient and amount before paying. If your payment app rejects this QR, ask the recipient for a new QR.",
          "Semak penerima dan jumlah sebelum membayar. Jika aplikasi pembayaran anda menolak kod QR ini, minta kod QR baharu daripada penerima.",
        ),
        compatibilityReasons: {
          format: t(
            "This QR uses a different payment format.",
            "Kod QR ini menggunakan format pembayaran yang berbeza.",
          ),
          zeroAmount: t(
            "The payment amount is set to RM 0.00.",
            "Jumlah bayaran ditetapkan kepada RM 0.00.",
          ),
          nameLength: t(
            "The recipient’s name is longer than 25 characters.",
            "Nama penerima melebihi 25 aksara.",
          ),
          postal: t(
            "The postcode in this QR isn’t in the usual five-digit format.",
            "Poskod dalam kod QR ini tidak mengikut format lima digit biasa.",
          ),
          billNumber: t(
            "This QR includes a bill number that some payment apps can’t process.",
            "Kod QR ini mengandungi nombor bil yang mungkin tidak dapat diproses oleh sesetengah aplikasi pembayaran.",
          ),
          integrityLength: t(
            "Your payment app may not support the way this QR is verified.",
            "Format pengesahan kod QR ini mungkin tidak disokong oleh aplikasi pembayaran anda.",
          ),
        },
        dynamicNotice: t(
          "This QR may expire. Use the original QR in your payment app or ask for a new QR.",
          "Kod QR ini mungkin tamat tempoh. Gunakan kod QR asal dalam aplikasi pembayaran atau minta kod QR baharu.",
        ),
        fixedNotice: t(
          "This QR includes an amount. Use the original QR in your payment app.",
          "Kod QR ini mengandungi jumlah. Gunakan kod QR asal dalam aplikasi pembayaran.",
        ),
        tryAnotherQr: t("Try another QR", "Cuba kod QR lain"),
        linkedPrefix: t("Linked to ", "Dipautkan kepada "),
        bankPickerTitle: t(
          "Open in a bank app or e-wallet",
          "Buka dalam aplikasi bank atau e-dompet",
        ),
        noBankApps: t(
          "No supported payment apps found. Requires Android 10 or later.",
          "Tiada aplikasi pembayaran yang disokong ditemui. Memerlukan Android 10 atau lebih baharu.",
        ),
        temporaryCopyNote: t(
          "Temporary gallery copy",
          "Salinan galeri sementara",
        ),
        howItWorksLink: t("How it works", "Cara berfungsi"),
        manageHeading: t("Manage", "Urus"),
        favorite: t("Favorite", "Kegemaran"),
        handoffDisclaimer: t(
          "The copy may back up to the cloud before QRNow deletes it when you return.",
          "Salinan mungkin disandarkan ke awan sebelum QRNow memadamnya apabila anda kembali.",
        ),
        saveToLibrary: t("Save QR", "Simpan QR"),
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
        dismissScan: t("Dismiss scan", "Abaikan imbasan"),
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
        detected: t("Use bank from QR", "Gunakan bank daripada kod QR"),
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
          "Couldn’t reproduce this QR",
          "Kod QR ini tidak dapat dijana semula",
        ),
        shareOpened: t("Share menu opened", "Menu kongsi dibuka"),
        imageSaved: t("Image saved", "Imej disimpan"),
        exportFailed: t("Couldn’t create image", "Imej tidak dapat disediakan"),
        saveImage: t("Save image", "Simpan imej"),
        share: t("Share", "Kongsi"),
        expandQr: t("Expand QR", "Besarkan QR"),
      },
      howItWorks: {
        tapBankTitle: t(
          "Choose a bank or e-wallet",
          "Pilih bank atau e-dompet",
        ),
        tapBankBody: t(
          "QRNow saves a temporary copy to your gallery and opens the app.",
          "QRNow menyimpan salinan sementara ke galeri anda dan membuka aplikasi yang dipilih.",
        ),
        scanGalleryTitle: t("Scan from gallery", "Imbas dari galeri"),
        scanGalleryBody: t(
          "If your scanner supports gallery photos, choose the newest QRNow image.",
          "Jika pengimbas menyokong foto galeri, pilih imej QRNow terkini.",
        ),
        cleanupTitle: t("Automatic cleanup", "Dipadam automatik"),
        cleanupBody: t(
          "QRNow deletes the copy when you return, switch QRs, or open another payment app. If you don’t return, cleanup is scheduled after 5 minutes.",
          "QRNow memadam salinan apabila anda kembali, menukar kod QR atau membuka aplikasi pembayaran lain. Jika anda tidak kembali, pemadaman dijadualkan selepas 5 minit.",
        ),
        cloudWarning: t(
          "If your gallery backs up (for example, Google Photos), the copy may upload before it’s deleted.",
          "Jika galeri anda membuat sandaran (contohnya Google Photos), salinan mungkin dimuat naik sebelum dipadam.",
        ),
      },
    },
    format: {
      currencyAmount: (amount: string) => `RM ${amount}`,
      amountFromSen: (sen: number) => `RM ${(sen / 100).toFixed(2)}`,
      time: (timestamp: number) =>
        new Date(timestamp).toLocaleTimeString(isMalay ? "ms-MY" : "en-MY", {
          hour: "numeric",
          minute: "2-digit",
        }),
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
    web: {
      beta: t("Beta", "Beta"),
      appSection: t("App", "Aplikasi"),
      installTitle: t("Install QRNow", "Pasang QRNow"),
      installSubtitle: t(
        "Add to your home screen for offline use",
        "Tambah ke skrin utama untuk kegunaan luar talian",
      ),
      installButton: t("Install", "Pasang"),
      inAppBrowserTitle: t("Open in your browser", "Buka dalam pelayar anda"),
      inAppBrowserSubtitle: t(
        "In-app browsers can restrict camera, saving, and installing. Open QRNow in Safari or Chrome instead.",
        "Pelayar dalam aplikasi boleh mengehadkan kamera, simpanan, dan pemasangan. Buka QRNow dalam Safari atau Chrome.",
      ),
      updateAvailableTitle: t("Update available", "Kemas kini tersedia"),
      updateAvailableSubtitle: t(
        "Restart to use the latest version",
        "Mula semula untuk versi terkini",
      ),
      updateNowButton: t("Update now", "Kemas kini"),
      updatingButton: t("Updating…", "Mengemas kini…"),
      checkForUpdates: t("Check for updates", "Semak kemas kini"),
      checkingUpdates: t("Checking for updates…", "Menyemak kemas kini…"),
      upToDate: t("You’re on the latest version", "Anda menggunakan versi terkini"),
      updateCheckFailed: t(
        "Couldn’t check for updates right now",
        "Tidak dapat menyemak kemas kini sekarang",
      ),
      versionLabel: (v: string) => t(`Version ${v}`, `Versi ${v}`),
      justUpdated: (v: string) =>
        t(`Updated to version ${v}`, `Dikemas kini ke versi ${v}`),
      browserStorageNote: t(
        "Your library stays in this browser. Clearing site data deletes it.",
        "Pustaka anda disimpan dalam pelayar ini. Mengosongkan data laman akan memadamkannya.",
      ),
      saveBlocked: t(
        "Changes couldn’t be saved. Reload to reopen the latest library.",
        "Perubahan gagal disimpan. Muat semula untuk membuka pustaka terkini.",
      ),
      iosStep1: t(
        "1. Tap the Share button in Safari’s toolbar.",
        "1. Ketik butang Kongsi pada bar alat Safari.",
      ),
      iosStep2: t(
        "2. Scroll down and tap Add to Home Screen.",
        "2. Tatal ke bawah dan ketik Tambah ke Skrin Utama.",
      ),
      firefoxStep1: t(
        "1. Tap the ⋮ menu button in Firefox.",
        "1. Ketik butang menu ⋮ dalam Firefox.",
      ),
      firefoxStep2: t(
        "2. Tap Add app to home screen.",
        "2. Ketik Tambah aplikasi ke skrin utama.",
      ),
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
