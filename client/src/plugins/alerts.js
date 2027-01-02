import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import "@/styles/alerts.css";
import { t } from "@/i18n";

// SweetAlert2 dialog with the API of the old vue-simple-alert plugin:
//   confirm(message, title, type) -> resolves true on OK, rejects on cancel
// Import it in components: import { confirm } from "@/plugins/alerts";

function isDark() {
  // the app itself: the sidebar is dark in the light theme too
  const app = document.querySelector(".v-application");
  if (app) return app.classList.contains("v-theme--dark");
  try {
    return !!JSON.parse(localStorage.getItem("preferences") || "{}").isDark;
  } catch {
    return false;
  }
}

function isDestructive(title, type) {
  return (
    type === "warning" ||
    type === "error" ||
    /delete|poista|remove/i.test(String(title || ""))
  );
}

function baseOptions(title, message, type, options = {}, destructive) {
  const dark = isDark();
  return {
    // `title` would be read as HTML, and names are written by the users
    titleText: title,
    text: message,
    icon: type,
    buttonsStyling: false,
    reverseButtons: true,
    focusCancel: destructive,
    confirmButtonText: destructive ? t("delete") : "OK",
    cancelButtonText: t("cancel"),
    customClass: {
      container: "fs-swal-container",
      popup: `fs-swal${dark ? " fs-swal--dark" : ""}`,
      title: "fs-swal__title",
      htmlContainer: "fs-swal__text",
      icon: "fs-swal__icon",
      actions: "fs-swal__actions",
      confirmButton: `fs-swal__btn fs-swal__btn--confirm${
        destructive ? " fs-swal__btn--danger" : ""
      }`,
      cancelButton: "fs-swal__btn fs-swal__btn--cancel",
    },
    ...options,
  };
}

export function confirm(message, title, type = "question", options = {}) {
  const destructive = isDestructive(title, type);
  return Swal.fire({
    ...baseOptions(
      title,
      message,
      type,
      {
        confirmButtonText: destructive ? t("delete") : t("confirm"),
        ...options,
      },
      destructive,
    ),
    showCancelButton: true,
  }).then((result) => {
    if (result.isConfirmed) return true;
    // vue-simple-alert rejected with no value on cancel
    return Promise.reject();
  });
}
