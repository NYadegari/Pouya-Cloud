"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

const SLIDES = [
  {
    src: "/landing/hero.jpg",
    eyebrow: "فروشگاه هوشمند",
    title: "Pouya Cloud",
    subtitle: "از جست‌وجوی طبیعی تا موجودی انبار — خرید ساده‌تر، بدون پیچیدگی.",
  },
  {
    src: "/landing/phones.jpg",
    eyebrow: "موبایل و گجت",
    title: "جدیدترین‌ها",
    subtitle: "گوشی‌های روز را ببینید؛ موجود در انبار یا پیشنهاد بیرونی.",
  },
  {
    src: "/landing/laptop.jpg",
    eyebrow: "لپ‌تاپ و کار",
    title: "انتخاب هوشمند",
    subtitle: "با یک جمله نیازتان را بگویید؛ جست‌وجوی هوشمند راه را کوتاه می‌کند.",
  },
  {
    src: "/landing/banner.jpg",
    eyebrow: "همه‌چیز یک‌جا",
    title: "شروع خرید",
    subtitle: "از دسته‌بندی‌ها بروید داخل فروشگاه و همان لحظه فیلتر کنید.",
  },
];

const INTERVAL_MS = 5000;

export function HeroSlider() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const go = useCallback((next: number) => {
    setIndex((i) => (next + SLIDES.length) % SLIDES.length);
  }, []);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => go(index + 1), INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [index, paused, go]);

  const slide = SLIDES[index];

  return (
    <section
      className="relative min-h-[min(78vh,620px)] overflow-hidden border-b border-line/60"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {SLIDES.map((s, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={s.src}
          src={s.src}
          alt=""
          className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 ease-out ${
            i === index
              ? "scale-100 opacity-100"
              : "scale-105 opacity-0"
          }`}
          fetchPriority={i === 0 ? "high" : "low"}
        />
      ))}

      <div
        className="absolute inset-0"
        aria-hidden
        style={{
          background:
            "linear-gradient(105deg, rgba(15,23,42,0.88) 0%, rgba(15,23,42,0.72) 42%, rgba(15,23,42,0.35) 100%)",
        }}
      />

      <div className="relative mx-auto flex min-h-[min(78vh,620px)] max-w-7xl flex-col justify-center px-4 py-14 sm:px-6 sm:py-20">
        <div key={index} className="max-w-2xl">
          <p className="hero-fade text-sm font-medium text-orange-300">
            {slide.eyebrow}
          </p>
          <h1 className="hero-fade hero-fade-delay font-display mt-3 text-4xl font-bold tracking-tight text-white sm:text-5xl md:text-6xl">
            {slide.title}
          </h1>
          <p className="hero-fade hero-fade-delay-2 mt-4 max-w-lg text-base leading-relaxed text-white/75 sm:text-lg">
            {slide.subtitle}
          </p>
        </div>

        <div className="animate-in-delay mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/shop"
            className="inline-flex items-center justify-center rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-white shadow-glow-accent transition hover:bg-accent-dim hover:scale-[1.02] active:scale-[0.99]"
          >
            ورود به فروشگاه
          </Link>
          <Link
            href={`/shop?q=${encodeURIComponent("آیفون سامسونگ یا شیائومی")}`}
            className="inline-flex items-center justify-center rounded-xl border border-white/30 bg-white/10 px-6 py-3 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-white/20 hover:scale-[1.02] active:scale-[0.99]"
          >
            جست‌وجوی هوشمند
          </Link>
        </div>

        <div className="mt-10 flex items-center gap-3">
          <button
            type="button"
            onClick={() => go(index - 1)}
            className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs text-white/90 backdrop-blur-sm transition hover:bg-white/20"
            aria-label="اسلاید قبلی"
          >
            قبلی
          </button>
          <div className="flex items-center gap-2">
            {SLIDES.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`اسلاید ${i + 1}`}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === index
                    ? "w-7 bg-warm"
                    : "w-2 bg-white/40 hover:bg-white/70"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => go(index + 1)}
            className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs text-white/90 backdrop-blur-sm transition hover:bg-white/20"
            aria-label="اسلاید بعدی"
          >
            بعدی
          </button>
        </div>

        {/* Progress bar for autoplay */}
        <div className="mt-4 h-0.5 w-40 overflow-hidden rounded-full bg-white/20">
          <div
            key={`${index}-${paused}`}
            className={`h-full rounded-full bg-warm ${
              paused ? "" : "hero-progress"
            }`}
            style={paused ? { width: "0%" } : undefined}
          />
        </div>
      </div>
    </section>
  );
}
