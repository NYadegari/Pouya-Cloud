import { prisma } from "../../db.js";
import { buildPdpFields } from "./productDetail.js";

/** Catalog seed version label (enrichment is additive; no wipe for PDP fields) */
const SEED_VERSION = "real-brands-pdp-v2";

export const CATEGORY_META = [
  { key: "phones", labelFa: "موبایل" },
  { key: "tablets", labelFa: "تبلت" },
  { key: "laptops", labelFa: "لپ‌تاپ" },
  { key: "wearables", labelFa: "پوشیدنی" },
  { key: "audio", labelFa: "صوتی" },
  { key: "tv", labelFa: "تلویزیون" },
  { key: "home", labelFa: "خانه هوشمند" },
  { key: "accessories", labelFa: "لوازم جانبی" },
];

function imageFor(slug, brand) {
  // Stable, brand-tinted placeholders (no API key). Looks like catalog cards.
  const bg =
    brand === "Apple"
      ? "1a1a1a"
      : brand === "Samsung"
        ? "0b1f3a"
        : brand === "Xiaomi"
          ? "ff6900"
          : "1e293b";
  const label = encodeURIComponent(slug.replace(/-/g, " ").slice(0, 28));
  return `https://placehold.co/640x640/${bg}/ffffff/png?text=${label}&font=roboto`;
}

/**
 * Real-market-style SKUs (approximate IRT/تومان street prices for demo).
 * Mix owned / external and stock for search & commerce tests.
 */
function buildRealCatalog() {
  /** @type {Array<{slug:string,title:string,description:string,price:number,category:string,brand:string,source?:string,inStock?:boolean}>} */
  const raw = [
    // ─── Apple phones ───
    ["iphone-16-pro-max-256", "آیفون ۱۶ پرو مکس ۲۵۶ گیگ", "پرچمدار اپل با صفحه‌نمایش Super Retina و دوربین پرو؛ مناسب عکاسی و استفاده حرفه‌ای.", 128000000, "phones", "Apple"],
    ["iphone-16-pro-128", "آیفون ۱۶ پرو ۱۲۸ گیگ", "تیتانیومی، Action Button و نمایشگر ProMotion ۱۲۰ هرتز.", 105000000, "phones", "Apple"],
    ["iphone-16-128", "آیفون ۱۶ ۱۲۸ گیگ", "سری استاندارد با تراشه A18 و دوربین دوگانه.", 78000000, "phones", "Apple"],
    ["iphone-16-plus-128", "آیفون ۱۶ پلاس ۱۲۸ گیگ", "صفحه‌نمایش بزرگ‌تر برای تماشا و بازی.", 85000000, "phones", "Apple"],
    ["iphone-15-128", "آیفون ۱۵ ۱۲۸ گیگ", "مدل سال قبل با پورت USB-C و Dynamic Island.", 62000000, "phones", "Apple"],
    ["iphone-15-pro-256", "آیفون ۱۵ پرو ۲۵۶ گیگ", "بدنه تیتانیوم، دوربین تله‌فوتو و عملکرد بالا.", 92000000, "phones", "Apple"],
    ["iphone-14-128", "آیفون ۱۴ ۱۲۸ گیگ", "گزینه اقتصادی‌تر اپل برای کارهای روزمره.", 48000000, "phones", "Apple"],
    ["iphone-13-128", "آیفون ۱۳ ۱۲۸ گیگ", "باتری قابل قبول و دوربین دوگانه؛ مناسب دانشجو.", 38000000, "phones", "Apple"],
    ["iphone-se-3-64", "آیفون SE نسل ۳ ۶۴ گیگ", "سایز جمع‌وجور با دکمه Home و Touch ID.", 28000000, "phones", "Apple"],

    // ─── Samsung phones ───
    ["galaxy-s25-ultra-256", "گلکسی S25 اولترا ۲۵۶ گیگ", "پرچمدار سامسونگ با قلم S Pen و زوم اپتیکال پیشرفته.", 95000000, "phones", "Samsung"],
    ["galaxy-s25-plus-256", "گلکسی S25 پلاس ۲۵۶ گیگ", "صفحه‌نمایش Dynamic AMOLED و شارژ سریع.", 78000000, "phones", "Samsung"],
    ["galaxy-s25-128", "گلکسی S25 ۱۲۸ گیگ", "پرچمدار جمع‌وجور سری S با هوش مصنوعی Galaxy AI.", 68000000, "phones", "Samsung"],
    ["galaxy-s24-ultra-256", "گلکسی S24 اولترا ۲۵۶ گیگ", "مدل سال قبل اولترا؛ هنوز قدرتمند برای عکاسی.", 82000000, "phones", "Samsung"],
    ["galaxy-s24-128", "گلکسی S24 ۱۲۸ گیگ", "پرچمدار سبک‌تر با پشتیبانی نرم‌افزاری بلندمدت.", 52000000, "phones", "Samsung"],
    ["galaxy-z-fold6-256", "گلکسی Z فولد ۶ ۲۵۶ گیگ", "گوشی تاشو کتابی برای مولتی‌تسکینگ و کار.", 115000000, "phones", "Samsung"],
    ["galaxy-z-flip6-256", "گلکسی Z فلیپ ۶ ۲۵۶ گیگ", "تاشو صدفی شیک برای عکس سلفی و جیب.", 72000000, "phones", "Samsung"],
    ["galaxy-a56-128", "گلکسی A56 ۱۲۸ گیگ", "میان‌رده محبوب با باتری قوی و صفحه AMOLED.", 24500000, "phones", "Samsung"],
    ["galaxy-a36-128", "گلکسی A36 ۱۲۸ گیگ", "گزینه اقتصادی سامسونگ برای استفاده روزمره.", 16800000, "phones", "Samsung"],
    ["galaxy-a16-128", "گلکسی A16 ۱۲۸ گیگ", "گوشی اقتصادی با دو سیم‌کارت؛ مناسب نوجوان.", 9800000, "phones", "Samsung"],
    ["galaxy-m35-128", "گلکسی M35 ۱۲۸ گیگ", "تمرکز روی باتری و شارژ ماندگار.", 14500000, "phones", "Samsung"],
    ["galaxy-a55-256", "گلکسی A55 ۲۵۶ گیگ", "میان‌رده پرطرفدار با بدنه مقاوم و دوربین خوب.", 27500000, "phones", "Samsung"],

    // ─── Xiaomi phones ───
    ["xiaomi-15-ultra-512", "شیائومی ۱۵ اولترا ۵۱۲ گیگ", "همکاری با Leica؛ دوربین حرفه‌ای و شارژ بسیار سریع.", 72000000, "phones", "Xiaomi"],
    ["xiaomi-15-256", "شیائومی ۱۵ ۲۵۶ گیگ", "پرچمدار سبک با نمایشگر باکیفیت و اسنپدراگون.", 48000000, "phones", "Xiaomi"],
    ["xiaomi-14t-pro-256", "شیائومی ۱۴T پرو ۲۵۶ گیگ", "عملکرد بالا و دوربین Leica در رده قیمتی منطقی‌تر.", 38500000, "phones", "Xiaomi"],
    ["xiaomi-14t-256", "شیائومی ۱۴T ۲۵۶ گیگ", "میان‌رده قدرتمند برای بازی و عکاسی.", 28500000, "phones", "Xiaomi"],
    ["redmi-note-14-pro-256", "ردمی نوت ۱۴ پرو ۲۵۶ گیگ", "محبوب بازار؛ باتری بزرگ و شارژ سریع.", 16500000, "phones", "Xiaomi"],
    ["redmi-note-14-128", "ردمی نوت ۱۴ ۱۲۸ گیگ", "اقتصادی خوش‌قیمت برای دانشجو و استفاده روزمره.", 11200000, "phones", "Xiaomi"],
    ["redmi-13c-128", "ردمی ۱۳C ۱۲۸ گیگ", "گوشی خیلی اقتصادی با باتری ماندگار.", 6500000, "phones", "Xiaomi"],
    ["poco-x7-pro-256", "پوکو X7 پرو ۲۵۶ گیگ", "تمرکز روی گیمینگ و عملکرد خام؛ ارزش خرید بالا.", 19800000, "phones", "Xiaomi"],
    ["poco-f6-256", "پوکو F6 ۲۵۶ گیگ", "پرچمدارکشی پوکو برای بازی سنگین.", 24500000, "phones", "Xiaomi"],
    ["poco-m6-pro-128", "پوکو M6 پرو ۱۲۸ گیگ", "بودجه‌ای با صفحه AMOLED و رفرش بالا.", 8900000, "phones", "Xiaomi"],
    ["xiaomi-13t-256", "شیائومی ۱۳T ۲۵۶ گیگ", "مدل قبلی هنوز قوی برای فیلم‌برداری.", 22000000, "phones", "Xiaomi"],
    ["redmi-turbo-4-256", "ردمی توربو ۴ ۲۵۶ گیگ", "عملکرد بالا در رده میان‌قیمت.", 17500000, "phones", "Xiaomi"],

    // ─── Tablets ───
    ["ipad-pro-11-m4-256", "آیپد پرو ۱۱ اینچ M4 ۲۵۶ گیگ", "تبلت حرفه‌ای اپل برای طراحی، تدوین و دانشجو.", 72000000, "tablets", "Apple"],
    ["ipad-air-11-m2-128", "آیپد ایر ۱۱ اینچ M2 ۱۲۸ گیگ", "سبک و قدرتمند؛ مناسب کلاس و نوت‌برداری.", 42000000, "tablets", "Apple"],
    ["ipad-10-64", "آیپد نسل ۱۰ ۶۴ گیگ", "تبلت دانشجویی خوش‌قیمت با USB-C.", 28000000, "tablets", "Apple"],
    ["ipad-mini-6-64", "آیپد مینی ۶ ۶۴ گیگ", "جمع‌وجور برای مطالعه و سفر.", 32000000, "tablets", "Apple"],
    ["galaxy-tab-s10-ultra", "گلکسی تب S10 اولترا", "تبلت بزرگ سامسونگ با S Pen و مولتی‌تسک.", 58000000, "tablets", "Samsung"],
    ["galaxy-tab-s9-fe-128", "گلکسی تب S9 FE ۱۲۸ گیگ", "تبلت دانشجویی با قلم؛ ارزش خرید خوب.", 24500000, "tablets", "Samsung"],
    ["galaxy-tab-a9-plus-64", "گلکسی تب A9 پلاس ۶۴ گیگ", "اقتصادی برای وب و تماشای فیلم.", 12500000, "tablets", "Samsung"],
    ["xiaomi-pad-7-256", "شیائومی پد ۷ ۲۵۶ گیگ", "تبلت اندرویدی قدرتمند با بلندگوهای باکیفیت.", 18500000, "tablets", "Xiaomi"],
    ["xiaomi-pad-6-128", "شیائومی پد ۶ ۱۲۸ گیگ", "مناسب دانشجو برای نوت و مدیا.", 14500000, "tablets", "Xiaomi"],
    ["redmi-pad-pro-128", "ردمی پد پرو ۱۲۸ گیگ", "صفحه‌نمایش بزرگ و باتری قوی با قیمت مناسب.", 11800000, "tablets", "Xiaomi"],

    // ─── Laptops ───
    ["macbook-air-13-m3-256", "مک‌بوک ایر ۱۳ M3 ۲۵۶ گیگ", "لپ‌تاپ دانشجویی سبک اپل؛ باتری طولانی و بی‌صدا.", 78000000, "laptops", "Apple"],
    ["macbook-air-15-m3-256", "مک‌بوک ایر ۱۵ M3 ۲۵۶ گیگ", "صفحه‌نمایش بزرگ‌تر برای کار و دانشگاه.", 92000000, "laptops", "Apple"],
    ["macbook-pro-14-m4-512", "مک‌بوک پرو ۱۴ M4 ۵۱۲ گیگ", "برای برنامه‌نویسی، تدوین و کارهای سنگین.", 145000000, "laptops", "Apple"],
    ["macbook-pro-16-m4-pro", "مک‌بوک پرو ۱۶ M4 پرو", "ورک‌استیشن پرتابل با خنک‌کنندگی قوی.", 195000000, "laptops", "Apple"],
    ["macbook-air-13-m2-256", "مک‌بوک ایر ۱۳ M2 ۲۵۶ گیگ", "نسخه اقتصادی‌تر مک‌بوک ایر برای دانشجو.", 62000000, "laptops", "Apple"],
    ["galaxy-book4-pro-14", "گلکسی بوک ۴ پرو ۱۴", "لپ‌تاپ اولد سامسونگ؛ سبک و مناسب اداری.", 72000000, "laptops", "Samsung"],
    ["galaxy-book4-360", "گلکسی بوک ۴ ۳۶۰", "۲ در ۱ لمسی با قلم؛ مناسب کلاس و طراحی.", 68000000, "laptops", "Samsung"],
    ["galaxy-book3-pro-16", "گلکسی بوک ۳ پرو ۱۶", "صفحه‌نمایش بزرگ AMOLED برای تولید محتوا.", 85000000, "laptops", "Samsung"],
    ["xiaomi-notebook-pro-14", "شیائومی نوت‌بوک پرو ۱۴", "لپ‌تاپ دانشجویی با صفحه‌نمایش شارپ و کیبورد راحت.", 38500000, "laptops", "Xiaomi"],
    ["redmi-book-14-2024", "ردمی بوک ۱۴ ۲۰۲۴", "لپ‌تاپ اقتصادی برای دانشگاه و کارهای روزمره.", 28500000, "laptops", "Xiaomi"],
    ["xiaomi-notebook-air-13", "شیائومی نوت‌بوک ایر ۱۳", "سبک و قابل‌حمل؛ مناسب دانشجو با بودجه محدود.", 24500000, "laptops", "Xiaomi"],

    // ─── Wearables ───
    ["apple-watch-series-10-42", "اپل واچ سری ۱۰ ۴۲ میلی‌متر", "ساعت هوشمند اپل با مانیتور سلامت و Always-On.", 28500000, "wearables", "Apple"],
    ["apple-watch-ultra-2", "اپل واچ اولترا ۲", "مقاوم برای ورزش و کوهنوردی با GPS دقیق.", 52000000, "wearables", "Apple"],
    ["apple-watch-se-2-40", "اپل واچ SE نسل ۲ ۴۰ میلی‌متر", "نسخه اقتصادی‌تر اپل واچ برای روزمره.", 16500000, "wearables", "Apple"],
    ["galaxy-watch7-44", "گلکسی واچ ۷ ۴۴ میلی‌متر", "ساعت سامسونگ با Galaxy AI و سنسورهای سلامت.", 14500000, "wearables", "Samsung"],
    ["galaxy-watch-ultra", "گلکسی واچ اولترا", "مدل مقاوم با باتری قوی برای ماجراجویی.", 28500000, "wearables", "Samsung"],
    ["galaxy-watch-fe-40", "گلکسی واچ FE ۴۰ میلی‌متر", "ساعت خوش‌قیمت سامسونگ با امکانات کامل.", 9800000, "wearables", "Samsung"],
    ["galaxy-fit3", "گلکسی فیت ۳", "بند تناسب‌اندام سبک با صفحه مستطیلی.", 3200000, "wearables", "Samsung"],
    ["xiaomi-watch-2-pro", "شیائومی واچ ۲ پرو", "ساعت Wear OS با تماس و اپ‌های گوگل.", 8500000, "wearables", "Xiaomi"],
    ["redmi-watch-4", "ردمی واچ ۴", "ساعت اقتصادی با مانیتور خواب و ورزش.", 2800000, "wearables", "Xiaomi"],
    ["xiaomi-smart-band-9", "شیائومی اسمارت بند ۹", "مچ‌بند محبوب؛ سبک و باتری‌دار.", 1450000, "wearables", "Xiaomi"],
    ["xiaomi-smart-band-8-pro", "شیائومی اسمارت بند ۸ پرو", "صفحه‌نمایش بزرگ‌تر برای اعلان و ورزش.", 2100000, "wearables", "Xiaomi"],

    // ─── Audio ───
    ["airpods-pro-2-usb-c", "ایرپادز پرو ۲ USB-C", "نویزکنسلینگ فعال اپل؛ مناسب سفر و کار.", 14500000, "audio", "Apple"],
    ["airpods-4-anc", "ایرپادز ۴ با نویزکنسلینگ", "مدل بازطراحی‌شده با ANC و صدای فضایی.", 11800000, "audio", "Apple"],
    ["airpods-4", "ایرپادز ۴", "ایرفون بی‌سیم استاندارد اپل بدون ANC.", 8900000, "audio", "Apple"],
    ["airpods-max", "ایرپادز مکس", "هدفون روی‌گوش پرمیوم با صدای فضایی.", 38000000, "audio", "Apple"],
    ["homepod-mini", "هوم‌پاد مینی", "اسپیکر هوشمند اپل با Siri.", 7200000, "audio", "Apple"],
    ["galaxy-buds3-pro", "گلکسی بادز ۳ پرو", "ایرفون پرچمدار سامسونگ با ANC و صدای Hi-Fi.", 9800000, "audio", "Samsung"],
    ["galaxy-buds3", "گلکسی بادز ۳", "ایرفون بی‌سیم با طراحی ساقه‌دار و اتصال پایدار.", 6500000, "audio", "Samsung"],
    ["galaxy-buds-fe", "گلکسی بادز FE", "نسخه اقتصادی بادز با نویزکنسلینگ.", 4200000, "audio", "Samsung"],
    ["samsung-hw-q990d", "ساندبار سامسونگ HW-Q990D", "ساندبار سینمایی با ساب‌ووفر و اتموس.", 45000000, "audio", "Samsung"],
    ["xiaomi-buds-5-pro", "شیائومی بادز ۵ پرو", "ANC قوی و صدای Hi-Res؛ ارزش خرید بالا.", 4800000, "audio", "Xiaomi"],
    ["redmi-buds-6-pro", "ردمی بادز ۶ پرو", "ایرفون اقتصادی با نویزکنسلینگ قابل قبول.", 2900000, "audio", "Xiaomi"],
    ["redmi-buds-5", "ردمی بادز ۵", "گزینه ارزان برای ورزش و روزمره.", 1650000, "audio", "Xiaomi"],
    ["xiaomi-soundbar-3-1", "ساوندبار شیائومی ۳٫۱ کانال", "تقویت صدای تلویزیون با ساب‌ووفر بی‌سیم.", 8500000, "audio", "Xiaomi"],
    ["xiaomi-compact-bluetooth-speaker", "اسپیکر بلوتوث شیائومی کامپکت", "اسپیکر پرتابل ضدآب برای سفر.", 1200000, "audio", "Xiaomi"],

    // ─── TV ───
    ["samsung-qn90d-65", "تلویزیون سامسونگ QN90D ۶۵ اینچ", "Neo QLED 4K با روشنایی بالا و گیمینگ ۱۴۴ هرتز.", 95000000, "tv", "Samsung"],
    ["samsung-au8000-55", "تلویزیون سامسونگ AU8000 ۵۵ اینچ", "کریستال UHD اقتصادی برای سالن.", 32000000, "tv", "Samsung"],
    ["samsung-s90d-55", "تلویزیون سامسونگ S90D ۵۵ اینچ", "OLED سینمایی با کنتراست بی‌نهایت.", 78000000, "tv", "Samsung"],
    ["samsung-the-frame-55", "تلویزیون The Frame ۵۵ اینچ", "حالت قاب هنری؛ دکور و تماشا در یک دستگاه.", 62000000, "tv", "Samsung"],
    ["xiaomi-tv-a-pro-65", "تلویزیون شیائومی A Pro ۶۵ اینچ", "۴K با Google TV و قیمت رقابتی.", 28500000, "tv", "Xiaomi"],
    ["xiaomi-tv-s-mini-led-55", "تلویزیون شیائومی S Mini-LED ۵۵", "روشنی بالا و مناسب گیمینگ.", 42000000, "tv", "Xiaomi"],
    ["redmi-smart-tv-x-55", "ردمی اسمارت تی‌وی X ۵۵ اینچ", "تلویزیون اقتصادی هوشمند برای آپارتمان.", 18500000, "tv", "Xiaomi"],

    // ─── Home ───
    ["xiaomi-robot-vacuum-s20", "جارو رباتیک شیائومی S20", "نقشه‌برداری هوشمند و مکش قوی برای خانه.", 12500000, "home", "Xiaomi"],
    ["xiaomi-robot-vacuum-x20", "جارو رباتیک شیائومی X20+", "ایستگاه تخلیه خودکار؛ مناسب خانواده.", 24500000, "home", "Xiaomi"],
    ["xiaomi-air-purifier-4", "تصفیه هوای شیائومی ۴", "فیلتر HEPA برای آلرژی و گردوغبار.", 6500000, "home", "Xiaomi"],
    ["xiaomi-smart-air-fryer-6l", "هواپز هوشمند شیائومی ۶ لیتری", "پخت کم‌روغن با کنترل از اپ.", 4800000, "home", "Xiaomi"],
    ["xiaomi-smart-bulb-2", "لامپ هوشمند شیائومی ۲", "تنظیم رنگ و روشنایی از گوشی.", 450000, "home", "Xiaomi"],
    ["xiaomi-mi-camera-2k", "دوربین امنیتی شیائومی ۲K", "نظارت خانگی با دید در شب.", 1850000, "home", "Xiaomi"],
    ["samsung-jet-bot-ai", "جارو رباتیک سامسونگ Jet Bot AI+", "شناسایی مانع با هوش مصنوعی و نقشه دقیق.", 42000000, "home", "Samsung"],
    ["samsung-air-purifier-cube", "تصفیه هوای سامسونگ Cube", "طراحی مکعبی کم‌جا با فیلتر چندلایه.", 18500000, "home", "Samsung"],
    ["apple-homepod-2", "هوم‌پاد نسل ۲", "اسپیکر هوشمند اتاق با صدای فراگیر و Siri.", 18500000, "home", "Apple"],

    // ─── Accessories ───
    ["apple-magsafe-charger", "شارژر مگ‌سیف اپل", "شارژ بی‌سیم مغناطیسی برای آیفون.", 3200000, "accessories", "Apple"],
    ["apple-20w-usb-c", "آداپتور ۲۰ وات USB-C اپل", "شارژ سریع رسمی برای آیفون و ایرپادز.", 1450000, "accessories", "Apple"],
    ["apple-usb-c-cable-1m", "کابل USB-C به لایتنینگ ۱ متر", "کابل رسمی اپل برای مدل‌های لایتنینگ.", 980000, "accessories", "Apple"],
    ["apple-usb-c-cable-2m", "کابل USB-C به USB-C ۲ متر", "مناسب مک‌بوک و آیپد.", 1250000, "accessories", "Apple"],
    ["apple-magsafe-battery", "پاور بانک مگ‌سیف اپل", "شارژ همراه مغناطیسی برای آیفون.", 6800000, "accessories", "Apple"],
    ["apple-pencil-pro", "اپل پنسیل پرو", "قلم حرفه‌ای برای آیپد پرو و ایر.", 8500000, "accessories", "Apple"],
    ["apple-magic-keyboard-ipad", "مجیک کیبورد آیپد", "کیبورد و ترک‌پد برای آیپد پرو/ایر.", 18500000, "accessories", "Apple"],
    ["apple-silicone-case-16", "کیس سیلیکونی آیفون ۱۶", "محافظ رسمی نرم اپل.", 3200000, "accessories", "Apple"],
    ["samsung-25w-charger", "شارژر ۲۵ وات سامسونگ", "آداپتور سریع رسمی گلکسی.", 980000, "accessories", "Samsung"],
    ["samsung-45w-charger", "شارژر ۴۵ وات سامسونگ", "شارژ فوق‌سریع برای سری S و تب.", 1850000, "accessories", "Samsung"],
    ["samsung-s-pen-pro", "قلم S Pen پرو", "قلم حرفه‌ای برای اولترا و تب.", 4200000, "accessories", "Samsung"],
    ["samsung-smart-tag2", "اسمارت تگ ۲ سامسونگ", "ردیاب اشیاء با شبکه SmartThings Find.", 2100000, "accessories", "Samsung"],
    ["samsung-clear-case-s25", "گارد شفاف گلکسی S25", "محافظ ضدضربه شفاف رسمی.", 1450000, "accessories", "Samsung"],
    ["samsung-wireless-charger-trio", "شارژر بی‌سیم سه‌گانه سامسونگ", "شارژ همزمان گوشی، ساعت و بادز.", 5800000, "accessories", "Samsung"],
    ["xiaomi-20000-powerbank-pd", "پاوربانک ۲۰۰۰۰ شیائومی PD", "شارژ سریع همراه با خروجی USB-C.", 1850000, "accessories", "Xiaomi"],
    ["xiaomi-10000-powerbank", "پاوربانک ۱۰۰۰۰ شیائومی", "سبک و مناسب کیف روزمره.", 980000, "accessories", "Xiaomi"],
    ["xiaomi-67w-charger", "شارژر ۶۷ وات شیائومی", "آداپتور سریع برای گوشی‌های شیائومی/ردمی.", 850000, "accessories", "Xiaomi"],
    ["xiaomi-120w-charger", "شارژر ۱۲۰ وات شیائومی", "شارژ بسیار سریع پرچمداران شیائومی.", 1450000, "accessories", "Xiaomi"],
    ["redmi-33w-charger", "شارژر ۳۳ وات ردمی", "اقتصادی و سازگار با بسیاری از مدل‌ها.", 450000, "accessories", "Xiaomi"],
    ["xiaomi-usb-c-cable-braided", "کابل Type-C بافته شیائومی", "۱ متر مقاوم و مناسب شارژ سریع.", 280000, "accessories", "Xiaomi"],
    ["xiaomi-mi-car-charger", "شارژر فندکی شیائومی", "دو پورت برای ماشین.", 520000, "accessories", "Xiaomi"],
    ["airtag-4pack", "ایرتگ اپل ۴ تایی", "ردیابی کلید و کیف با شبکه Find My.", 7800000, "accessories", "Apple"],
    ["apple-magsafe-wallet", "کیف پول مگ‌سیف اپل", "جای کارت مغناطیسی پشت آیفون.", 4500000, "accessories", "Apple"],

    // Extra storage / mid variants to enrich search (~ fill to ~150+)
    ["iphone-16-pro-max-512", "آیفون ۱۶ پرو مکس ۵۱۲ گیگ", "ظرفیت بالاتر برای فیلم ۴K و سفر.", 148000000, "phones", "Apple"],
    ["iphone-15-plus-128", "آیفون ۱۵ پلاس ۱۲۸ گیگ", "صفحه‌نمایش بزرگ‌تر سری ۱۵.", 68000000, "phones", "Apple"],
    ["galaxy-s23-128", "گلکسی S23 ۱۲۸ گیگ", "پرچمدار جمع‌وجور نسل قبل؛ قیمت منطقی‌تر.", 42000000, "phones", "Samsung"],
    ["galaxy-a25-128", "گلکسی A25 ۱۲۸ گیگ", "میان‌رده اقتصادی با صفحه روان.", 12800000, "phones", "Samsung"],
    ["redmi-note-13-pro-plus", "ردمی نوت ۱۳ پرو پلاس", "شارژ ۱۲۰ وات و دوربین ۲۰۰ مگاپیکسلی.", 19800000, "phones", "Xiaomi"],
    ["redmi-12-128", "ردمی ۱۲ ۱۲۸ گیگ", "گوشی خیلی مقرون‌به‌صرفه برای تماس و شبکه اجتماعی.", 7200000, "phones", "Xiaomi"],
    ["poco-c75-128", "پوکو C75 ۱۲۸ گیگ", "اقتصادی پوکو با باتری بزرگ.", 6800000, "phones", "Xiaomi"],
    ["ipad-pro-13-m4-256", "آیپد پرو ۱۳ اینچ M4 ۲۵۶ گیگ", "بزرگ‌ترین آیپد پرو برای طراحی و تدوین.", 98000000, "tablets", "Apple"],
    ["galaxy-tab-s10-plus", "گلکسی تب S10 پلاس", "تبلت پرچمدار با قلم و صفحه بزرگ.", 48000000, "tablets", "Samsung"],
    ["macbook-pro-14-m3-512", "مک‌بوک پرو ۱۴ M3 ۵۱۲ گیگ", "نسل قبل پرو؛ هنوز عالی برای توسعه نرم‌افزار.", 118000000, "laptops", "Apple"],
    ["galaxy-book4-edge", "گلکسی بوک ۴ اج", "لپ‌تاپ Copilot+ با پردازنده اسنپدراگون.", 75000000, "laptops", "Samsung"],
    ["xiaomi-notebook-pro-16", "شیائومی نوت‌بوک پرو ۱۶", "صفحه‌نمایش بزرگ برای کار و ادیت.", 45500000, "laptops", "Xiaomi"],
    ["apple-watch-series-9-45", "اپل واچ سری ۹ ۴۵ میلی‌متر", "مدل سال قبل با ژست دابل‌تپ.", 24500000, "wearables", "Apple"],
    ["galaxy-watch6-classic", "گلکسی واچ ۶ کلاسیک", "قاب چرخان فیزیکی؛ ظاهر کلاسیک.", 12500000, "wearables", "Samsung"],
    ["airpods-pro-1", "ایرپادز پرو نسل ۱", "نسخه قبلی پرو؛ قیمت مناسب‌تر با ANC.", 8500000, "audio", "Apple"],
    ["galaxy-buds2-pro", "گلکسی بادز ۲ پرو", "ایرفون نسل قبل پرچمدار سامسونگ.", 5500000, "audio", "Samsung"],
    ["samsung-q60d-50", "تلویزیون سامسونگ Q60D ۵۰ اینچ", "QLED میان‌رده برای اتاق نشیمن.", 38000000, "tv", "Samsung"],
    ["xiaomi-tv-q2-55", "تلویزیون شیائومی Q2 ۵۵ اینچ", "QLED با قیمت رقابتی.", 26500000, "tv", "Xiaomi"],
    ["xiaomi-humidifier-2", "بخارساز شیائومی ۲", "رطوبت‌ساز بی‌صدا برای اتاق خواب.", 2100000, "home", "Xiaomi"],
    ["xiaomi-electric-kettle", "کتری برقی شیائومی", "جوش سریع با کنترل دما.", 1650000, "home", "Xiaomi"],
    ["samsung-25w-cable-set", "ست کابل و شارژر ۲۵ وات سامسونگ", "پک رسمی برای گلکسی.", 1450000, "accessories", "Samsung"],
    ["xiaomi-mi-wireless-mouse", "ماوس بی‌سیم شیائومی", "ارگونومیک و کم‌صدا برای لپ‌تاپ.", 650000, "accessories", "Xiaomi"],
    ["xiaomi-keyboard-mouse-set", "ست کیبورد و ماوس شیائومی", "مناسب میز کار خانگی و دانشجو.", 1850000, "accessories", "Xiaomi"],
    ["apple-studio-display", "استودیو دیسپلی اپل", "مانیتور ۵K برای مک؛ کار حرفه‌ای.", 125000000, "accessories", "Apple"],
    ["samsung-odyssey-g5-27", "مانیتور گیمینگ Odyssey G5 ۲۷", "۱۴۴ هرتز منحنی برای بازی.", 14500000, "accessories", "Samsung"],
    ["xiaomi-monitor-a27i", "مانیتور شیائومی A27i", "۲۷ اینچ IPS برای کار و دانشگاه.", 6800000, "accessories", "Xiaomi"],
  ];

  return raw.map((row, idx) => {
    const [slug, title, description, price, category, brand] = row;
    // ~82% owned, ~15% OOS, rest external offers
    const source = idx % 6 === 0 ? "external" : "owned";
    const inStock = idx % 9 !== 0;
    const base = {
      slug,
      title,
      description: `${description} برند ${brand}.`,
      price,
      currency: "IRT",
      inStock,
      imageUrl: imageFor(slug, brand),
      source,
      category,
      brand,
    };
    return { ...base, ...buildPdpFields(base) };
  });
}

function asExternalOffer(p) {
  return {
    source: "seed",
    externalId: p.slug,
    slug: p.slug,
    title: p.title,
    subtitle: p.subtitle || "",
    description: p.description || "",
    price: p.price,
    currency: p.currency || "IRT",
    inStock: p.inStock !== false,
    imageUrl: p.imageUrl || null,
    images: p.images || "[]",
    category: p.category || null,
    brand: p.brand || null,
  };
}

/** Move catalog rows flagged source=external into the external offers DB. */
async function relocateExternalCatalogRows() {
  const rows = await prisma.product.findMany({
    where: { source: "external" },
  });
  for (const p of rows) {
    const data = asExternalOffer(p);
    const existing = data.slug
      ? await prisma.externalOffer.findUnique({ where: { slug: data.slug } })
      : null;
    if (existing) {
      await prisma.externalOffer.update({
        where: { id: existing.id },
        data: { title: data.title, price: data.price },
      });
    } else {
      await prisma.externalOffer.create({ data });
    }
    await prisma.product.delete({ where: { id: p.id } });
  }
  return rows.length;
}

/**
 * Wipe + insert real brand catalog when Apple/Samsung/Xiaomi mix is missing.
 * Owned SKUs → catalog DB. Demo marketplace rows → external DB.
 */
export async function ensureCatalogSeed() {
  const data = buildRealCatalog();
  const internal = data.filter((p) => p.source !== "external");
  const external = data.filter((p) => p.source === "external");

  const appleCount = await prisma.product.count({ where: { brand: "Apple" } });
  const samsungCount = await prisma.product.count({
    where: { brand: "Samsung" },
  });
  const xiaomiCount = await prisma.product.count({ where: { brand: "Xiaomi" } });
  const total = await prisma.product.count();
  const offerCount = await prisma.externalOffer.count();

  const looksLikeRealBrands =
    appleCount >= 15 && samsungCount >= 15 && xiaomiCount >= 15;

  // Never wipe a catalog that already looks like the real brand mix,
  // even if a few SKUs are missing after a DB split.
  if (looksLikeRealBrands || total >= internal.length) {
    const moved = await relocateExternalCatalogRows();
    const { ensureProductPdpFields } = await import("./productDetail.js");
    const enrich = await ensureProductPdpFields(prisma);
    return {
      seeded: false,
      count: await prisma.product.count(),
      version: SEED_VERSION,
      pdpEnriched: enrich.updated,
      relocatedExternal: moved,
    };
  }

  await prisma.product.deleteMany();
  await prisma.product.createMany({
    data: internal.map((p) => ({ ...p, source: "owned" })),
  });
  if (offerCount === 0 && external.length) {
    await prisma.externalOffer.createMany({
      data: external.map(asExternalOffer),
    });
  }
  return {
    seeded: true,
    count: internal.length,
    external: offerCount === 0 ? external.length : offerCount,
    version: SEED_VERSION,
  };
}
