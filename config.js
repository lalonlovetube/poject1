/**
 * Phase 1B: Website defaults & configuration (window.INFO + safe image paths)
 * Hide placeholder values (XXXX, yourusername, yourpage, yourmail@example.com).
 * Real contact/payment numbers are loaded from settings (StoreData) when published.
 */
window.INFO = window.INFO || {
  about: {
    title: 'আমাদের সম্পর্কে (About Us)',
    body: 'আমরা বাংলাদেশের একটি বিশ্বস্ত অনলাইন গেমিং টপ-আপ প্ল্যাটফর্ম। দ্রুত ডেলিভারি এবং নিরাপদ পেমেন্টের মাধ্যমে আমরা বিভিন্ন জনপ্রিয় গেমের টপ-আপ সার্ভিস দিয়ে থাকি।'
  },
  terms: {
    title: 'শর্তাবলী (Terms & Conditions)',
    body: 'অর্ডার করার আগে অবশ্যই আপনার Player UID / Game ID ভালোভাবে যাচাই করে নিন। ভুল UID দেওয়ার কারণে টপ-আপ অন্য অ্যাকাউন্টে চলে গেলে কর্তৃপক্ষ দায়ী থাকবে না।'
  },
  privacy: {
    title: 'গোপনীয়তা নীতি (Privacy Policy)',
    body: 'আপনার নাম, ফোন নম্বর, ইমেইল ও অর্ডার সংক্রান্ত তথ্য শুধুমাত্র অর্ডার প্রসেস ও সাপোর্টের কাজে ব্যবহৃত হয়। আমরা কোনো তৃতীয় পক্ষের সাথে আপনার ব্যক্তিগত তথ্য শেয়ার করি না।'
  },
  refund: {
    title: 'রিফান্ড নীতি (Refund Policy)',
    body: 'যদি আমাদের পক্ষ থেকে কোনো অর্ডার সম্পন্ন না হয় বা স্টক শেষ হয়ে যায়, তবে ২৪ ঘণ্টার মধ্যে আপনার পেমেন্ট মেথডে সম্পূর্ণ টাকা রিফান্ড করা হবে।'
  }
};

window.CONFIG = window.CONFIG || {
  logo: 'images/brand/logo.png',
  banners: [
    'images/banners/banner-1.jpg',
    'images/banners/banner-2.jpg'
  ],
  gameImagePath: function(slug) {
    return 'images/games/' + slug + '.png';
  },
  isPlaceholder: function(val) {
    if (!val) return true;
    return /(XXXX|yourusername|yourpage|yourmail@example\.com)/i.test(String(val));
  }
};
