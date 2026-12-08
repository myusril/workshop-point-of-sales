export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header
      data-slot="page-header"
      className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"
    >
      <div data-slot="page-header-title" className="min-w-0 flex-1 space-y-1.5">
        {eyebrow ? (
          <p className="text-xs font-semibold tracking-[0.18em] text-accent-foreground uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {description ? (
          <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div
          data-slot="page-header-actions"
          className="flex min-w-0 flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end lg:pt-1"
        >
          {actions}
        </div>
      ) : null}
    </header>
  );
}
