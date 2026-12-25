import type { Language } from '../types';

export interface Translations {
  nav: {
    catalog: string;
    desktop: string;
    android: string;
    extensions: string;
    admin: string;
  };
  hero: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    exploreCta: string;
    verifiedNote: string;
    popularPlatforms: string;
    quickWindows: string;
    quickAndroid: string;
    quickExtensions: string;
  };
  filters: {
    all: string;
    windows: string;
    android: string;
    chrome: string;
    macos: string;
    crossPlatform: string;
  };
  catalog: {
    featuredTitle: string;
    allSoftwareTitle: string;
    emptyTitle: string;
    emptySubtitle: string;
    freeLabel: string;
    freemiumLabel: string;
    fromPricePrefix: string;
    downloadsLabel: string;
    viewDetails: string;
    noSearchResults: string;
    clearFilters: string;
  };
  details: {
    backToCatalog: string;
    fileSize: string;
    version: string;
    platform: string;
    lastUpdated: string;
    totalDownloads: string;
    fileFormat: string;
    directDownload: string;
    downloadFreeVersion: string;
    buyAndDownload: string;
    buyLicense: string;
    downloading: string;
    downloadStarted: string;
    zeroSpamNote: string;
    installGuideTitle: string;
    defaultGuides: {
      Windows: string[];
      Android: string[];
      Chrome: string[];
      macOS: string[];
      'Cross-Platform': string[];
    };
    couponLabel: string;
    couponPlaceholder: string;
    applyCoupon: string;
    removeCoupon: string;
    couponApplied: string;
    couponInvalid: string;
    couponExpired: string;
    couponLimitReached: string;
    couponNotApplicable: string;
    originalPrice: string;
    finalPrice: string;
    notFoundTitle: string;
    notFoundSubtitle: string;
    plansTitle: string;
    plansSubtitle: string;
    lifetimeLabel: string;
    daysLabel: string;
    checkoutTitle: string;
    checkoutSubtitle: string;
    paymentMethodLabel: string;
    sendMoneyInstruction: string;
    copyNumber: string;
    copied: string;
    customerNameLabel: string;
    customerEmailLabel: string;
    senderPhoneLabel: string;
    trxIdLabel: string;
    submitCheckout: string;
    submittingCheckout: string;
    orderSuccessTitle: string;
    orderVerifiedBadge: string;
    orderProvisionalBadge: string;
    licenseKeyLabel: string;
    graceNote: string;
    checkLicenseStatus: string;
    quickNavScreenshots: string;
    quickNavDescription: string;
    quickNavInstallGuide: string;
    quickNavVideoGuide: string;
    quickNavPlans: string;
    quickNavCheckout: string;
    quickNavDownload: string;
    videoGuidesTitle: string;
    videoGuidesSubtitle: string;
    videoStepPrefix: string;
    descriptionTitle: string;
    screenshotsTitle: string;
    alsoAvailableOn: string;
    sharedLicenseNote: string;
    unlockWithLicenseBtn: string;
    unlockKeyPlaceholder: string;
    unlockVerifyBtn: string;
    unlockSuccess: string;
    unlockInvalid: string;
  };
  licensePage: {
    title: string;
    subtitle: string;
    keyPlaceholder: string;
    checkBtn: string;
    checking: string;
    notFound: string;
    statusVerified: string;
    statusProvisional: string;
    statusLocked: string;
    statusExpired: string;
    statusRevoked: string;
    resubmitTitle: string;
    resubmitSubtitle: string;
    resubmitBtn: string;
    resubmitSuccessMatched: string;
    resubmitSuccessPending: string;
    buyNewPlan: string;
    planAmountLabel: string;
    lastTrxLabel: string;
    expiresLabel: string;
    remainingLabel: string;
    devicesLabel: string;
    shiftsLabel: string;
    daysLeftSuffix: string;
    expiredAgoSuffix: string;
    expiresToday: string;
    lifetimeLabel: string;
    renewTitle: string;
    renewSubtitle: string;
    selectPlanLabel: string;
    noPlansAvailable: string;
    currentRemainingLabel: string;
    addedDurationLabel: string;
    newTotalLabel: string;
    newExpiryLabel: string;
    startsTodayLabel: string;
    daysUnit: string;
    couponPlaceholder: string;
    applyCouponBtn: string;
    removeCouponBtn: string;
    finalAmountLabel: string;
    senderPhonePlaceholder: string;
    trxPlaceholder: string;
    renewSubmitBtn: string;
    renewSubmitting: string;
    renewSuccessVerified: string;
    renewSuccessPending: string;
    checkSmsAgainBtn: string;
    checkingSms: string;
    revokedNoRenew: string;
    lifetimeNoRenew: string;
    buyDifferentKey: string;
  };
  admin: {
    title: string;
    subtitle: string;
    signInTitle: string;
    signInSubtitle: string;
    signInGoogle: string;
    orEmail: string;
    emailLabel: string;
    passwordLabel: string;
    signInEmail: string;
    signOut: string;
    unauthorizedTitle: string;
    unauthorizedSubtitle: string;
    stats: {
      totalDownloads: string;
      activePackages: string;
      activeCoupons: string;
      recentEvents: string;
    };
    tabs: {
      software: string;
      payments: string;
      coupons: string;
      analytics: string;
      heroBanner: string;
      seoSettings: string;
      licenses: string;
      team: string;
      reviews: string;
    };
    heroBannerTitle: string;
    heroBannerSubtitle: string;
    heroBannerSizeRecommendation: string;
    uploadHeroImage: string;
    saveHeroImage: string;
    resetHeroImage: string;
    heroImageUpdated: string;
    seedStarter: string;
    addSoftware: string;
    editSoftware: string;
    saveSoftware: string;
    cancel: string;
    archive: string;
    restore: string;
    delete: string;
    addCoupon: string;
    createCoupon: string;
    scopeAll: string;
    scopeSpecific: string;
    active: string;
    archived: string;
    inactive: string;
  };
  seoSection: {
    eyebrow: string;
    title: string;
    subtitle: string;
    pillars: {
      title: string;
      description: string;
    }[];
    faqTitle: string;
    faqs: {
      question: string;
      answer: string;
    }[];
  };
  footer: {
    tagline: string;
    rights: string;
    directDistribution: string;
    contactEmailLabel: string;
    facebookLabel: string;
  };
}

export const translations: Record<Language, Translations> = {
  en: {
    nav: {
      catalog: 'Catalog',
      desktop: 'Desktop',
      android: 'Android',
      extensions: 'Extensions',
      admin: 'Admin',
    },
    hero: {
      title: 'Verified software, apps, and browser extensions.',
      subtitle:
        'Direct, clean distribution for Windows utilities, Android APKs, and productivity extensions—built for speed with zero adware or redirect clutter.',
      searchPlaceholder: 'Search software, APKs, or extensions...',
      exploreCta: 'Browse Catalog',
      verifiedNote: 'Checksum-checked builds · Direct downloads',
      popularPlatforms: 'Popular platforms:',
      quickWindows: 'Windows (.exe / .msi)',
      quickAndroid: 'Android (.apk)',
      quickExtensions: 'Extensions (.crx / .xpi)',
    },
    filters: {
      all: 'All Platforms',
      windows: 'Windows',
      android: 'Android',
      chrome: 'Chrome',
      macos: 'macOS',
      crossPlatform: 'Cross-Platform',
    },
    catalog: {
      featuredTitle: 'Featured Releases',
      allSoftwareTitle: 'Software Directory',
      emptyTitle: 'No software packages published yet',
      emptySubtitle:
        'Sign in to the Admin console to publish your first desktop program, Android APK, or browser extension.',
      freeLabel: 'Free',
      freemiumLabel: 'Free + Pro',
      fromPricePrefix: 'From',
      downloadsLabel: 'downloads',
      viewDetails: 'View & Download',
      noSearchResults: 'No packages match your current search or platform filter.',
      clearFilters: 'Reset filters',
    },
    details: {
      backToCatalog: 'Back to Catalog',
      fileSize: 'File Size',
      version: 'Version',
      platform: 'Target Platform',
      lastUpdated: 'Last Updated',
      totalDownloads: 'Total Downloads',
      fileFormat: 'Package Type',
      directDownload: 'Direct Download',
      downloadFreeVersion: 'Download Free Version',
      buyAndDownload: 'Pay & Download Now',
      buyLicense: 'Buy License Key',
      downloading: 'Preparing download...',
      downloadStarted: 'Download started — thank you for using Toolpotro.',
      zeroSpamNote: 'Direct link · Zero redirects or bundled installers',
      installGuideTitle: 'Installation Guide',
      defaultGuides: {
        Windows: [
          'Download the installer (.exe) or archive (.zip) using the Direct Download button.',
          'If packaged as a .zip archive, right-click and select "Extract All" to a clean folder.',
          'Run the executable as Administrator if prompted by Windows User Account Control.',
          'Follow the on-screen setup wizard to complete installation.',
        ],
        Android: [
          'Download the signed .apk package directly to your Android device.',
          'Open Settings → Security & Privacy → Install unknown apps, and allow your browser or file manager.',
          'Tap the downloaded .apk file from your Notifications or Downloads folder.',
          'Tap "Install" and launch the application once verification finishes.',
        ],
        Chrome: [
          'Click Direct Download to open the official store listing or download the extension .zip package.',
          'If installing a .zip bundle, extract it and open chrome://extensions in your browser.',
          'Enable "Developer mode" in the top-right corner of the Extensions page.',
          'Click "Load unpacked" and select the extracted folder to activate the extension.',
        ],
        macOS: [
          'Download the macOS package and extract the .zip archive if applicable.',
          'Drag the application bundle into your Applications folder.',
          'Right-click the app icon and select "Open" on first launch to verify Gatekeeper.',
        ],
        'Cross-Platform': [
          'Download the distribution bundle for your operating system.',
          'Extract the archive and review the included README for environment requirements.',
          'Launch the binary or load the package in your target runtime.',
        ],
      },
      couponLabel: 'Have a promo or license coupon?',
      couponPlaceholder: 'Enter coupon code (e.g. LAUNCH25)',
      applyCoupon: 'Apply',
      removeCoupon: 'Remove',
      couponApplied: 'Coupon applied successfully',
      couponInvalid: 'Invalid or inactive coupon code.',
      couponExpired: 'This coupon code has expired.',
      couponLimitReached: 'This coupon has reached its usage limit.',
      couponNotApplicable: 'This coupon is not valid for this software.',
      originalPrice: 'Original',
      finalPrice: 'Final Price',
      notFoundTitle: 'Package not found',
      notFoundSubtitle: 'This software item may have been archived or removed.',
      plansTitle: 'Choose Subscription Package',
      plansSubtitle: 'Select a license duration to unlock full features',
      lifetimeLabel: 'Lifetime',
      daysLabel: 'Days',
      checkoutTitle: 'Complete Payment & Unlock',
      checkoutSubtitle: 'Send Money via bKash or Nagad, then submit your details for instant access.',
      paymentMethodLabel: 'Select Payment Method',
      sendMoneyInstruction: 'Send Money (Personal) exact amount to this number:',
      copyNumber: 'Copy Number',
      copied: 'Copied!',
      customerNameLabel: 'Your Full Name',
      customerEmailLabel: 'Email / Gmail Address',
      senderPhoneLabel: 'Sender bKash / Nagad Number',
      trxIdLabel: 'Transaction ID (TrxID)',
      submitCheckout: 'Submit & Unlock Access',
      submittingCheckout: 'Processing...',
      orderSuccessTitle: 'Access Granted!',
      orderVerifiedBadge: 'Payment Verified Automatically',
      orderProvisionalBadge: 'Active (Verification Pending)',
      licenseKeyLabel: 'Your License Key',
      graceNote: 'Your access is active immediately. Automated SMS verification runs in the background.',
      checkLicenseStatus: 'Check License Status',
      quickNavScreenshots: 'Screenshots',
      quickNavDescription: 'Description',
      quickNavInstallGuide: 'Install Guide',
      quickNavVideoGuide: 'Video Guide',
      quickNavPlans: 'Plans',
      quickNavCheckout: 'Buy & Checkout',
      quickNavDownload: 'Download',
      videoGuidesTitle: 'Software Video Guides',
      videoGuidesSubtitle: 'Step-by-step video tutorials for setup and usage',
      videoStepPrefix: 'Video',
      descriptionTitle: 'Description',
      screenshotsTitle: 'Screenshots',
      alsoAvailableOn: 'Also available on:',
      sharedLicenseNote: '1 License Key works across linked versions',
      unlockWithLicenseBtn: 'Already have a License Key?',
      unlockKeyPlaceholder: 'Enter License Key (TP-XXXX-XXXX-XXXX)',
      unlockVerifyBtn: 'Unlock Download',
      unlockSuccess: 'License verified! Your download is unlocked.',
      unlockInvalid: 'License key is invalid, expired, or does not cover this software.',
    },
    licensePage: {
      title: 'License Key Verification & Unlock',
      subtitle: 'Check your Toolpotro license status or resubmit a valid bKash / Nagad TrxID to unlock.',
      keyPlaceholder: 'Enter License Key (e.g. TP-XXXX-XXXX-XXXX)',
      checkBtn: 'Check Status',
      checking: 'Checking...',
      notFound: 'License key not found. Please verify the spelling.',
      statusVerified: 'Verified & Active',
      statusProvisional: 'Provisional Access (Verification Pending)',
      statusLocked: 'Payment Verification Required',
      statusExpired: 'Subscription Expired',
      statusRevoked: 'License Revoked',
      resubmitTitle: 'Submit / Update Payment TrxID',
      resubmitSubtitle:
        'If your previous TrxID/number had a typo or you selected the wrong method (bKash/Nagad), choose the correct method below and submit your sender number & TrxID to unlock.',
      resubmitBtn: 'Verify & Unlock License',
      resubmitSuccessMatched: 'Payment matched! Your license is now fully verified and unlocked.',
      resubmitSuccessPending: 'TrxID updated. Automated verification or Admin review will unlock it shortly.',
      buyNewPlan: 'Purchase New Subscription',
      planAmountLabel: 'Plan / Amount',
      lastTrxLabel: 'Last TrxID',
      expiresLabel: 'Expires',
      remainingLabel: 'Time Left',
      devicesLabel: 'Devices',
      shiftsLabel: 'Device Shifts (30d)',
      daysLeftSuffix: 'days left',
      expiredAgoSuffix: 'days ago',
      expiresToday: 'Expires today',
      lifetimeLabel: 'Lifetime',
      renewTitle: 'Renew / Extend This License',
      renewSubtitle:
        'Pick any plan below to add time directly to this same license key. Your existing devices stay connected—no need to change your key in the app.',
      selectPlanLabel: 'Choose a Renewal Plan',
      noPlansAvailable: 'No paid renewal plans are currently active for this software.',
      currentRemainingLabel: 'Current time left',
      addedDurationLabel: 'Plan adds',
      newTotalLabel: 'New total validity',
      newExpiryLabel: 'New expiry date',
      startsTodayLabel: 'Expired · Starts today',
      daysUnit: 'days',
      couponPlaceholder: 'Coupon code (optional)',
      applyCouponBtn: 'Apply',
      removeCouponBtn: 'Remove',
      finalAmountLabel: 'Renewal Total',
      senderPhonePlaceholder: 'Sender number (017XXXXXXXX)',
      trxPlaceholder: 'Transaction ID (e.g. BKA9X72LMQ)',
      renewSubmitBtn: 'Submit & Extend License',
      renewSubmitting: 'Verifying...',
      renewSuccessVerified:
        'Payment matched! Your license validity has been extended on the same key.',
      renewSuccessPending:
        'Renewal request submitted! To keep payments safe, your expiry will extend automatically the moment your bKash/Nagad SMS arrives (or after Admin review).',
      checkSmsAgainBtn: 'Check SMS Again',
      checkingSms: 'Checking...',
      revokedNoRenew: 'This license key has been revoked and cannot be renewed.',
      lifetimeNoRenew: 'This license already has Lifetime access—no renewal needed.',
      buyDifferentKey: 'Buy a new license key instead',
    },
    admin: {
      title: 'Toolpotro Admin Console',
      subtitle: 'Manage software releases, dynamic coupons, and real-time download analytics.',
      signInTitle: 'Administrator Sign In',
      signInSubtitle: 'Protected by Firebase Authentication. Only verified admins can modify catalog data.',
      signInGoogle: 'Continue with Google',
      orEmail: 'or sign in with email',
      emailLabel: 'Admin Email',
      passwordLabel: 'Password',
      signInEmail: 'Sign In',
      signOut: 'Sign Out',
      unauthorizedTitle: 'Access Restricted',
      unauthorizedSubtitle: 'Your account is authenticated, but does not have administrator privileges for Toolpotro.',
      stats: {
        totalDownloads: 'Total Downloads',
        activePackages: 'Active Packages',
        activeCoupons: 'Active Coupons',
        recentEvents: 'Logged Events',
      },
      tabs: {
        software: 'Software & Apps',
        payments: 'Payments & Licenses',
        coupons: 'Coupon Codes',
        analytics: 'Download Analytics',
        heroBanner: 'Hero Banner',
        seoSettings: 'SEO & Contact',
        licenses: 'License Verify',
        team: 'Team & Logs',
        reviews: 'Reviews',
      },
      heroBannerTitle: 'Hero Showcase Image',
      heroBannerSubtitle: 'Customize the main visual showcase displayed on the home page.',
      heroBannerSizeRecommendation: 'Recommended size: 16:9 aspect ratio (e.g., 1200 × 675 px or 1600 × 900 px, max 5 MB). High-res landscape image.',
      uploadHeroImage: 'Upload Hero Image',
      saveHeroImage: 'Save Hero Image',
      resetHeroImage: 'Reset to Default',
      heroImageUpdated: 'Hero showcase image updated successfully!',
      seedStarter: 'Seed Starter Catalog',
      addSoftware: 'Add Software',
      editSoftware: 'Edit Software',
      saveSoftware: 'Save Package',
      cancel: 'Cancel',
      archive: 'Archive',
      restore: 'Restore',
      delete: 'Delete',
      addCoupon: 'New Coupon',
      createCoupon: 'Create Coupon',
      scopeAll: 'All Items',
      scopeSpecific: 'Specific Software',
      active: 'Active',
      archived: 'Archived',
      inactive: 'Inactive',
    },
    seoSection: {
      eyebrow: 'About Toolpotro',
      title: 'Clean, direct software distribution without adware clutter',
      subtitle:
        'Toolpotro is a curated directory for Windows desktop installers (.exe, .zip), signed Android APKs, macOS utilities, and browser extensions—served directly with clear version history and step-by-step installation guides.',
      pillars: [
        {
          title: 'Direct File Access',
          description:
            'Every Windows utility, Android APK, and extension bundle downloads straight from verified release hosting without countdown timers or adware wrappers.',
        },
        {
          title: 'Clear Version & Specs',
          description:
            'Inspect file size, target platform, version numbers, screenshots, and multi-language setup steps before downloading a single byte.',
        },
        {
          title: 'Built-In Promo & Updates',
          description:
            'Redeem creator coupon codes on paid software releases and track authentic package updates from a single trusted hub.',
        },
      ],
      faqTitle: 'Frequently Asked Questions',
      faqs: [
        {
          question: 'Are downloads on Toolpotro direct and free of bundled installers?',
          answer:
            'Yes. Every download button links directly to the published release file (.exe, .apk, .zip, or official store listing) without third-party download managers or redirect chains.',
        },
        {
          question: 'Which platforms and file formats are supported?',
          answer:
            'Toolpotro distributes Windows PC utilities (.exe / .zip), Android mobile applications (.apk), Chrome & Chromium browser extensions, macOS apps, and cross-platform developer tools.',
        },
        {
          question: 'How do I install an Android APK or browser extension safely?',
          answer:
            'Open any software detail page on Toolpotro to read its tailored Installation Guide in English, Bengali, or Hindi, including exact permission and unpacking steps.',
        },
        {
          question: 'How do promo coupons work on paid releases?',
          answer:
            'Click "Apply" on any paid software page and enter an active promo code to calculate the discounted price instantly before downloading.',
        },
      ],
    },
    footer: {
      tagline: 'Clean, direct software distribution for desktop, mobile, and browser.',
      rights: 'All rights reserved.',
      directDistribution: 'Verified Direct Distribution',
      contactEmailLabel: 'Support',
      facebookLabel: 'Facebook',
    },
  },

  bn: {
    nav: {
      catalog: 'ক্যাটালগ',
      desktop: 'ডেস্কটপ',
      android: 'অ্যান্ড্রয়েড',
      extensions: 'এক্সটেনশন',
      admin: 'অ্যাডমিন',
    },
    hero: {
      title: 'ভেরিফায়েড সফটওয়্যার, অ্যাপ এবং ব্রাউজার এক্সটেনশন।',
      subtitle:
        'উইন্ডোজ টুলস, অ্যান্ড্রয়েড APK এবং ব্রাউজার এক্সটেনশনের জন্য সরাসরি ও নিরাপদ ডাউনলোড প্ল্যাটফর্ম—কোনো স্প্যাম বা বিভ্রান্তিকর রিডাইরেক্ট ছাড়াই।',
      searchPlaceholder: 'সফটওয়্যার, APK বা এক্সটেনশন খুঁজুন...',
      exploreCta: 'ক্যাটালগ দেখুন',
      verifiedNote: 'যাচাইকৃত বিল্ড · সরাসরি ডাউনলোড',
      popularPlatforms: 'জনপ্রিয় প্ল্যাটফর্ম:',
      quickWindows: 'উইন্ডোজ (.exe / .msi)',
      quickAndroid: 'অ্যান্ড্রয়েড (.apk)',
      quickExtensions: 'এক্সটেনশন (.crx / .xpi)',
    },
    filters: {
      all: 'সব প্ল্যাটফর্ম',
      windows: 'উইন্ডোজ',
      android: 'অ্যান্ড্রয়েড',
      chrome: 'ক্রোম',
      macos: 'ম্যাকওএস',
      crossPlatform: 'ক্রস-প্ল্যাটফর্ম',
    },
    catalog: {
      featuredTitle: 'নির্বাচিত রিলিজ',
      allSoftwareTitle: 'সফটওয়্যার ডিরেক্টরি',
      emptyTitle: 'এখনো কোনো সফটওয়্যার যুক্ত করা হয়নি',
      emptySubtitle:
        'আপনার প্রথম ডেস্কটপ প্রোগ্রাম, অ্যান্ড্রয়েড APK বা এক্সটেনশন প্রকাশ করতে অ্যাডমিন কনসোলে সাইন ইন করুন।',
      freeLabel: 'ফ্রি',
      freemiumLabel: 'ফ্রি + প্রো',
      fromPricePrefix: 'শুরু',
      downloadsLabel: 'ডাউনলোড',
      viewDetails: 'বিস্তারিত ও ডাউনলোড',
      noSearchResults: 'আপনার খোঁজা বা ফিল্টারের সাথে কোনো সফটওয়্যার মেলেনি।',
      clearFilters: 'ফিল্টার রিসেট করুন',
    },
    details: {
      backToCatalog: 'ক্যাটালগে ফিরে যান',
      fileSize: 'ফাইল সাইজ',
      version: 'ভার্সন',
      platform: 'প্ল্যাটফর্ম',
      lastUpdated: 'সর্বশেষ আপডেট',
      totalDownloads: 'মোট ডাউনলোড',
      fileFormat: 'ফাইল ফরম্যাট',
      directDownload: 'সরাসরি ডাউনলোড করুন',
      downloadFreeVersion: 'ফ্রি ভার্সন ডাউনলোড করুন',
      buyAndDownload: 'পেমেন্ট করে ডাউনলোড করুন',
      buyLicense: 'লাইসেন্স / প্যাকেজ কিনুন',
      downloading: 'ডাউনলোড প্রস্তুত হচ্ছে...',
      downloadStarted: 'ডাউনলোড শুরু হয়েছে — টুলপত্র ব্যবহার করার জন্য ধন্যবাদ।',
      zeroSpamNote: 'সরাসরি লিংক · কোনো স্প্যাম বা অতিরিক্ত অ্যাডওয়্যার নেই',
      installGuideTitle: 'ইনস্টলেশন গাইড',
      defaultGuides: {
        Windows: [
          'সরাসরি ডাউনলোড বাটনে ক্লিক করে ইনস্টলার (.exe) বা (.zip) ফাইলটি ডাউনলোড করুন।',
          'ফাইলটি .zip ফরম্যাটে থাকলে রাইট-ক্লিক করে "Extract All" দিয়ে ফোল্ডারে আনজিপ করুন।',
          'প্রয়োজনে ইনস্টলারটি Run as Administrator হিসেবে চালু করুন।',
          'স্ক্রিনের নির্দেশনা অনুসরণ করে ইনস্টলেশন সম্পন্ন করুন।',
        ],
        Android: [
          'আপনার অ্যান্ড্রয়েড ফোনে সরাসরি .apk ফাইলটি ডাউনলোড করুন।',
          'Settings → Security → Install unknown apps-এ গিয়ে আপনার ব্রাউজার বা ফাইল ম্যানেজারকে অনুমতি দিন।',
          'নোটিফিকেশন বা Downloads ফোল্ডার থেকে ডাউনলোড করা .apk ফাইলে ট্যাপ করুন।',
          '"Install" বাটনে ট্যাপ করুন এবং ইনস্টল শেষে অ্যাপটি চালু করুন।',
        ],
        Chrome: [
          'অফিশিয়াল স্টোর লিংক বা এক্সটেনশন .zip ফাইল পেতে সরাসরি ডাউনলোড বাটনে ক্লিক করুন।',
          '.zip ফাইল হলে সেটি আনজিপ করুন এবং ব্রাউজারে chrome://extensions পেজে যান।',
          'উপরের ডানদিকে থাকা "Developer mode" চালু করুন।',
          '"Load unpacked" ক্লিক করে আনজিপ করা ফোল্ডারটি সিলেক্ট করুন।',
        ],
        macOS: [
          'ম্যাকওএস প্যাকেজটি ডাউনলোড করুন এবং প্রয়োজনে .zip ফাইলটি আনজিপ করুন।',
          'অ্যাপ আইকনটি টেনে আপনার Applications ফোল্ডারে রাখুন।',
          'প্রথমবার ওপেন করার সময় রাইট-ক্লিক করে "Open" সিলেক্ট করুন।',
        ],
        'Cross-Platform': [
          'আপনার অপারেটিং সিস্টেম অনুযায়ী প্যাকেজটি ডাউনলোড করুন।',
          'ফাইলটি আনজিপ করে ভেতরের README নির্দেশিকা দেখুন।',
          'নির্দেশনা অনুযায়ী অ্যাপ্লিকেশনটি চালু করুন।',
        ],
      },
      couponLabel: 'কুপন কোড আছে?',
      couponPlaceholder: 'কুপন কোড লিখুন (যেমন LAUNCH25)',
      applyCoupon: 'প্রয়োগ করুন',
      removeCoupon: 'সরান',
      couponApplied: 'কুপন সফলভাবে প্রয়োগ হয়েছে',
      couponInvalid: 'কুপন কোডটি সঠিক নয় বা নিষ্ক্রিয়।',
      couponExpired: 'এই কুপন কোডের মেয়াদ শেষ হয়ে গেছে।',
      couponLimitReached: 'এই কুপনের ব্যবহারের সীমা শেষ হয়ে গেছে।',
      couponNotApplicable: 'এই কুপনটি এই সফটওয়্যারের জন্য প্রযোজ্য নয়।',
      originalPrice: 'আসল মূল্য',
      finalPrice: 'চূড়ান্ত মূল্য',
      notFoundTitle: 'সফটওয়্যারটি পাওয়া যায়নি',
      notFoundSubtitle: 'এই আইটেমটি আর্কাইভ বা মুছে ফেলা হয়ে থাকতে পারে।',
      plansTitle: 'সাবস্ক্রিপশন প্যাকেজ বেছে নিন',
      plansSubtitle: 'সম্পূর্ণ ফিচার আনলক করতে পছন্দের মেয়াদ সিলেক্ট করুন',
      lifetimeLabel: 'লাইফটাইম',
      daysLabel: 'দিন',
      checkoutTitle: 'পেমেন্ট সম্পন্ন ও আনলক করুন',
      checkoutSubtitle: 'বিকাশ বা নগদ থেকে Send Money করে নিচের তথ্য সাবমিট করলেই সাথে সাথে অ্যাক্সেস পাবেন।',
      paymentMethodLabel: 'পেমেন্ট মাধ্যম বেছে নিন',
      sendMoneyInstruction: 'এই পার্সোনাল নাম্বারে ঠিক নির্ধারিত টাকা Send Money করুন:',
      copyNumber: 'নাম্বার কপি করুন',
      copied: 'কপি হয়েছে!',
      customerNameLabel: 'আপনার নাম',
      customerEmailLabel: 'জিমেইল / ইমেইল ঠিকানা',
      senderPhoneLabel: 'যে নাম্বার থেকে টাকা পাঠিয়েছেন',
      trxIdLabel: 'ট্রানজেকশন আইডি (TrxID)',
      submitCheckout: 'সাবমিট করুন ও অ্যাক্সেস নিন',
      submittingCheckout: 'প্রসেস হচ্ছে...',
      orderSuccessTitle: 'অ্যাক্সেস চালু হয়েছে!',
      orderVerifiedBadge: 'পেমেন্ট অটোমেটিক ভেরিফায়েড',
      orderProvisionalBadge: 'সাময়িকভাবে চালু (ভেরিফিকেশন চলমান)',
      licenseKeyLabel: 'আপনার লাইসেন্স কী (License Key)',
      graceNote: 'আপনার ডাউনলোড/লাইসেন্স এখনই ব্যবহার করা যাবে। ব্যাকগ্রাউন্ডে SMS ভেরিফিকেশন সম্পন্ন হবে।',
      checkLicenseStatus: 'লাইসেন্স স্ট্যাটাস দেখুন',
      quickNavScreenshots: 'স্ক্রিনশট',
      quickNavDescription: 'বিবরণ',
      quickNavInstallGuide: 'ইনস্টল গাইড',
      quickNavVideoGuide: 'ভিডিও গাইড',
      quickNavPlans: 'প্যাকেজ / প্ল্যান',
      quickNavCheckout: 'লাইসেন্স / চেকআউট',
      quickNavDownload: 'ডাউনলোড',
      videoGuidesTitle: 'সফটওয়্যার গাইড ভিডিও',
      videoGuidesSubtitle: 'ধাপে ধাপে ব্যবহার ও ইনস্টলেশন টিউটোরিয়াল',
      videoStepPrefix: 'ভিডিও',
      descriptionTitle: 'বিবরণ',
      screenshotsTitle: 'স্ক্রিনশট',
      alsoAvailableOn: 'অন্যান্য ভার্সন:',
      sharedLicenseNote: 'একটি লাইসেন্স-কী দিয়েই সব লিংকড ভার্সন ব্যবহার করা যাবে',
      unlockWithLicenseBtn: 'আগে থেকেই লাইসেন্স-কী আছে?',
      unlockKeyPlaceholder: 'লাইসেন্স-কী লিখুন (TP-XXXX-XXXX-XXXX)',
      unlockVerifyBtn: 'আনলক ও ডাউনলোড',
      unlockSuccess: 'লাইসেন্স যাচাই সফল! ডাউনলোড আনলক হয়েছে।',
      unlockInvalid: 'লাইসেন্স-কী সঠিক নয়, মেয়াদোত্তীর্ণ, অথবা এই অ্যাপ গ্রুপের জন্য প্রযোজ্য নয়।',
    },
    licensePage: {
      title: 'লাইসেন্স কী যাচাই ও আনলক',
      subtitle: 'আপনার Toolpotro লাইসেন্সের অবস্থা দেখুন অথবা সঠিক বিকাশ/নগদ TrxID দিয়ে আনলক করুন।',
      keyPlaceholder: 'লাইসেন্স কী লিখুন (যেমন TP-XXXX-XXXX-XXXX)',
      checkBtn: 'যাচাই করুন',
      checking: 'খোঁজা হচ্ছে...',
      notFound: 'লাইসেন্স কী খুঁজে পাওয়া যায়নি। বানান মিলিয়ে দেখুন।',
      statusVerified: 'ভেরিফায়েড ও সক্রিয়',
      statusProvisional: 'সাময়িক অ্যাক্সেস (ভেরিফিকেশন চলমান)',
      statusLocked: 'পেমেন্ট ভেরিফিকেশন প্রয়োজন (লকড)',
      statusExpired: 'মেয়াদ শেষ হয়েছে',
      statusRevoked: 'লাইসেন্স বাতিল করা হয়েছে',
      resubmitTitle: 'সঠিক TrxID সাবমিট / আপডেট করুন',
      resubmitSubtitle:
        'ভুল মাধ্যম (বিকাশ/নগদ), নাম্বার বা TrxID হয়ে থাকলে সঠিক মাধ্যম বেছে নিয়ে নাম্বার ও TrxID দিন—অথবা নতুন পেমেন্ট করে সাবমিট করলেই আনলক হয়ে যাবে।',
      resubmitBtn: 'যাচাই ও আনলক করুন',
      resubmitSuccessMatched: 'পেমেন্ট মিলে গেছে! আপনার লাইসেন্স সম্পূর্ণ ভেরিফায়েড ও আনলক হয়েছে।',
      resubmitSuccessPending: 'নতুন TrxID জমা হয়েছে। SMS ম্যাচ বা অ্যাডমিন যাচাইয়ের পর আনলক হয়ে যাবে।',
      buyNewPlan: 'নতুন প্যাকেজ কিনুন',
      planAmountLabel: 'প্ল্যান / মূল্য',
      lastTrxLabel: 'সর্বশেষ TrxID',
      expiresLabel: 'মেয়াদ শেষ',
      remainingLabel: 'বাকি সময়',
      devicesLabel: 'ডিভাইস',
      shiftsLabel: 'ডিভাইস শিফট (৩০ দিন)',
      daysLeftSuffix: 'দিন বাকি',
      expiredAgoSuffix: 'দিন আগে শেষ',
      expiresToday: 'আজই শেষ হবে',
      lifetimeLabel: 'আজীবন',
      renewTitle: 'এই লাইসেন্সটি রিনিউ / মেয়াদ বাড়ান',
      renewSubtitle:
        'নিচে থেকে যেকোনো প্ল্যান বেছে নিলেই এই একই পুরনো লাইসেন্স কী-তে মেয়াদ যোগ হবে। আপনার আগের ডিভাইসগুলো অক্ষত থাকবে—অ্যাপে নতুন কী বসাতে হবে না।',
      selectPlanLabel: 'রিনিউ প্ল্যান বেছে নিন',
      noPlansAvailable: 'এই সফটওয়্যারের জন্য বর্তমানে কোনো রিনিউ প্ল্যান চালু নেই।',
      currentRemainingLabel: 'বর্তমান বাকি সময়',
      addedDurationLabel: 'নতুন যোগ হবে',
      newTotalLabel: 'মোট নতুন মেয়াদ',
      newExpiryLabel: 'নতুন মেয়াদের তারিখ',
      startsTodayLabel: 'মেয়াদ শেষ · আজ থেকে শুরু',
      daysUnit: 'দিন',
      couponPlaceholder: 'কুপন কোড (যদি থাকে)',
      applyCouponBtn: 'প্রয়োগ করুন',
      removeCouponBtn: 'বাদ দিন',
      finalAmountLabel: 'সর্বমোট রিনিউ মূল্য',
      senderPhonePlaceholder: 'যে নম্বর থেকে পাঠিয়েছেন (017XXXXXXXX)',
      trxPlaceholder: 'ট্রানজেকশন আইডি (যেমন BKA9X72LMQ)',
      renewSubmitBtn: 'সাবমিট ও মেয়াদ বাড়ান',
      renewSubmitting: 'যাচাই হচ্ছে...',
      renewSuccessVerified:
        'পেমেন্ট মিলে গেছে! আপনার এই একই লাইসেন্স কী-তে সফলভাবে মেয়াদ বাড়ানো হয়েছে।',
      renewSuccessPending:
        'রিনিউ রিকোয়েস্ট জমা হয়েছে। নিরাপত্তার জন্য আপনার বিকাশ/নগদ SMS সার্ভারে পৌঁছানো মাত্রই (বা অ্যাডমিন যাচাই করলেই) অটোমেটিক মেয়াদ বেড়ে যাবে।',
      checkSmsAgainBtn: 'আবার SMS চেক করুন',
      checkingSms: 'চেক হচ্ছে...',
      revokedNoRenew: 'এই লাইসেন্স কী-টি বাতিল করা হয়েছে, তাই এটি রিনিউ করা যাবে না।',
      lifetimeNoRenew: 'এই লাইসেন্সটিতে আজীবন অ্যাক্সেস রয়েছে—রিনিউ করার প্রয়োজন নেই।',
      buyDifferentKey: 'বরং নতুন লাইসেন্স কিনুন',
    },
    admin: {
      title: 'টুলপত্র অ্যাডমিন কনসোল',
      subtitle: 'সফটওয়্যার রিলিজ, ডাইনামিক কুপন এবং ডাউনলোড অ্যানালিটিক্স পরিচালনা করুন।',
      signInTitle: 'অ্যাডমিন সাইন ইন',
      signInSubtitle: 'Firebase Authentication দ্বারা সুরক্ষিত। শুধুমাত্র অনুমোদিত অ্যাডমিনরাই ডেটা পরিবর্তন করতে পারবেন।',
      signInGoogle: 'Google দিয়ে সাইন ইন করুন',
      orEmail: 'অথবা ইমেইল দিয়ে সাইন ইন করুন',
      emailLabel: 'অ্যাডমিন ইমেইল',
      passwordLabel: 'পাসওয়ার্ড',
      signInEmail: 'সাইন ইন',
      signOut: 'সাইন আউট',
      unauthorizedTitle: 'প্রবেশাধিকার সংরক্ষিত',
      unauthorizedSubtitle: 'আপনার অ্যাকাউন্টটি লগইন করা আছে, তবে টুলপত্র অ্যাডমিন প্যানেলের অনুমতি নেই।',
      stats: {
        totalDownloads: 'মোট ডাউনলোড',
        activePackages: 'সক্রিয় সফটওয়্যার',
        activeCoupons: 'সক্রিয় কুপন',
        recentEvents: 'ডাউনলোড লগ',
      },
      tabs: {
        software: 'সফটওয়্যার ও অ্যাপ',
        payments: 'পেমেন্ট ও লাইসেন্স',
        coupons: 'কুপন কোড',
        analytics: 'ডাউনলোড অ্যানালিটিক্স',
        heroBanner: 'হিরো ব্যানার',
        seoSettings: 'SEO ও যোগাযোগ',
        licenses: 'লাইসেন্স ভেরিফাই',
        team: 'টিম ও লগ',
        reviews: 'রিভিউ',
      },
      heroBannerTitle: 'হোমপেজ হিরো ব্যানার ইমেজ',
      heroBannerSubtitle: 'হোমপেজের মূল হিরো সেকশনে প্রদর্শিত ব্যানার ইমেজ পরিবর্তন করুন।',
      heroBannerSizeRecommendation: 'সুপারিশকৃত সাইজ: 16:9 অনুপাত (যেমন: 1200 × 675 px বা 1600 × 900 px, সর্বোচ্চ 5 MB)। স্পষ্ট ল্যান্ডস্কেপ ইমেজ।',
      uploadHeroImage: 'হিরো ইমেজ আপলোড করুন',
      saveHeroImage: 'হিরো ইমেজ সংরক্ষণ করুন',
      resetHeroImage: 'ডিফল্টে ফিরে যান',
      heroImageUpdated: 'হিরো ইমেজ সফলভাবে আপডেট হয়েছে!',
      seedStarter: 'নমুনা ডেটা যুক্ত করুন',
      addSoftware: 'নতুন সফটওয়্যার',
      editSoftware: 'সফটওয়্যার এডিট',
      saveSoftware: 'সেভ করুন',
      cancel: 'বাতিল',
      archive: 'আর্কাইভ',
      restore: 'পুনরুদ্ধার',
      delete: 'মুছুন',
      addCoupon: 'নতুন কুপন',
      createCoupon: 'কুপন তৈরি করুন',
      scopeAll: 'সব আইটেম',
      scopeSpecific: 'নির্দিষ্ট সফটওয়্যার',
      active: 'সক্রিয়',
      archived: 'আর্কাইভড',
      inactive: 'নিষ্ক্রিয়',
    },
    seoSection: {
      eyebrow: 'টুলপত্র সম্পর্কে',
      title: 'অ্যাডওয়্যার বা ঝামেলা ছাড়াই সরাসরি ও নিরাপদ সফটওয়্যার ডিস্ট্রিবিউশন',
      subtitle:
        'উইন্ডোজ ডেস্কটপ সফটওয়্যার (.exe, .zip), অ্যান্ড্রয়েড অ্যাপ (.apk), ম্যাকওএস ইউটিলিটি এবং ব্রাউজার এক্সটেনশন—সবকিছু স্পষ্ট ভার্সন, ফাইল সাইজ ও বাংলা-ইংরেজি ইনস্টলেশন গাইডসহ সরাসরি ডাউনলোডের নির্ভরযোগ্য ঠিকানা Toolpotro।',
      pillars: [
        {
          title: 'সরাসরি ফাইল ডাউনলোড',
          description:
            'কোনো টাইমার, ভুয়া বাটন বা থার্ড-পার্টি ডাউনলোডার ছাড়াই সরাসরি ভেরিফায়েড রিলিজ থেকে ফাইল ডাউনলোড করতে পারবেন।',
        },
        {
          title: 'স্পষ্ট তথ্য ও স্ক্রিনশট',
          description:
            'ডাউনলোডের আগেই প্রতিটি সফটওয়্যারের ভার্সন, ফাইল সাইজ, প্ল্যাটফর্ম, স্ক্রিনশট ও ধাপে ধাপে ইনস্টল গাইড দেখে নিতে পারবেন।',
        },
        {
          title: 'প্রোমো কুপন ও আপডেট',
          description:
            'পেইড সফটওয়্যারে অ্যাক্টিভ কুপন কোড ব্যবহার করে ডিসকাউন্ট পান এবং নির্ভরযোগ্য আপডেট একই প্ল্যাটফর্ম থেকে সংগ্রহ করুন।',
        },
      ],
      faqTitle: 'সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)',
      faqs: [
        {
          question: 'Toolpotro থেকে ডাউনলোড করলে কি কোনো অতিরিক্ত অ্যাডওয়্যার বা স্প্যাম থাকে?',
          answer:
            'না। প্রতিটি ডাউনলোড বাটন সরাসরি মূল সফটওয়্যার ফাইলে (.exe, .apk, .zip বা অফিশিয়াল স্টোর লিংকে) নিয়ে যায়—কোনো বিজ্ঞাপন-ভরা রিডাইরেক্ট নেই।',
        },
        {
          question: 'এখানে কোন কোন প্ল্যাটফর্মের সফটওয়্যার পাওয়া যায়?',
          answer:
            'টুলপত্রে উইন্ডোজ পিসি ইউটিলিটি (.exe / .zip), অ্যান্ড্রয়েড অ্যাপ (.apk), ক্রোম ব্রাউজার এক্সটেনশন, ম্যাকওএস ও ক্রস-প্ল্যাটফর্ম টুলস পাওয়া যায়।',
        },
        {
          question: 'অ্যান্ড্রয়েড APK বা ব্রাউজার এক্সটেনশন ইনস্টল করার নিয়ম কোথায় পাবো?',
          answer:
            'যেকোনো সফটওয়্যারের বিস্তারিত পেজে ঢুকলেই নিচে বাংলা, ইংরেজি ও হিন্দিতে ধাপে ধাপে ইনস্টলেশন গাইড দেওয়া আছে।',
        },
        {
          question: 'পেইড সফটওয়্যারে কুপন কোড কীভাবে ব্যবহার করবো?',
          answer:
            'সফটওয়্যার পেজে থাকা কুপন অপশনে ক্লিক করে কোড বসিয়ে "প্রয়োগ করুন" চাপলেই তাৎক্ষণিক ডিসকাউন্ট হিসাব হয়ে যাবে।',
        },
      ],
    },
    footer: {
      tagline: 'ডেস্কটপ, মোবাইল এবং ব্রাউজারের জন্য নিরাপদ ও সরাসরি সফটওয়্যার বিতরণ।',
      rights: 'সর্বস্বত্ব সংরক্ষিত।',
      directDistribution: 'যাচাইকৃত সরাসরি বিতরণ',
      contactEmailLabel: 'যোগাযোগ',
      facebookLabel: 'ফেসবুক',
    },
  },

  hi: {
    nav: {
      catalog: 'कैटलॉग',
      desktop: 'डेस्कटॉप',
      android: 'एंड्रॉइड',
      extensions: 'एक्सटेंशन',
      admin: 'एडमिन',
    },
    hero: {
      title: 'सत्यापित सॉफ़्टवेयर, ऐप्स और ब्राउज़र एक्सटेंशन।',
      subtitle:
        'विंडोज़ यूटिलिटीज़, एंड्रॉइड APK और ब्राउज़र एक्सटेंशन के लिए तेज़ और सुरक्षित डायरेक्ट डाउनलोड—बिना किसी स्पैम या रीडायरेक्ट के।',
      searchPlaceholder: 'सॉफ़्टवेयर, APK या एक्सटेंशन खोजें...',
      exploreCta: 'कैटलॉग देखें',
      verifiedNote: 'सत्यापित बिल्ड · डायरेक्ट डाउनलोड',
      popularPlatforms: 'लोकप्रिय प्लेटफ़ॉर्म:',
      quickWindows: 'विंडोज़ (.exe / .msi)',
      quickAndroid: 'एंड्रॉइड (.apk)',
      quickExtensions: 'एक्सटेंशन (.crx / .xpi)',
    },
    filters: {
      all: 'सभी प्लेटफ़ॉर्म',
      windows: 'विंडोज़',
      android: 'एंड्रॉइड',
      chrome: 'क्रोम',
      macos: 'मैकओएस',
      crossPlatform: 'क्रॉस-प्लेटफ़ॉर्म',
    },
    catalog: {
      featuredTitle: 'प्रमुख रिलीज़',
      allSoftwareTitle: 'सॉफ़्टवेयर डायरेक्टरी',
      emptyTitle: 'अभी कोई सॉफ़्टवेयर प्रकाशित नहीं हुआ है',
      emptySubtitle:
        'अपना पहला डेस्कटॉप प्रोग्राम, एंड्रॉइड APK या एक्सटेंशन जोड़ने के लिए एडमिन कंसोल में साइन इन करें।',
      freeLabel: 'निःशुल्क',
      freemiumLabel: 'फ़्री + प्रो',
      fromPricePrefix: 'शुरुआत',
      downloadsLabel: 'डाउनलोड',
      viewDetails: 'विवरण और डाउनलोड',
      noSearchResults: 'आपकी खोज या फ़िल्टर से कोई पैकेज मेल नहीं खाता।',
      clearFilters: 'फ़िल्टर रीसेट करें',
    },
    details: {
      backToCatalog: 'कैटलॉग पर वापस जाएं',
      fileSize: 'फ़ाइल आकार',
      version: 'संस्करण',
      platform: 'लक्ष्य प्लेटफ़ॉर्म',
      lastUpdated: 'अंतिम अपडेट',
      totalDownloads: 'कुल डाउनलोड',
      fileFormat: 'पैकेज प्रकार',
      directDownload: 'डायरेक्ट डाउनलोड',
      downloadFreeVersion: 'फ़्री वर्ज़न डाउनलोड करें',
      buyAndDownload: 'भुगतान करें और डाउनलोड करें',
      buyLicense: 'लाइसेंस / पैकेज खरीदें',
      downloading: 'डाउनलोड तैयार हो रहा है...',
      downloadStarted: 'डाउनलोड शुरू हो गया — Toolpotro उपयोग करने के लिए धन्यवाद।',
      zeroSpamNote: 'सीधा लिंक · कोई स्पैम या अतिरिक्त इंस्टॉलर नहीं',
      installGuideTitle: 'इंस्टॉलेशन गाइड',
      defaultGuides: {
        Windows: [
          'डायरेक्ट डाउनलोड बटन से इंस्टॉलर (.exe) या (.zip) फ़ाइल डाउनलोड करें।',
          'यदि फ़ाइल .zip में है, तो राइट-क्लिक करके "Extract All" चुनें।',
          'आवश्यकता पड़ने पर सेटअप को Run as Administrator के रूप में चलाएं।',
          'इंस्टॉलेशन पूरा करने के लिए स्क्रीन पर दिए गए निर्देशों का पालन करें।',
        ],
        Android: [
          'अपने एंड्रॉइड डिवाइस पर सीधे .apk पैकेज डाउनलोड करें।',
          'Settings → Security → Install unknown apps में जाकर अपने ब्राउज़र या फ़ाइल मैनेजर को अनुमति दें।',
          'नोटिफिकेशन या Downloads फ़ोल्डर से डाउनलोड की गई .apk फ़ाइल पर टैप करें।',
          '"Install" पर टैप करें और सत्यापन के बाद ऐप खोलें।',
        ],
        Chrome: [
          'आधिकारिक स्टोर लिंक या एक्सटेंशन .zip पैकेज के लिए डायरेक्ट डाउनलोड पर क्लिक करें।',
          'यदि .zip बंडल है, तो उसे एक्सट्रैक्ट करें और ब्राउज़र में chrome://extensions खोलें।',
          'ऊपर दाईं ओर "Developer mode" को चालू करें।',
          '"Load unpacked" पर क्लिक करें और एक्सट्रैक्ट किया गया फ़ोल्डर चुनें।',
        ],
        macOS: [
          'macOS पैकेज डाउनलोड करें और यदि आवश्यक हो तो .zip फ़ाइल एक्सट्रैक्ट करें।',
          'ऐप बंडल को अपने Applications फ़ोल्डर में ड्रैग करें।',
          'पहली बार खोलते समय राइट-क्लिक करके "Open" चुनें।',
        ],
        'Cross-Platform': [
          'अपने ऑपरेटिंग सिस्टम के लिए बंडल डाउनलोड करें।',
          'आर्काइव को एक्सट्रैक्ट करें और शामिल README फ़ाइल पढ़ें।',
          'निर्देशों के अनुसार एप्लिकेशन चलाएं।',
        ],
      },
      couponLabel: 'क्या आपके पास कूपन कोड है?',
      couponPlaceholder: 'कूपन कोड दर्ज करें (जैसे LAUNCH25)',
      applyCoupon: 'लागू करें',
      removeCoupon: 'हटाएं',
      couponApplied: 'कूपन सफलतापूर्वक लागू हो गया',
      couponInvalid: 'अमान्य या निष्क्रिय कूपन कोड।',
      couponExpired: 'इस कूपन कोड की समय सीमा समाप्त हो गई है।',
      couponLimitReached: 'इस कूपन के उपयोग की सीमा समाप्त हो चुकी है।',
      couponNotApplicable: 'यह कूपन इस सॉफ़्टवेयर के लिए मान्य नहीं है।',
      originalPrice: 'मूल मूल्य',
      finalPrice: 'अंतिम मूल्य',
      notFoundTitle: 'पैकेज नहीं मिला',
      notFoundSubtitle: 'यह सॉफ़्टवेयर आइटम संग्रहीत या हटाया जा सकता है।',
      plansTitle: 'सब्सक्रिप्शन पैकेज चुनें',
      plansSubtitle: 'सभी प्रो फ़ीचर अनलॉक करने के लिए अवधि चुनें',
      lifetimeLabel: 'लाइफ़टाइम',
      daysLabel: 'दिन',
      checkoutTitle: 'भुगतान और अनलॉक करें',
      checkoutSubtitle: 'bKash या Nagad से Send Money करें और तुरंत एक्सेस के लिए विवरण सबमिट करें।',
      paymentMethodLabel: 'भुगतान माध्यम चुनें',
      sendMoneyInstruction: 'इस नंबर पर सटीक राशि Send Money करें:',
      copyNumber: 'नंबर कॉपी करें',
      copied: 'कॉपी हो गया!',
      customerNameLabel: 'आपका पूरा नाम',
      customerEmailLabel: 'ईमेल / Gmail पता',
      senderPhoneLabel: 'भेजने वाले का bKash / Nagad नंबर',
      trxIdLabel: 'ट्रांजैक्शन आईडी (TrxID)',
      submitCheckout: 'सबमिट करें और अनलॉक करें',
      submittingCheckout: 'प्रक्रिया जारी...',
      orderSuccessTitle: 'एक्सेस सक्रिय हो गया!',
      orderVerifiedBadge: 'भुगतान स्वतः सत्यापित हो गया',
      orderProvisionalBadge: 'सक्रिय (सत्यापन प्रतीक्षित)',
      licenseKeyLabel: 'आपकी लाइसेंस कुंजी (License Key)',
      graceNote: 'आपका एक्सेस तुरंत सक्रिय है। बैकग्राउंड में SMS सत्यापन पूरा किया जाएगा।',
      checkLicenseStatus: 'लाइसेंस स्थिति जांचें',
      quickNavScreenshots: 'स्क्रीनशॉट',
      quickNavDescription: 'विवरण',
      quickNavInstallGuide: 'इंस्टॉल गाइड',
      quickNavVideoGuide: 'वीडियो गाइड',
      quickNavPlans: 'प्लान / पैकेज',
      quickNavCheckout: 'लाइसेंस / चेकआउट',
      quickNavDownload: 'डाउनलोड',
      videoGuidesTitle: 'सॉफ़्टवेयर गाइड वीडियो',
      videoGuidesSubtitle: 'सेटअप और उपयोग के लिए चरण-दर-चरण वीडियो ट्यूटोरियल',
      videoStepPrefix: 'वीडियो',
      descriptionTitle: 'विवरण',
      screenshotsTitle: 'स्क्रीनशॉट',
      alsoAvailableOn: 'अन्य प्लेटफ़ॉर्म:',
      sharedLicenseNote: 'एक ही लाइसेंस कुंजी सभी लिंक किए गए वर्ज़न पर काम करेगी',
      unlockWithLicenseBtn: 'क्या पहले से लाइसेंस कुंजी है?',
      unlockKeyPlaceholder: 'लाइसेंस कुंजी दर्ज करें (TP-XXXX-XXXX-XXXX)',
      unlockVerifyBtn: 'अनलॉक और डाउनलोड करें',
      unlockSuccess: 'लाइसेंस सत्यापित! डाउनलोड अनलॉक हो गया है।',
      unlockInvalid: 'लाइसेंस कुंजी अमान्य, समाप्त हो चुकी है, या इस ऐप समूह के लिए मान्य नहीं है।',
    },
    licensePage: {
      title: 'लाइसेंस कुंजी सत्यापन और अनलॉक',
      subtitle: 'अपनी Toolpotro लाइसेंस स्थिति जांचें या मान्य bKash / Nagad TrxID सबमिट करें।',
      keyPlaceholder: 'लाइसेंस कुंजी दर्ज करें (जैसे TP-XXXX-XXXX-XXXX)',
      checkBtn: 'जांचें',
      checking: 'जांच हो रही है...',
      notFound: 'लाइसेंस कुंजी नहीं मिली। कृपया सही कुंजी दर्ज करें।',
      statusVerified: 'सत्यापित और सक्रिय',
      statusProvisional: 'अस्थायी एक्सेस (सत्यापन प्रतीक्षित)',
      statusLocked: 'भुगतान सत्यापन आवश्यक (लॉक्ड)',
      statusExpired: 'सदस्यता समाप्त हो गई',
      statusRevoked: 'लाइसेंस रद्द किया गया',
      resubmitTitle: 'मान्य TrxID अपडेट / सबमिट करें',
      resubmitSubtitle:
        'यदि पिछला माध्यम (bKash/Nagad), नंबर या TrxID गलत था, तो सही माध्यम चुनकर नंबर और TrxID सबमिट करें—या भुगतान करके अनलॉक करें।',
      resubmitBtn: 'सत्यापित और अनलॉक करें',
      resubmitSuccessMatched: 'भुगतान मिल गया! आपका लाइसेंस सत्यापित और अनलॉक हो गया है।',
      resubmitSuccessPending: 'TrxID अपडेट हो गया। SMS मिलान या एडमिन समीक्षा के बाद अनलॉक हो जाएगा।',
      buyNewPlan: 'नया पैकेज खरीदें',
      planAmountLabel: 'प्लान / राशि',
      lastTrxLabel: 'अंतिम TrxID',
      expiresLabel: 'समाप्ति तिथि',
      remainingLabel: 'शेष समय',
      devicesLabel: 'डिवाइस',
      shiftsLabel: 'डिवाइस शिफ्ट (30 दिन)',
      daysLeftSuffix: 'दिन शेष',
      expiredAgoSuffix: 'दिन पहले समाप्त',
      expiresToday: 'आज समाप्त होगा',
      lifetimeLabel: 'लाइफटाइम',
      renewTitle: 'इस लाइसेंस को रिन्यू / अवधि बढ़ाएं',
      renewSubtitle:
        'नीचे कोई भी प्लान चुनें—अवधि इसी पुरानी लाइसेंस कुंजी में जुड़ जाएगी। आपके डिवाइस जुड़े रहेंगे, ऐप में नई कुंजी डालने की ज़रूरत नहीं।',
      selectPlanLabel: 'रिन्यूअल प्लान चुनें',
      noPlansAvailable: 'इस सॉफ़्टवेयर के लिए अभी कोई रिन्यूअल प्लान सक्रिय नहीं है।',
      currentRemainingLabel: 'वर्तमान शेष समय',
      addedDurationLabel: 'नया समय जुड़ेगा',
      newTotalLabel: 'कुल नई वैधता',
      newExpiryLabel: 'नई समाप्ति तिथि',
      startsTodayLabel: 'समाप्त · आज से शुरू',
      daysUnit: 'दिन',
      couponPlaceholder: 'कूपन कोड (वैकल्पिक)',
      applyCouponBtn: 'लागू करें',
      removeCouponBtn: 'हटाएं',
      finalAmountLabel: 'कुल रिन्यूअल राशि',
      senderPhonePlaceholder: 'भेजने वाला नंबर (017XXXXXXXX)',
      trxPlaceholder: 'ट्रांज़ैक्शन आईडी (जैसे BKA9X72LMQ)',
      renewSubmitBtn: 'सबमिट करें और अवधि बढ़ाएं',
      renewSubmitting: 'सत्यापन जारी...',
      renewSuccessVerified:
        'भुगतान मिल गया! इसी लाइसेंस कुंजी की वैधता बढ़ा दी गई है।',
      renewSuccessPending:
        'रिन्यूअल अनुरोध सबमिट हो गया। सुरक्षा के लिए bKash/Nagad SMS आते ही (या एडमिन समीक्षा के बाद) अवधि अपने आप बढ़ जाएगी।',
      checkSmsAgainBtn: 'SMS फिर से जांचें',
      checkingSms: 'जांच हो रही है...',
      revokedNoRenew: 'यह लाइसेंस रद्द कर दिया गया है और इसे रिन्यू नहीं किया जा सकता।',
      lifetimeNoRenew: 'इस लाइसेंस में पहले से लाइफटाइम एक्सेस है।',
      buyDifferentKey: 'बजाय इसके नया लाइसेंस खरीदें',
    },
    admin: {
      title: 'Toolpotro एडमिन कंसोल',
      subtitle: 'सॉफ़्टवेयर रिलीज़, डायनामिक कूपन और डाउनलोड एनालिटिक्स प्रबंधित करें।',
      signInTitle: 'एडमिन साइन इन',
      signInSubtitle: 'Firebase Authentication द्वारा सुरक्षित। केवल सत्यापित एडमिन ही डेटा बदल सकते हैं।',
      signInGoogle: 'Google से जारी रखें',
      orEmail: 'या ईमेल से साइन इन करें',
      emailLabel: 'एडमिन ईमेल',
      passwordLabel: 'पासवर्ड',
      signInEmail: 'साइन इन करें',
      signOut: 'साइन आउट',
      unauthorizedTitle: 'पहुंच प्रतिबंधित',
      unauthorizedSubtitle: 'आपका खाता लॉग इन है, लेकिन Toolpotro के लिए एडमिन अनुमतियाँ नहीं हैं।',
      stats: {
        totalDownloads: 'कुल डाउनलोड',
        activePackages: 'सक्रिय पैकेज',
        activeCoupons: 'सक्रिय कूपन',
        recentEvents: 'लॉग किए गए इवेंट',
      },
      tabs: {
        software: 'सॉफ़्टवेयर और ऐप्स',
        payments: 'भुगतान और लाइसेंस',
        coupons: 'कूपन कोड',
        analytics: 'डाउनलोड एनालिटिक्स',
        heroBanner: 'हीरो बैनर',
        seoSettings: 'SEO और संपर्क',
        licenses: 'लाइसेंस वेरिफाई',
        team: 'टीम और लॉग',
        reviews: 'रिव्यू',
      },
      heroBannerTitle: 'होमपेज हीरो बैनर इमेज',
      heroBannerSubtitle: 'होमपेज के मुख्य हीरो सेक्शन में दिखने वाली बैनर इमेज बदलें।',
      heroBannerSizeRecommendation: 'अनुशंसित आकार: 16:9 अनुपात (उदा. 1200 × 675 px या 1600 × 900 px, अधिकतम 5 MB)। स्पष्ट लैंडस्केप इमेज।',
      uploadHeroImage: 'हीरो इमेज अपलोड करें',
      saveHeroImage: 'हीरो इमेज सहेजें',
      resetHeroImage: 'डिफ़ॉल्ट पर रीसेट करें',
      heroImageUpdated: 'हीरो इमेज सफलतापूर्वक अपडेट हो गई!',
      seedStarter: 'स्टार्टर कैटलॉग जोड़ें',
      addSoftware: 'सॉफ़्टवेयर जोड़ें',
      editSoftware: 'सॉफ़्टवेयर संपादित करें',
      saveSoftware: 'पैकेज सहेजें',
      cancel: 'रद्द करें',
      archive: 'आर्काइव',
      restore: 'पुनर्स्थापित करें',
      delete: 'हटाएं',
      addCoupon: 'नया कूपन',
      createCoupon: 'कूपन बनाएं',
      scopeAll: 'सभी आइटम',
      scopeSpecific: 'विशिष्ट सॉफ़्टवेयर',
      active: 'सक्रिय',
      archived: 'आर्काइव्ड',
      inactive: 'निष्क्रिय',
    },
    seoSection: {
      eyebrow: 'Toolpotro के बारे में',
      title: 'बिना किसी स्पैम या ऐडवेयर के सीधा और सुरक्षित सॉफ़्टवेयर वितरण',
      subtitle:
        'Toolpotro विंडोज़ डेस्कटॉप प्रोग्राम (.exe, .zip), एंड्रॉइड APK, macOS यूटिलिटी और ब्राउज़र एक्सटेंशन के लिए एक विश्वसनीय डायरेक्टरी है—स्पष्ट वर्ज़न और आसान इंस्टॉलेशन गाइड के साथ।',
      pillars: [
        {
          title: 'डायरेक्ट फ़ाइल डाउनलोड',
          description:
            'बिना किसी काउंटडाउन या थर्ड-पार्टी डाउनलोडर के सीधे सत्यापित रिलीज़ से सुरक्षित फ़ाइल डाउनलोड करें।',
        },
        {
          title: 'संपूर्ण विवरण व स्क्रीनशॉट',
          description:
            'डाउनलोड करने से पहले फ़ाइल आकार, प्लेटफ़ॉर्म, वर्ज़न, स्क्रीनशॉट और बहु-भाषी इंस्टॉलेशन गाइड देखें।',
        },
        {
          title: 'प्रोमो कूपन व अपडेट्स',
          description:
            'पेड सॉफ़्टवेयर पर सक्रिय कूपन कोड लागू करें और एक ही भरोसेमंद हब से नवीनतम रिलीज़ प्राप्त करें।',
        },
      ],
      faqTitle: 'अक्सर पूछे जाने वाले प्रश्न (FAQ)',
      faqs: [
        {
          question: 'क्या Toolpotro के डाउनलोड सीधे और बिना किसी बंडल ऐडवेयर के हैं?',
          answer:
            'हाँ। हर डाउनलोड बटन सीधे प्रकाशित फ़ाइल (.exe, .apk, .zip या आधिकारिक स्टोर लिंक) तक ले जाता है, बिना किसी अनावश्यक रीडायरेक्ट के।',
        },
        {
          question: 'कौन-कौन से प्लेटफ़ॉर्म और फ़ाइल फ़ॉर्मेट उपलब्ध हैं?',
          answer:
            'Toolpotro पर Windows टूल्स (.exe / .zip), Android ऐप्स (.apk), Chrome एक्सटेंशन, macOS और क्रॉस-प्लेटफ़ॉर्म पैकेज मिलते हैं।',
        },
        {
          question: 'Android APK या ब्राउज़र एक्सटेंशन सुरक्षित रूप से कैसे इंस्टॉल करें?',
          answer:
            'किसी भी सॉफ़्टवेयर पेज पर जाएं—वहाँ अंग्रेज़ी, बांग्ला और हिंदी में चरण-दर-चरण इंस्टॉलेशन गाइड उपलब्ध है।',
        },
        {
          question: 'पेड सॉफ़्टवेयर पर कूपन कोड कैसे काम करता है?',
          answer:
            'सॉफ़्टवेयर पेज पर कूपन बटन पर क्लिक करें, सक्रिय कोड डालें और तुरंत छूट के साथ अंतिम मूल्य देखें।',
        },
      ],
    },
    footer: {
      tagline: 'डेस्कटॉप, मोबाइल और ब्राउज़र के लिए स्वच्छ, प्रत्यक्ष सॉफ़्टवेयर वितरण।',
      rights: 'सर्वाधिकार सुरक्षित।',
      directDistribution: 'सत्यापित प्रत्यक्ष वितरण',
      contactEmailLabel: 'सहायता',
      facebookLabel: 'Facebook',
    },
  },
};
