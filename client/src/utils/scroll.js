// Where a page opens: at the top, or where the user left it (back/forward)

/** Resolves once the page is tall enough to scroll to `top`, or in a second. */
async function tallEnough(top) {
  const enough = () =>
    document.documentElement.scrollHeight >= top + window.innerHeight;
  // the lists are fetched after the page opens
  for (let i = 0; i < 20 && !enough(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Vue Router's scrollBehavior. */
export async function scrollBehavior(to, from, savedPosition) {
  if (savedPosition) {
    await tallEnough(savedPosition.top);
    return savedPosition;
  }
  // another tab or option of the same page (?tab=stats): stay put
  if (to.path === from.path) return false;
  return { top: 0 };
}
