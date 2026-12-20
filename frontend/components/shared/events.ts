// BASE FILE (shared, owner Abdelrahman). Browser events shared between components.
/** Fire after changing the cart so the Navbar refreshes its badge: window.dispatchEvent(new Event(CART_UPDATED)) */
export const CART_UPDATED = 'cart:updated';
