export interface Money {
  amount: string;
  currencyCode: string;
}

export interface ShopifyImage {
  url: string;
  altText: string | null;
  width: number | null;
  height: number | null;
}

export interface ProductVariant {
  id: string;
  title: string;
  availableForSale: boolean;
  price: Money;
  image: ShopifyImage | null;
}

export interface Product {
  id: string;
  handle: string;
  title: string;
  description: string;
  featuredImage: ShopifyImage | null;
  priceRange: {
    minVariantPrice: Money;
  };
  variants: {
    nodes: ProductVariant[];
  };
}

export interface Collection {
  id: string;
  handle: string;
  title: string;
  description: string;
  image: ShopifyImage | null;
}

export interface CartLine {
  id: string;
  quantity: number;
  cost: {
    totalAmount: Money;
  };
  merchandise: ProductVariant & {
    product: Pick<Product, "handle" | "title" | "featuredImage">;
  };
}

export interface Cart {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  cost: {
    subtotalAmount: Money;
    totalAmount: Money;
  };
  lines: {
    nodes: CartLine[];
  };
}

interface GraphQLError {
  message: string;
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: GraphQLError[];
}

interface UserError {
  field: string[] | null;
  message: string;
}

interface CartMutationPayload {
  cart: Cart | null;
  userErrors: UserError[];
}

interface ShopifyFetchOptions {
  query: string;
  variables?: Record<string, unknown>;
}

export class ShopifyConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShopifyConfigError";
  }
}

export class ShopifyApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShopifyApiError";
  }
}

const PRODUCT_FIELDS = `
  id
  handle
  title
  description
  featuredImage {
    url
    altText
    width
    height
  }
  priceRange {
    minVariantPrice {
      amount
      currencyCode
    }
  }
  variants(first: 100) {
    nodes {
      id
      title
      availableForSale
      price {
        amount
        currencyCode
      }
      image {
        url
        altText
        width
        height
      }
    }
  }
`;

const CART_FIELDS = `
  id
  checkoutUrl
  totalQuantity
  cost {
    subtotalAmount {
      amount
      currencyCode
    }
    totalAmount {
      amount
      currencyCode
    }
  }
  lines(first: 100) {
    nodes {
      id
      quantity
      cost {
        totalAmount {
          amount
          currencyCode
        }
      }
      merchandise {
        ... on ProductVariant {
          id
          title
          availableForSale
          price {
            amount
            currencyCode
          }
          image {
            url
            altText
            width
            height
          }
          product {
            handle
            title
            featuredImage {
              url
              altText
              width
              height
            }
          }
        }
      }
    }
  }
`;

function getShopifyConfig() {
  const rawDomain = import.meta.env.SHOPIFY_STORE_DOMAIN?.trim();
  const accessToken =
    import.meta.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN?.trim();
  const apiVersion =
    import.meta.env.SHOPIFY_API_VERSION?.trim() || "2026-04";

  if (!rawDomain || !accessToken) {
    throw new ShopifyConfigError(
      "Shopify is not configured. Set SHOPIFY_STORE_DOMAIN and SHOPIFY_STOREFRONT_ACCESS_TOKEN.",
    );
  }

  const domain = rawDomain
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");

  return {
    endpoint: `https://${domain}/api/${apiVersion}/graphql.json`,
    accessToken,
  };
}

async function shopifyFetch<T>({
  query,
  variables = {},
}: ShopifyFetchOptions): Promise<T> {
  const { endpoint, accessToken } = getShopifyConfig();
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Storefront-Access-Token": accessToken,
    },
    body: JSON.stringify({ query, variables }),
  });

  let result: GraphQLResponse<T>;

  try {
    result = (await response.json()) as GraphQLResponse<T>;
  } catch {
    throw new ShopifyApiError(
      `Shopify returned an invalid response (${response.status}).`,
    );
  }

  if (!response.ok) {
    throw new ShopifyApiError(
      result.errors?.map((error) => error.message).join(", ") ||
        `Shopify request failed (${response.status}).`,
    );
  }

  if (result.errors?.length) {
    throw new ShopifyApiError(
      result.errors.map((error) => error.message).join(", "),
    );
  }

  if (!result.data) {
    throw new ShopifyApiError("Shopify returned no data.");
  }

  return result.data;
}

function getCartFromMutation(payload: CartMutationPayload): Cart {
  if (payload.userErrors.length > 0) {
    throw new ShopifyApiError(
      payload.userErrors.map((error) => error.message).join(", "),
    );
  }

  if (!payload.cart) {
    throw new ShopifyApiError("Shopify did not return a cart.");
  }

  return payload.cart;
}

export async function getProducts(first = 24): Promise<Product[]> {
  const data = await shopifyFetch<{
    products: { nodes: Product[] };
  }>({
    query: `
      query Products($first: Int!) {
        products(first: $first, sortKey: CREATED_AT, reverse: true) {
          nodes {
            ${PRODUCT_FIELDS}
          }
        }
      }
    `,
    variables: { first },
  });

  return data.products.nodes;
}

export async function getProductByHandle(
  handle: string,
): Promise<Product | null> {
  const data = await shopifyFetch<{
    product: Product | null;
  }>({
    query: `
      query ProductByHandle($handle: String!) {
        product(handle: $handle) {
          ${PRODUCT_FIELDS}
        }
      }
    `,
    variables: { handle },
  });

  return data.product;
}

export async function getCollections(first = 24): Promise<Collection[]> {
  const data = await shopifyFetch<{
    collections: { nodes: Collection[] };
  }>({
    query: `
      query Collections($first: Int!) {
        collections(first: $first, sortKey: TITLE) {
          nodes {
            id
            handle
            title
            description
            image {
              url
              altText
              width
              height
            }
          }
        }
      }
    `,
    variables: { first },
  });

  return data.collections.nodes;
}

export async function createCart(
  lines: Array<{ merchandiseId: string; quantity: number }> = [],
): Promise<Cart> {
  const data = await shopifyFetch<{
    cartCreate: CartMutationPayload;
  }>({
    query: `
      mutation CartCreate($input: CartInput!) {
        cartCreate(input: $input) {
          cart {
            ${CART_FIELDS}
          }
          userErrors {
            field
            message
          }
        }
      }
    `,
    variables: { input: { lines } },
  });

  return getCartFromMutation(data.cartCreate);
}

export async function getCart(cartId: string): Promise<Cart | null> {
  const data = await shopifyFetch<{
    cart: Cart | null;
  }>({
    query: `
      query Cart($id: ID!) {
        cart(id: $id) {
          ${CART_FIELDS}
        }
      }
    `,
    variables: { id: cartId },
  });

  return data.cart;
}

export async function addCartLines(
  cartId: string,
  lines: Array<{ merchandiseId: string; quantity: number }>,
): Promise<Cart> {
  const data = await shopifyFetch<{
    cartLinesAdd: CartMutationPayload;
  }>({
    query: `
      mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
        cartLinesAdd(cartId: $cartId, lines: $lines) {
          cart {
            ${CART_FIELDS}
          }
          userErrors {
            field
            message
          }
        }
      }
    `,
    variables: { cartId, lines },
  });

  return getCartFromMutation(data.cartLinesAdd);
}
