import { Menu } from "lucide-react";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { Container } from "@/components/layout/container";
import { HeaderActions } from "@/components/layout/header-actions";
import { HeaderSearch } from "@/components/layout/header-search";
import { MainNavigation } from "@/components/layout/main-navigation";
import { StoreLogo } from "@/components/layout/store-logo";
import { Button } from "@/components/ui/button";

export function Header() {
  return (
    <header className="border-b border-border bg-card text-card-foreground">
      <AnnouncementBar />
      <Container className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-2 gap-y-2 py-3 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-start lg:gap-x-8 lg:py-4 xl:gap-x-12">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled
          aria-label="Menü"
          className="size-11 justify-self-start text-muted-foreground disabled:opacity-100 lg:hidden"
        >
          <Menu aria-hidden="true" className="size-5" />
        </Button>
        <StoreLogo />
        <div className="col-span-full row-start-2 min-w-0 lg:col-span-1 lg:row-auto">
          <HeaderSearch />
        </div>
        <div className="col-start-3 row-start-1 justify-self-end">
          <HeaderActions />
        </div>
      </Container>
      <MainNavigation />
    </header>
  );
}
