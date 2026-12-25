/**
 * Fill a field the cursor goes to by itself (`autofocus`). Vuetify moves the
 * cursor there twice, the second time 50 ms after the field shows up. Typing
 * into the next field before that can end up in this one, so wait it out.
 */
async function fillFirst(field, text) {
  await field.evaluate(
    (element) =>
      new Promise((resolve) => {
        new IntersectionObserver((entries, observer) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer.disconnect();
          setTimeout(resolve, 60);
        }).observe(element);
      }),
  );
  await field.fill(text);
}

module.exports = { fillFirst };
