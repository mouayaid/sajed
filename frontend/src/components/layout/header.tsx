import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { Suspense } from "react";
import { Container } from "@/components/layout/container";
import { CartSyncNotice, HeaderActions } from "@/components/layout/header-actions";
import { HeaderSearch } from "@/components/layout/header-search";
import { MainNavigation } from "@/components/layout/main-navigation";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { StoreLogo } from "@/components/layout/store-logo";

export function Header() {
  return (
    <header className="border-b border-border bg-card text-card-foreground">
      <AnnouncementBar />
      <Container className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-2 gap-y-2 py-3 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-start lg:gap-x-8 lg:py-4 xl:gap-x-12">
        <MobileMenu wordmark={<StoreLogo linked={false} />} />
        <StoreLogo />
        <div className="col-span-full row-start-2 min-w-0 lg:col-span-1 lg:row-auto">
          <Suspense fallback={<div className="h-11" aria-hidden="true" />}><HeaderSearch /></Suspense>
        </div>
        <div className="col-start-3 row-start-1 justify-self-end">
          <HeaderActions />
        </div>
      </Container>
      <MainNavigation />
      <CartSyncNotice />
    </header>
  );
}
