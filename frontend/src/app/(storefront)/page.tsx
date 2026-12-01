import { Container } from "@/components/layout/container";
import { CategoriesSection } from "@/components/storefront/categories-section";
import { FeaturedProductsSection } from "@/components/storefront/featured-products-section";
import { HeroSection } from "@/components/storefront/hero-section";
import { LifestyleBanner } from "@/components/storefront/lifestyle-banner";
import { NewArrivalsSection } from "@/components/storefront/new-arrivals-section";
import { catalogService } from "@/services/catalog.service";

const collectionSize = 4;

export default async function Home() {
  const [categories, { items: newArrivals }, { items: featuredCandidates }] = await Promise.all([
    catalogService.getCategories(),
    catalogService.getNewestProducts({ pageSize: collectionSize }),
    catalogService.getFeaturedProducts({ pageSize: collectionSize * 2, sort: "newest" }),
  ]);

  const rootCategories = categories.filter((category) => category.parentCategoryId === undefined);
  const newArrivalIds = new Set(newArrivals.map((product) => product.id));
  const featured = featuredCandidates
    .filter((product) => !newArrivalIds.has(product.id))
    .slice(0, collectionSize);

  return (
    <main>
      <HeroSection />
      <Container className="space-y-9 pb-10 sm:space-y-12 sm:pb-12 lg:space-y-14 lg:pb-16">
        <CategoriesSection categories={rootCategories} />
        <NewArrivalsSection products={newArrivals} categories={categories} />
        <LifestyleBanner />
        <FeaturedProductsSection products={featured} categories={categories} />
      </Container>
    </main>
  );
}
