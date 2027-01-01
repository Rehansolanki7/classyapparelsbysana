import type { ReactNode } from "react";
import type { CatalogProduct } from "../../lib/catalog";
import { changeBagLine, type BagItem, type bagForCatalog } from "../../lib/bag-storage";
import { formatRupees } from "../../lib/money";

export default function BagLines({ lines, onChange, image }: {
  lines: ReturnType<typeof bagForCatalog<CatalogProduct>>["lines"];
  onChange: (items: BagItem[]) => void;
  image: (product: CatalogProduct) => ReactNode;
}) {
  return <div className="shop-bag-items">
    {lines.map(({ item, product, quantity, stock }, index) => {
      const name = product?.name || "Unavailable piece";
      return <div className="shop-bag-item" key={`${item.productId}-${item.size}`}>
        {product ? image(product) : <span aria-hidden="true" />}
        <div>
          <strong>{name}</strong>
          <span>Size {item.size}</span>
          {!quantity || !product ? <small>Saved for later · {item.quantity} unavailable. Excluded from checkout.</small> : <>
            {quantity < item.quantity && <small>Only {quantity} of {item.quantity} available for checkout.</small>}
            <small>{formatRupees(product.price * quantity)}</small>
            <div className="quantity-control">
              <button onClick={() => onChange(changeBagLine(lines, index, "decrease"))} aria-label="Decrease quantity">−</button>
              <span>{item.quantity}</span>
              <button disabled={item.quantity >= Math.min(stock, 5)} onClick={() => onChange(changeBagLine(lines, index, "increase"))} aria-label="Increase quantity">+</button>
            </div>
          </>}
        </div>
        <button className="bag-remove" onClick={() => onChange(changeBagLine(lines, index, "remove"))} aria-label={`Remove ${name}`}>×</button>
      </div>;
    })}
  </div>;
}
