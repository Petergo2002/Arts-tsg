/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly SHOPIFY_STORE_DOMAIN?: string;
  readonly SHOPIFY_STOREFRONT_ACCESS_TOKEN?: string;
  readonly SHOPIFY_API_VERSION?: string;
  readonly RESEND_API_KEY?: string;
  readonly SELL_SUBMISSIONS_TO?: string;
  readonly SELL_SUBMISSIONS_FROM?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
