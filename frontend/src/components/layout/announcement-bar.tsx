import { Container } from "@/components/layout/container";
import { storeConfig } from "@/config/store";

export function AnnouncementBar() {
  return (
    <div className="bg-primary text-primary-foreground">
      <Container className="py-2 text-center text-xs leading-snug font-medium sm:text-sm">
        <p>Willkommen bei {storeConfig.name} – {storeConfig.slogan}</p>
      </Container>
    </div>
  );
}
