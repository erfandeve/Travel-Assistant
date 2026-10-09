import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { siteConfig } from "@/config/site";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
      <aside className="relative hidden overflow-hidden bg-primary text-primary-foreground lg:block">
        <div
          aria-hidden
          className="absolute inset-0 [background-image:radial-gradient(circle_at_20%_20%,var(--saffron)_0,transparent_45%),radial-gradient(circle_at_80%_70%,white_0,transparent_40%)] opacity-25"
        />
        <div className="relative flex h-full flex-col justify-end gap-4 p-12">
          <p className="text-3xl leading-[1.6] font-bold">
            سفر بعدی‌ات را
            <br />
            با یک گفتگو بچین.
          </p>
          <p className="max-w-md leading-8 text-primary-foreground/85">{siteConfig.description}</p>
        </div>
      </aside>
      <div className="flex flex-col">
        <div className="flex items-center justify-between p-4 sm:p-6">
          <Logo />
          <ThemeToggle />
        </div>
        <main id="main" className="flex flex-1 items-center justify-center px-4 pb-12 sm:px-8">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>
    </div>
  );
}
