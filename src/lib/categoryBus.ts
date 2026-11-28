// Tiny bridge so the desktop sidebar can filter the Home gallery by category.
// The sidebar calls requestCategory(); Home applies it and reports back via announceCategory().

const SET = 'pg:set-category';
const CHANGED = 'pg:category-changed';

let pending: string | null = null;
let current = 'All';

export function requestCategory(category: string) {
  pending = category;
  window.dispatchEvent(new CustomEvent(SET, { detail: category }));
}

/** Home: take a request made before it mounted (e.g. clicked from another tab). */
export function takePendingCategory(): string | null {
  const p = pending;
  pending = null;
  return p;
}

export function onCategoryRequest(cb: (category: string) => void) {
  const h = (e: Event) => { pending = null; cb((e as CustomEvent<string>).detail); };
  window.addEventListener(SET, h);
  return () => window.removeEventListener(SET, h);
}

export function announceCategory(category: string) {
  current = category;
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: category }));
}

export function getCurrentCategory() {
  return current;
}

export function onCategoryChanged(cb: (category: string) => void) {
  const h = (e: Event) => cb((e as CustomEvent<string>).detail);
  window.addEventListener(CHANGED, h);
  return () => window.removeEventListener(CHANGED, h);
}
