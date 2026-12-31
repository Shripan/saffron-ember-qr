/**
 * TableQR — Multi-Language UI Dictionary (#6)
 * Supports English (en), Hindi (hi), and Bengali (bn).
 */
(function (global) {
  'use strict';

  const LANG_KEY = 'tableqr_lang_v1';

  const DICT = {
    en: {
      dineIn: 'Dine-In',
      selectTable: 'Seated at a table? Select your table number (or scan the QR on your table):',
      qrConnected: 'QR Connected',
      orderingFor: 'Ordering for',
      goesTo: 'Every dish you add goes straight to',
      callWaiter: 'Call Waiter',
      requestWater: 'Request Water',
      requestBill: 'Request Bill',
      myBill: 'My Bill',
      rateMeal: 'Rate Meal',
      signatures: 'House Signatures',
      chefsSelection: "Chef's Selection",
      searchPlaceholder: 'Search dishes, ingredients...',
      add: '+ Add',
      parcel: 'Parcel',
      soldOut: 'Sold Out',
      tray: 'Tray',
      order: 'Order',
      staffLogin: 'Staff Login',
      settings: 'Settings',
      viewOrder: 'View Order',
      yourOrder: 'Your Order',
      sendOrder: 'Send Order to Kitchen',
      emptyTray: 'Your tray is empty. Tap + Add on any dish to begin.',
      ordersPaused: 'Orders Paused',
      placed: 'Placed',
      preparing: 'Preparing',
      ready: 'Ready',
      served: 'Served',
      all: 'All',
      veg: 'Veg',
      spicy: 'Spicy',
      chefs: "Chef's",
      half: 'Half',
      full: 'Full',
      bestseller: 'Bestseller',
      cat: { All: 'All', Starters: 'Starters', Pizza: 'Pizza', Mains: 'Mains', Drinks: 'Drinks', Desserts: 'Desserts' }
    },
    hi: {
      dineIn: 'डाइन-इन',
      selectTable: 'अपनी टेबल चुनें (या टेबल पर लगा QR स्कैन करें):',
      qrConnected: 'QR कनेक्टेड',
      orderingFor: 'ऑर्डर टेबल:',
      goesTo: 'आपके सभी डिश सीधे जाएँगे:',
      callWaiter: 'वेटर बुलाएँ',
      requestWater: 'पानी मँगाएँ',
      requestBill: 'बिल मँगाएँ',
      myBill: 'मेरा बिल',
      rateMeal: 'रेटिंग दें',
      signatures: 'खास डिश',
      chefsSelection: 'शेफ़ की पसंद',
      searchPlaceholder: 'डिश खोजें...',
      add: '+ जोड़ें',
      parcel: 'पार्सल',
      soldOut: 'ख़त्म',
      tray: 'ट्रे',
      order: 'ऑर्डर',
      staffLogin: 'स्टाफ़ लॉगिन',
      settings: 'सेटिंग्स',
      viewOrder: 'ऑर्डर देखें',
      yourOrder: 'आपका ऑर्डर',
      sendOrder: 'किचन में ऑर्डर भेजें',
      emptyTray: 'आपकी ट्रे खाली है। शुरू करने के लिए किसी भी डिश पर + जोड़ें दबाएँ।',
      ordersPaused: 'ऑर्डर अभी बंद हैं',
      placed: 'प्राप्त',
      preparing: 'बन रहा है',
      ready: 'तैयार है',
      served: 'परोसा गया',
      all: 'सभी',
      veg: 'वेज',
      spicy: 'तीखा',
      chefs: 'स्पेशल',
      half: 'हाफ़',
      full: 'फुल',
      bestseller: 'लोकप्रिय',
      cat: {
        All: 'सभी',
        Starters: 'स्टार्टर्स',
        'Grill & Tandoor': 'ग्रिल और तंदूर',
        Pizza: 'पिज़्ज़ा',
        Mains: 'मुख्य व्यंजन',
        'Breads & Rice': 'रोटी और चावल',
        'Soups & Salads': 'सूप और सलाद',
        'Chinese & Indo-Chinese': 'चाइनीज़',
        'Rolls & Burgers': 'रोल और बर्गर',
        'Sides & Accompaniments': 'साइड्स',
        Drinks: 'पेय',
        Desserts: 'मिठाई'
      }
    },
    bn: {
      dineIn: 'ডাইন-ইন',
      selectTable: 'আপনার টেবিল বেছে নিন (অথবা টেবিলের QR স্ক্যান করুন):',
      qrConnected: 'QR সংযুক্ত',
      orderingFor: 'অর্ডার টেবিল:',
      goesTo: 'আপনার সব খাবার সরাসরি যাবে:',
      callWaiter: 'ওয়েটার ডাকুন',
      requestWater: 'জল আনুন',
      requestBill: 'বিল চান',
      myBill: 'আমার বিল',
      rateMeal: 'রেটিং দিন',
      signatures: 'বিশেষ পদ',
      chefsSelection: 'শেফের পছন্দ',
      searchPlaceholder: 'খাবার খুঁজুন...',
      add: '+ যোগ',
      parcel: 'পার্সেল',
      soldOut: 'শেষ',
      tray: 'ট্রে',
      order: 'অর্ডার',
      staffLogin: 'স্টাফ লগইন',
      settings: 'সেটিংস',
      viewOrder: 'অর্ডার দেখুন',
      yourOrder: 'আপনার অর্ডার',
      sendOrder: 'রান্নাঘরে অর্ডার পাঠান',
      emptyTray: 'আপনার ট্রে খালি। শুরু করতে যেকোনো খাবারে + যোগ চাপুন।',
      ordersPaused: 'অর্ডার এখন বন্ধ',
      placed: 'গৃহীত',
      preparing: 'তৈরি হচ্ছে',
      ready: 'প্রস্তুত',
      served: 'পরিবেশিত',
      all: 'সব',
      veg: 'নিরামিষ',
      spicy: 'ঝাল',
      chefs: 'স্পেশাল',
      half: 'হাফ',
      full: 'ফুল',
      bestseller: 'জনপ্রিয়',
      cat: {
        All: 'সব',
        Starters: 'স্টার্টার্স',
        'Grill & Tandoor': 'গ্রিল ও তন্দুর',
        Pizza: 'পিৎজা',
        Mains: 'মূল খাবার',
        'Breads & Rice': 'রুটি ও ভাত',
        'Soups & Salads': 'স্যুপ ও সালাদ',
        'Chinese & Indo-Chinese': 'চাইনিজ',
        'Rolls & Burgers': 'রোল ও বার্গার',
        'Sides & Accompaniments': 'সাইডস',
        Drinks: 'পানীয়',
        Desserts: 'মিষ্টি'
      }
    }
  };

  let current = 'en';
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && DICT[saved]) current = saved;
  } catch (_) {}

  const I18N = {
    getLang: () => current,
    setLang(code) {
      if (!DICT[code]) return;
      current = code;
      try { localStorage.setItem(LANG_KEY, code); } catch (_) {}
      if (global.App && global.App.render) global.App.render();
    },
    t(key) {
      return DICT[current]?.[key] ?? DICT.en[key] ?? key;
    },
    cat(name) {
      return DICT[current]?.cat?.[name] ?? name;
    }
  };

  global.I18N = I18N;
})(window);
