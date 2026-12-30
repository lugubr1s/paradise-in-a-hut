(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  document.querySelectorAll(".faq-item").forEach(function (detail) {
    var summary = detail.querySelector("summary");
    if (!summary || typeof detail.animate !== "function") {
      return;
    }
    var faqAnimation = null;
    var faqTargetOpen = detail.open;
    function faqFinish() {
      if (faqAnimation) {
        faqAnimation.cancel();
        faqAnimation = null;
      }
      detail.open = faqTargetOpen;
      detail.classList.remove("faq-closing");
      detail.style.height = "";
      detail.style.overflow = "";
    }
    summary.addEventListener("click", function (event) {
      if (reduce.matches) {
        if (faqAnimation) {
          faqFinish();
        }
        faqTargetOpen = !detail.open;
        return;
      }
      event.preventDefault();
      var start = detail.getBoundingClientRect().height;
      faqTargetOpen = faqAnimation ? !faqTargetOpen : !detail.open;
      if (faqAnimation) {
        faqAnimation.cancel();
        faqAnimation = null;
      }
      detail.style.height = "";
      detail.style.overflow = "";
      detail.open = true;
      detail.classList.toggle("faq-closing", !faqTargetOpen);
      var style = getComputedStyle(detail);
      var end = faqTargetOpen
        ? detail.getBoundingClientRect().height
        : summary.getBoundingClientRect().height +
          (parseFloat(style.borderTopWidth) || 0) +
          (parseFloat(style.borderBottomWidth) || 0);
      detail.style.height = start + "px";
      detail.style.overflow = "hidden";
      if (Math.abs(end - start) < 1) {
        faqFinish();
        return;
      }
      var anim = detail.animate([{ height: start + "px" }, { height: end + "px" }], {
        duration: faqTargetOpen ? 340 : 280,
        easing: "cubic-bezier(.22,1,.36,1)",
        fill: "both"
      });
      faqAnimation = anim;
      anim.onfinish = function () {
        if (faqAnimation === anim) {
          faqFinish();
        }
      };
    });
  });
})();
