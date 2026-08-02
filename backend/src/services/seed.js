import { prisma } from "../db.js";

const SEED = [
  {
    slug: "wireless-earbuds-pro",
    title: "هدفون بی‌سیم پرو",
    description: "هدفون بلوتوث با نویزکنسلینگ فعال — موجودی خودی پویا کلود.",
    price: 2890000,
    inStock: true,
    source: "owned",
    category: "audio",
    brand: "PouyaAudio",
  },
  {
    slug: "usb-c-hub-7in1",
    title: "هاب USB-C هفت پورت",
    description: "هاب آلومینیومی با HDMI و کارت‌خوان.",
    price: 1450000,
    inStock: true,
    source: "owned",
    category: "accessories",
    brand: "PouyaGear",
  },
  {
    slug: "mechanical-keyboard-rgb",
    title: "کیبورد مکانیکال RGB",
    description: "سوییچ آبی، نورپردازی قابل تنظیم.",
    price: 3200000,
    inStock: false,
    source: "owned",
    category: "accessories",
    brand: "PouyaGear",
  },
  {
    slug: "ext-phone-case-clear",
    title: "گارد شفاف گوشی",
    description: "نمونهٔ پیشنهاد خارجی برای مقایسه قیمت.",
    price: 189000,
    inStock: true,
    source: "external",
    category: "accessories",
    brand: "ClearCase",
  },
  {
    slug: "ext-smartwatch-lite",
    title: "ساعت هوشمند لایت",
    description: "پیشنهاد خزش‌شده از منبع بیرونی (نمونه).",
    price: 4100000,
    inStock: true,
    source: "external",
    category: "wearables",
    brand: "PulseLite",
  },
];

export async function ensureCatalogSeed() {
  const count = await prisma.product.count();
  if (count > 0) return { seeded: false, count };

  await prisma.product.createMany({ data: SEED });
  return { seeded: true, count: SEED.length };
}
