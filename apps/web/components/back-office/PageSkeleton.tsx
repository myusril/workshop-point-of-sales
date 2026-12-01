import { Skeleton } from "@/components/ui/skeleton";

const SKELETON_ROWS = 5;

interface PageSkeletonProps {
  /** Loading copy in Bahasa Indonesia, e.g. "Memuat pengguna…". */
  label: string;
  /** Stable hook for component tests and E2E assertions. */
  testId: string;
  /** The users screen renders a filter bar between the panel header and rows. */
  withFilterBar?: boolean;
}

/**
 * Suspense fallback for the back-office list screens. It repeats the loaded
 * panel structure (header, optional filter bar, rows, form panel) so the real
 * content replaces it without a layout jump, and it deliberately offers no
 * actions while data is still in flight. Only `label` is exposed to assistive
 * tech; the shapes below it are decorative.
 */
export function PageSkeleton({ label, testId, withFilterBar = false }: PageSkeletonProps) {
  return (
    <div className="bo-stack" role="status" aria-busy="true" data-testid={testId}>
      <section className="bo-panel">
        <div className="bo-panel__header">
          <h2 className="bo-panel__title">{label}</h2>
        </div>
        <div aria-hidden="true">
          {withFilterBar ? (
            <div className="bo-filterbar">
              <Skeleton className="h-11 w-full max-w-[280px] flex-1" />
              <Skeleton className="h-11 w-full max-w-[220px] flex-1" />
              <Skeleton className="h-11 w-36" />
            </div>
          ) : null}
          <div className="bo-panel__body">
            <div className="bo-skeleton-stack">
              {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <div className="bo-skeleton-row" key={index} />
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bo-panel" aria-hidden="true">
        <div className="bo-panel__header">
          <div className="bo-skeleton bo-skeleton-title" />
        </div>
        <div className="bo-panel__body">
          <div className="bo-skeleton-stack">
            <div className="bo-skeleton h-4 w-3/4" />
            <div className="bo-skeleton h-4 w-1/2" />
          </div>
        </div>
      </section>
    </div>
  );
}
