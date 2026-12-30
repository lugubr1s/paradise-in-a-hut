(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  var mobileScenery = document.querySelector(".photo-ribbon");
  if (
    mobileScenery &&
    "IntersectionObserver" in window &&
    window.matchMedia("(max-width: 680px) and (prefers-reduced-motion: no-preference)").matches
  ) {
    mobileScenery.classList.add("is-reveal-pending");
    var sceneryObserver = new IntersectionObserver(
      function (entries, observer) {
        if (entries[0].isIntersecting && entries[0].intersectionRatio >= 0.18) {
          mobileScenery.classList.add("is-revealed");
          observer.disconnect();
        }
      },
      { threshold: 0.18 }
    );
    sceneryObserver.observe(mobileScenery);
  }

  if ("IntersectionObserver" in window && !reduce.matches) {
    var photosToReveal = document.querySelectorAll(
      ".gallery-frame, .territory-media .shot, .sea-figure, .bar-media .shot, .attraction-photo"
    );
    var photoObserver = new IntersectionObserver(
      function (entries, observer) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.15) {
            return;
          }
          entry.target.classList.add("is-photo-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.15 }
    );
    photosToReveal.forEach(function (photo) {
      photo.classList.add("photo-reveal");
      photoObserver.observe(photo);
    });
  }
})();
