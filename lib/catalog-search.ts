// Catalogue data can contain mathematical/stylized Unicode letters copied from social posts.
export function normalizeCatalogText(value: string) {
  return value.normalize("NFKC").trim().toLowerCase();
}
