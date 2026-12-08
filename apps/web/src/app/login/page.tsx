import type { Metadata } from "next";
import { Building, Check, ShieldCheck } from "lucide-react";
import { messages } from "@/lib/messages";
import { BrandMark } from "@/components/brand-mark";
import { LoginForm } from "./login-form";
import { Card } from "@/components/ui/card";
import { Illustration } from "@/components/illustration";

export const metadata: Metadata = { title: messages.loginPageTitle };

export default function LoginPage() {
  return (
    <main className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <h1 className="sr-only">{messages.appName}</h1>

      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-panel p-10 text-panel-foreground lg:flex xl:p-14">
        <BrandMark inverted showTagline />

        <div className="max-w-md space-y-8 py-10">
          <div className="space-y-4">
            <span className="block h-1 w-12 rounded-full bg-primary" aria-hidden />
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-panel-muted">
              {messages.login.panelEyebrow}
            </p>
            <p className="text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">
              {messages.login.panelTitle}
            </p>
            <p className="text-base leading-relaxed text-panel-muted">
              {messages.login.panelDescription}
            </p>
          </div>

          <ul className="space-y-3">
            {messages.login.highlights.map((highlight, index) => (
              <li key={highlight} className="flex items-start gap-3 text-sm text-panel-foreground">
                <span
                  className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
                  aria-hidden
                >
                  {index === 0 ? (
                    <Check className="size-3" strokeWidth={3} />
                  ) : index === 1 ? (
                    <Building className="size-3" strokeWidth={2.5} />
                  ) : (
                    <ShieldCheck className="size-3" strokeWidth={2.5} />
                  )}
                </span>
                <span className="leading-relaxed">{highlight}</span>
              </li>
            ))}
          </ul>

          <Illustration
            name="login-workshop"
            decorative
            className="mx-auto h-40 w-auto sm:h-48 xl:h-56"
          />
        </div>

        <p className="flex items-center gap-2 text-xs text-panel-muted">
          <ShieldCheck className="size-4 shrink-0" aria-hidden />
          {messages.login.privacyNote}
        </p>
      </aside>

      <section className="flex min-h-svh flex-col bg-background px-4 py-6 sm:px-8 sm:py-10">
        <div className="lg:hidden">
          <BrandMark showTagline />
        </div>

        <div className="m-auto w-full max-w-sm py-10">
          <div className="mb-6 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-foreground">
              {messages.login.eyebrow}
            </p>
            <h2 className="text-2xl font-semibold tracking-tight">{messages.login.title}</h2>
            <p className="text-sm text-muted-foreground">{messages.login.subtitle}</p>
          </div>

          <Card className="p-5 text-card-foreground sm:p-6 gap-0">
            <LoginForm />
          </Card>

          <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">
            {messages.login.noSignup}
          </p>
        </div>
      </section>
    </main>
  );
}
