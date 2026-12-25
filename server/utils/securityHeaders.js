const helmet = require("helmet");

/**
 * Headers that tell the browser what the app may do. Scripts, fonts and
 * requests come only from the app itself; something new from another site has
 * to be added here (the browser tests fail when the browser blocks something).
 * @param {{ production?: boolean }} options
 */
function securityHeaders({ production = false } = {}) {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        // Vuetify's theme and the pop-ups add their styles to the page
        styleSrc: ["'self'", "'unsafe-inline'"],
        // charts and icons made in the browser
        imgSrc: ["'self'", "data:", "blob:"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        // no other site can show the app inside its own page
        frameAncestors: ["'none'"],
      },
    },
    xFrameOptions: { action: "deny" },
    // "only over HTTPS from now on": browsers remember it, so never on localhost
    strictTransportSecurity: production
      ? { maxAge: 180 * 24 * 60 * 60, includeSubDomains: false }
      : false,
  });
}

module.exports = { securityHeaders };
