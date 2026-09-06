type Props = {
  eyebrow?: string;
  title: string;
  description?: string;
  badge?: string;
  actions?: React.ReactNode;
};

export function PageHeader({ eyebrow, title, description, badge, actions }: Props) {
  return (
    <header className="animate-in mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="max-w-2xl space-y-2">
        {eyebrow && (
          <p className="eyebrow">{eyebrow}</p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display min-h-[2.25rem] text-2xl font-semibold tracking-tight text-white sm:min-h-[2.75rem] sm:text-3xl">
            {title}
          </h1>
          {badge && (
            <span className="badge-warm">
              {badge}
            </span>
          )}
        </div>
        {description && (
          <p className="text-sm leading-relaxed text-mute sm:text-base">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-3">{actions}</div>}
    </header>
  );
}
