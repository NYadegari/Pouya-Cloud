type TimelineStep = {
  key: string;
  label: string;
  state: "done" | "current" | "upcoming" | "skipped";
};

function StepIcon({
  index,
  state,
}: {
  index: number;
  state: TimelineStep["state"];
}) {
  if (state === "done") {
    return (
      <svg
        viewBox="0 0 20 20"
        className="h-4 w-4"
        fill="none"
        aria-hidden
      >
        <path
          d="M5 10.5 8.2 13.5 15 6.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return <>{(index + 1).toLocaleString("fa-IR")}</>;
}

export function OrderTimeline({
  timeline,
  title = "پیگیری سفارش",
}: {
  timeline?: TimelineStep[] | null;
  title?: string;
}) {
  if (!timeline?.length) return null;

  const currentIndex = timeline.findIndex((s) => s.state === "current");
  const progressRatio =
    currentIndex < 0
      ? timeline.every((s) => s.state === "done")
        ? 1
        : 0
      : currentIndex / Math.max(timeline.length - 1, 1);

  return (
    <section className="overflow-hidden rounded-[24px] border border-line/60 bg-gradient-to-bl from-panel/90 via-panel/70 to-ink/40 p-5 shadow-soft sm:p-6">
      <div className="mb-6 flex items-center justify-between gap-3">
        <p className="font-display text-sm font-semibold tracking-tight text-white">
          {title}
        </p>
        {currentIndex >= 0 && (
          <span className="badge-warm">
            مرحله {(currentIndex + 1).toLocaleString("fa-IR")} از{" "}
            {timeline.length.toLocaleString("fa-IR")}
          </span>
        )}
      </div>

      {/* Desktop / tablet horizontal track */}
      <ol className="relative hidden sm:grid sm:grid-cols-4 sm:gap-2">
        <div
          className="pointer-events-none absolute inset-x-[12%] top-[18px] h-[3px] rounded-full bg-white/10"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute top-[18px] h-[3px] rounded-full bg-gradient-to-l from-warm via-accent to-accent/70 transition-all duration-700"
          style={{
            right: "12%",
            width: `calc(${progressRatio * 76}% )`,
          }}
          aria-hidden
        />

        {timeline.map((step, index) => {
          const current = step.state === "current";
          const done = step.state === "done";
          const skipped = step.state === "skipped";

          return (
            <li
              key={step.key}
              className="relative z-[1] flex flex-col items-center text-center"
            >
              <span
                className={[
                  "flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold transition duration-300",
                  current
                    ? "bg-warm text-white shadow-glow-warm ring-4 ring-warm/25"
                    : done
                      ? "bg-accent text-white shadow-glow-accent"
                      : skipped
                        ? "bg-white/5 text-mute/50 line-through"
                        : "border border-white/15 bg-ink/70 text-mute",
                ].join(" ")}
              >
                <StepIcon index={index} state={step.state} />
              </span>
              <p
                className={[
                  "mt-3 max-w-[9.5rem] text-[13px] leading-5",
                  current
                    ? "font-semibold text-warm"
                    : done
                      ? "font-medium text-white/90"
                      : "text-mute",
                ].join(" ")}
              >
                {step.label}
              </p>
            </li>
          );
        })}
      </ol>

      {/* Mobile vertical track */}
      <ol className="relative space-y-0 sm:hidden">
        {timeline.map((step, index) => {
          const current = step.state === "current";
          const done = step.state === "done";
          const last = index === timeline.length - 1;

          return (
            <li key={step.key} className="relative flex gap-3 pb-5 last:pb-0">
              {!last && (
                <span
                  className={`absolute right-[15px] top-9 bottom-0 w-[2px] ${
                    done ? "bg-accent/60" : "bg-white/10"
                  }`}
                  aria-hidden
                />
              )}
              <span
                className={[
                  "relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                  current
                    ? "bg-warm text-white shadow-glow-warm ring-4 ring-warm/20"
                    : done
                      ? "bg-accent text-white"
                      : "border border-white/15 bg-ink/80 text-mute",
                ].join(" ")}
              >
                <StepIcon index={index} state={step.state} />
              </span>
              <div className="min-w-0 pt-1">
                <p
                  className={
                    current
                      ? "text-sm font-semibold text-warm"
                      : done
                        ? "text-sm font-medium text-white/90"
                        : "text-sm text-mute"
                  }
                >
                  {step.label}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
