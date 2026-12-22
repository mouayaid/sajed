import "server-only";

import type { CartMerchandise } from "../lib/cart";
import { getProductMerchandise } from "../lib/product-merchandise";
import { catalogService, createApiCatalogService } from "./catalog.service";

export async function getCartCatalogue(): Promise<readonly CartMerchandise[]> {
  const origin = process.env.SAJED_CATALOGUE_API_URL?.trim();
  const catalogue = origin ? createApiCatalogService(origin, false) : catalogService;
  const { items } = await catalogue.getProducts({ pageSize: Number.MAX_SAFE_INTEGER });
  return items.flatMap(getProductMerchandise);
}
