import type { Collection, Product } from "./shopify";

const sek = (amount: string) => ({ amount, currencyCode: "SEK" });

export const fallbackProducts: Product[] = [
  {
    id: "demo-charizard",
    handle: "eldstart-charizard",
    title: "Eldstart Charizard",
    description:
      "Ett kraftfullt samlarkort med Charizard i centrum. Utvalt för sin ikoniska karaktär, starka närvaro och självklara plats i varje seriös samling.",
    featuredImage: {
      url: "/pokemon/charizardgreenscreen-upscaled/ezgif-frame-072.webp",
      altText: "Charizard som samlarmotiv",
      width: 2560,
      height: 1440,
    },
    priceRange: { minVariantPrice: sek("1295") },
    variants: {
      nodes: [
        {
          id: "gid://shopify/ProductVariant/demo-charizard",
          title: "Near Mint",
          availableForSale: true,
          price: sek("1295"),
          image: null,
        },
      ],
    },
  },
  {
    id: "demo-mewtwo",
    handle: "psykraft-mewtwo",
    title: "Psykraft Mewtwo",
    description:
      "Mewtwo i ett uttryck som känns både precist och kompromisslöst. Ett modernt blickfång för samlaren som söker något med tydlig karaktär.",
    featuredImage: {
      url: "/pokemon/meto.webp",
      altText: "Mewtwo som samlarmotiv",
      width: 400,
      height: 372,
    },
    priceRange: { minVariantPrice: sek("895") },
    variants: {
      nodes: [
        {
          id: "gid://shopify/ProductVariant/demo-mewtwo",
          title: "Near Mint",
          availableForSale: true,
          price: sek("895"),
          image: null,
        },
      ],
    },
  },
  {
    id: "demo-charizard-noir",
    handle: "charizard-noir",
    title: "Charizard Noir",
    description:
      "En mörkare tolkning av en tidlös favorit. Kortet kombinerar samlarvärde med ett uttryck som gör sig lika bra i pärmen som i montern.",
    featuredImage: {
      url: "/pokemon/charizardgreenscreen-upscaled/ezgif-frame-120.webp",
      altText: "Charizard mot mörk bakgrund",
      width: 2560,
      height: 1440,
    },
    priceRange: { minVariantPrice: sek("1595") },
    variants: {
      nodes: [
        {
          id: "gid://shopify/ProductVariant/demo-charizard-noir",
          title: "Excellent",
          availableForSale: true,
          price: sek("1595"),
          image: null,
        },
      ],
    },
  },
  {
    id: "demo-mewtwo-origin",
    handle: "mewtwo-origin",
    title: "Mewtwo Origin",
    description:
      "Ett avskalat och intensivt Mewtwo-motiv för den fokuserade samlingen. Noggrant utvalt och presenterat med full transparens.",
    featuredImage: {
      url: "/pokemon/meto.webp",
      altText: "Mewtwo i lila ton",
      width: 400,
      height: 372,
    },
    priceRange: { minVariantPrice: sek("1095") },
    variants: {
      nodes: [
        {
          id: "gid://shopify/ProductVariant/demo-mewtwo-origin",
          title: "Near Mint",
          availableForSale: true,
          price: sek("1095"),
          image: null,
        },
      ],
    },
  },
];

export const fallbackCollections: Collection[] = [
  {
    id: "collection-fire",
    handle: "eld-och-energi",
    title: "Eld & energi",
    description:
      "Ikoniska eldtyper och kort med en närvaro som känns direkt.",
    image: fallbackProducts[0].featuredImage,
  },
  {
    id: "collection-psychic",
    handle: "psykisk-kraft",
    title: "Psykisk kraft",
    description:
      "Precisa, gåtfulla och visuellt starka kort för den fokuserade samlaren.",
    image: fallbackProducts[1].featuredImage,
  },
  {
    id: "collection-icons",
    handle: "moderna-ikoner",
    title: "Moderna ikoner",
    description:
      "Nya uttryck av karaktärerna som format generationer av samlare.",
    image: fallbackProducts[2].featuredImage,
  },
];

export function getFallbackProduct(handle: string) {
  return fallbackProducts.find((product) => product.handle === handle) ?? null;
}
