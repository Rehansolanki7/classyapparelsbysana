// Catalogue data can contain mathematical/stylized Unicode letters copied from social posts.
export function normalizeCatalogText(value: string) {
  return value.normalize("NFKC").trim().toLowerCase();
}

export function matchesCatalogQuery(product: { name: string; color: string; description: string; category: string }, query: string) {
  return normalizeCatalogText(`${product.name} ${product.color} ${product.description} ${product.category}`).includes(normalizeCatalogText(query));
}
