import "server-only";

import type { CartMerchandise } from "../lib/cart";
import { getProductMerchandise } from "../lib/product-merchandise";
import { catalogService } from "./catalog.service";

export async function getCartCatalogue(): Promise<readonly CartMerchandise[]> {
  const { items } = await catalogService.getProducts({ pageSize: Number.MAX_SAFE_INTEGER });
  return items.flatMap(getProductMerchandise);
}
