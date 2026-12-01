import { AlertTriangle } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

interface PermissionDeniedProps {
  title: string;
  message: string;
  hint: string;
}

/**
 * Permission-denied region with 403 semantics. Rendered instead of an empty
 * table so a denied role never mistakes an authorization failure for
 * "no data yet". The surrounding page owns the `h1`; this block names the
 * refusal and offers the only safe exit.
 */
export function PermissionDenied({ title, message, hint }: PermissionDeniedProps) {
  return (
    <section
      className="bo-state bo-state--danger"
      role="region"
      aria-labelledby="permission-denied-title"
      data-testid="permission-denied"
    >
      <span className="bo-state__icon" aria-hidden="true">
        <AlertTriangle className="size-4" />
      </span>
      <h2 className="bo-state__title" id="permission-denied-title">
        {title}
      </h2>
      <div className="bo-state__body">
        <p>{message}</p>
        <p>{hint}</p>
      </div>
      <div className="bo-state__actions">
        <Link className={buttonVariants({ variant: "secondary" })} href="/">
          Kembali ke beranda
        </Link>
      </div>
    </section>
  );
}
