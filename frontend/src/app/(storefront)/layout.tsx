import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";

export default function StorefrontLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only z-50 rounded-sm bg-card px-4 py-3 font-semibold text-primary focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Zum Hauptinhalt springen
      </a>
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 focus-visible:outline-offset-[-2px]">
        {children}
      </main>
      <Footer />
    </>
  );
}
