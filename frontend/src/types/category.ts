export type CategoryId = string;

export interface Category {
  readonly id: CategoryId;
  readonly name: string;
  readonly slug: string;
  readonly description: string;
  readonly parentCategoryId?: CategoryId;
  readonly image?: Readonly<{ src: string; alt: string }>;
  readonly displayOrder: number;
  readonly isActive: boolean;
}
