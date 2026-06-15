import type { APIRoute } from "astro";
import {
  addCartLines,
  createCart,
  ShopifyApiError,
  ShopifyConfigError,
} from "../../../lib/shopify";

const CART_COOKIE = "shopify_cart_id";

export const POST: APIRoute = async ({ cookies, request }) => {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Ogiltig förfrågan." }, { status: 400 });
  }

  if (!isCartLineInput(body)) {
    return Response.json(
      { error: "Välj en produkt och ett antal mellan 1 och 99." },
      { status: 400 },
    );
  }

  const line = {
    merchandiseId: body.merchandiseId,
    quantity: body.quantity,
  };

  try {
    const existingCartId = cookies.get(CART_COOKIE)?.value;
    const cart = existingCartId
      ? await addCartLines(existingCartId, [line])
      : await createCart([line]);

    cookies.set(CART_COOKIE, cart.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: import.meta.env.PROD,
      path: "/",
      maxAge: 60 * 60 * 24 * 28,
    });

    return Response.json({
      cart: {
        id: cart.id,
        totalQuantity: cart.totalQuantity,
      },
    });
  } catch (error) {
    console.error("Unable to add cart line:", error);
    const message =
      error instanceof ShopifyConfigError || error instanceof ShopifyApiError
        ? error.message
        : "Kortet kunde inte läggas i varukorgen.";

    return Response.json({ error: message }, { status: 500 });
  }
};

function isCartLineInput(
  value: unknown,
): value is { merchandiseId: string; quantity: number } {
  if (!value || typeof value !== "object") {
    return false;
  }

  const input = value as Record<string, unknown>;

  return (
    typeof input.merchandiseId === "string" &&
    input.merchandiseId.startsWith("gid://shopify/ProductVariant/") &&
    typeof input.quantity === "number" &&
    Number.isInteger(input.quantity) &&
    input.quantity >= 1 &&
    input.quantity <= 99
  );
}
