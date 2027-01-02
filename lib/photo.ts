import { getImageProps } from "next/image";

const layouts = {
  thumb: "96px",
  card: "(max-width: 560px) 47vw, (max-width: 900px) 48vw, 32vw",
  detail: "(max-width: 800px) 100vw, 55vw",
};

// The same Next optimizer used by BrandLogo can read permanent /media
// uploads. Leave external URLs alone and keep the original on resize error.
export function photo(src: string, layout: keyof typeof layouts) {
  if (!/^\/(products|media|uploads)\//.test(src)) return { src };
  // Only return sizing and source attributes. The rendering element owns its alt text.
  const { props } = getImageProps({ src, width: 1200, height: 1600, sizes: layouts[layout], alt: "" });
  return {
    src: props.src, srcSet: props.srcSet, sizes: props.sizes,
    onError(event: { currentTarget: HTMLImageElement }) {
      const image = event.currentTarget;
      if (!image.hasAttribute("srcset")) return;
      image.removeAttribute("srcset");
      image.src = src;
    },
  };
}
