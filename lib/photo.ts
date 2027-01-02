import { getImageProps } from "next/image";

const layouts = {
  thumb: "96px",
  card: "(max-width: 560px) 95vw, (max-width: 900px) 48vw, 32vw",
  detail: "(max-width: 800px) 100vw, 55vw",
};

// The same Next optimizer used by BrandLogo can read permanent /media
// uploads. Leave external URLs alone and keep the original on resize error.
export function photo(src: string, layout: keyof typeof layouts) {
  if (!/^\/(products|media|uploads)\//.test(src)) return { src };
  // Only return sizing and source attributes. The rendering element owns its alt text.
  const { props } = getImageProps({ src, width: 1200, height: 1600, sizes: layouts[layout], alt: "" });
  function fallback(image: HTMLImageElement) {
    if (!image.hasAttribute("srcset")) return;
    image.removeAttribute("srcset");
    image.src = src;
  }
  return {
    src: props.src, srcSet: props.srcSet, sizes: props.sizes,
    // An eager image can fail before React has hydrated and attached onError.
    // Recover that already-completed failure when the element is attached.
    ref(image: HTMLImageElement | null) {
      if (image?.complete && image.naturalWidth === 0 && image.currentSrc &&
          new URL(image.currentSrc).searchParams.get("url") === src) fallback(image);
    },
    onError(event: { currentTarget: HTMLImageElement }) {
      fallback(event.currentTarget);
    },
  };
}
