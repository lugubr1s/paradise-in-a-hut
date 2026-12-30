(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* photo lightbox */
  var lightbox = document.getElementById("photo-lightbox");
  if (lightbox) {
    var lbImg = document.getElementById("lightbox-img");
    var lbCaption = document.getElementById("lightbox-caption");
    var lbCount = document.getElementById("lightbox-count");
    var lbBar = lightbox.querySelector(".lightbox-bar");
    var lbClose = lightbox.querySelector(".lightbox-close");
    var lbPrev = lightbox.querySelector("[data-lightbox-prev]");
    var lbNext = lightbox.querySelector("[data-lightbox-next]");
    var lbItems = [];
    var lbIndex = 0;
    var lbTrigger = null;

    function lbGroup(button) {
      var group = button.getAttribute("data-gallery") || "photos";
      return Array.prototype.slice.call(
        document.querySelectorAll('[data-lightbox][data-gallery="' + group + '"]')
      );
    }
    function lbCaptionFor(button) {
      var caption = button.getAttribute("data-caption");
      if (caption && caption.trim()) {
        return caption.trim();
      }
      var img = button.querySelector("img");
      var fig = button.closest("figure");
      var cap = fig ? fig.querySelector("figcaption") : null;
      if (cap && cap.textContent.trim()) {
        return cap.textContent.trim();
      }
      return img && img.alt ? img.alt : "";
    }
    function lbShow(index) {
      if (!lbItems.length || lbClosing) {
        return;
      }
      lbStopMotion();
      lbIndex = (index + lbItems.length) % lbItems.length;
      var button = lbItems[lbIndex];
      var img = button.querySelector("img");
      if (!img) {
        return;
      }
      var imgWidth = img.getAttribute("width");
      var imgHeight = img.getAttribute("height");
      if (imgWidth && imgHeight) {
        lbImg.width = imgWidth;
        lbImg.height = imgHeight;
      }
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt || "";
      var text = lbCaptionFor(button);
      lbCaption.textContent = text;
      lbCaption.hidden = !text;
      lbCount.textContent = lbIndex + 1 + " из " + lbItems.length;
    }

    var lbMotion = null;
    var lbGhost = null;
    var lbClosing = false;
    var lbSlideLayers = [];
    var lbSlideAnimations = [];
    var lbPendingIndex = null;
    var lbRequest = 0;

    function lbStopSlide() {
      lbSlideAnimations.forEach(function (animation) {
        animation.cancel();
      });
      lbSlideAnimations = [];
      lbSlideLayers.forEach(function (layer) {
        layer.remove();
      });
      lbSlideLayers = [];
      lightbox.classList.remove("lb-sliding");
    }
    function lbStopMotion() {
      lbStopSlide();
      var animation = lbMotion;
      lbMotion = null;
      if (animation) {
        animation.cancel();
      }
      if (lbGhost) {
        lbGhost.remove();
        lbGhost = null;
      }
      lightbox.classList.remove("lb-opening", "lb-closing");
    }
    function lbCanAnimate() {
      return !reduce.matches && typeof lbImg.animate === "function";
    }
    function lbRectVisible(rect) {
      if (!rect || rect.width < 1 || rect.height < 1) {
        return false;
      }
      var visibleWidth = Math.max(0, Math.min(rect.right, innerWidth) - Math.max(rect.left, 0));
      var visibleHeight = Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
      return visibleWidth * visibleHeight >= rect.width * rect.height * 0.45;
    }
    function lbThumb(button) {
      if (!button) {
        return null;
      }
      var img = button.querySelector("img");
      if (!img) {
        return null;
      }
      var rect = img.getBoundingClientRect();
      if (!lbRectVisible(rect)) {
        return null;
      }
      var radius = getComputedStyle(img).borderRadius;
      if (!parseFloat(radius)) {
        radius = getComputedStyle(button).borderRadius;
      }
      return {
        rect: rect,
        radius: radius || "0px",
        position: getComputedStyle(img).objectPosition
      };
    }
    function lbFrame(rect, radius, opacity, shadow) {
      return {
        left: rect.left + "px",
        top: rect.top + "px",
        width: rect.width + "px",
        height: rect.height + "px",
        borderRadius: radius,
        opacity: opacity,
        boxShadow: shadow
      };
    }
    function lbFly(from, to, opening, done) {
      var ghost = document.createElement("img");
      ghost.className = "lb-flying-photo";
      ghost.src = lbImg.src;
      ghost.alt = "";
      ghost.setAttribute("aria-hidden", "true");
      ghost.style.objectPosition = from.position || to.position || "center";
      var shadow = "0 24px 80px rgba(0,0,0,.35)";
      var first = lbFrame(from.rect, from.radius, 1, opening ? "0 0 0 rgba(0,0,0,0)" : shadow);
      var last = lbFrame(
        to.rect,
        to.radius,
        to.fade ? 0 : 1,
        opening ? shadow : "0 0 0 rgba(0,0,0,0)"
      );
      Object.assign(ghost.style, first);
      lightbox.appendChild(ghost);
      lbGhost = ghost;
      try {
        var animation = ghost.animate([first, last], {
          duration: opening ? 440 : 360,
          easing: opening ? "cubic-bezier(.22,1,.36,1)" : "cubic-bezier(.4,0,.2,1)",
          fill: "both"
        });
        lbMotion = animation;
        animation.onfinish = function () {
          if (lbMotion !== animation) {
            return;
          }
          lbStopMotion();
          done();
        };
      } catch (error) {
        lbStopMotion();
        done();
      }
    }
    function lbSlideLayer(image, rect, radius) {
      image.className = "lb-slide-photo";
      image.alt = "";
      image.setAttribute("aria-hidden", "true");
      Object.assign(image.style, {
        left: rect.left + "px",
        top: rect.top + "px",
        width: rect.width + "px",
        height: rect.height + "px",
        borderRadius: radius
      });
      lightbox.appendChild(image);
      lbSlideLayers.push(image);
      return image;
    }
    function lbNavigate(step) {
      if (lbClosing || !lightbox.hasAttribute("open") || lbItems.length < 2) {
        return;
      }
      var base = lbPendingIndex === null ? lbIndex : lbPendingIndex;
      var next = (base + step + lbItems.length) % lbItems.length;
      var request = ++lbRequest;
      lbPendingIndex = next;
      if (!lbCanAnimate()) {
        lbPendingIndex = null;
        lbShow(next);
        return;
      }
      var nextThumb = lbItems[next].querySelector("img");
      if (!nextThumb) {
        lbPendingIndex = null;
        return;
      }
      var incoming = new Image();
      incoming.src = nextThumb.currentSrc || nextThumb.src;
      function show() {
        if (request !== lbRequest || lbClosing || !lightbox.hasAttribute("open")) {
          return;
        }
        lbPendingIndex = null;
        if (next === lbIndex) {
          return;
        }
        if (!lbCanAnimate() || !incoming.naturalWidth) {
          lbShow(next);
          return;
        }
        lbStopMotion();
        var oldRect = lbImg.getBoundingClientRect();
        var radius = getComputedStyle(lbImg).borderRadius;
        var outgoing = new Image();
        outgoing.src = lbImg.src;
        lbShow(next);
        var newRect = lbImg.getBoundingClientRect();
        if (!oldRect.width || !newRect.width || !oldRect.height || !newRect.height) {
          return;
        }
        lbSlideLayer(outgoing, oldRect, radius);
        lbSlideLayer(incoming, newRect, getComputedStyle(lbImg).borderRadius);
        lightbox.classList.add("lb-sliding");
        var distance = Math.min(64, innerWidth * 0.09) * step;
        var timing = { duration: 360, easing: "cubic-bezier(.22,1,.36,1)", fill: "both" };
        try {
          var out = outgoing.animate(
            [
              { transform: "translateX(0)", opacity: 1 },
              { transform: "translateX(" + -distance + "px)", opacity: 0 }
            ],
            timing
          );
          lbSlideAnimations.push(out);
          var enter = incoming.animate(
            [
              { transform: "translateX(" + distance + "px)", opacity: 0 },
              { transform: "translateX(0)", opacity: 1 }
            ],
            timing
          );
          lbSlideAnimations.push(enter);
          enter.onfinish = function () {
            if (lbSlideAnimations.indexOf(enter) !== -1) {
              lbStopSlide();
            }
          };
        } catch (error) {
          lbStopSlide();
        }
      }
      if (typeof incoming.decode === "function") {
        incoming.decode().then(show, show);
      } else if (incoming.complete) {
        show();
      } else {
        incoming.onload = show;
        incoming.onerror = show;
      }
    }
    function lbCleanup() {
      ++lbRequest;
      lbPendingIndex = null;
      lbStopMotion();
      lbClosing = false;
      document.body.classList.remove("lightbox-open");
      if (lbTrigger && document.contains(lbTrigger)) {
        lbTrigger.focus({ preventScroll: true });
      }
    }
    function lbOpen(button) {
      if (lightbox.open || lightbox.hasAttribute("open")) {
        return;
      }
      lbClosing = false;
      lbTrigger = button;
      lbItems = lbGroup(button);
      if (lbBar) {
        lbBar.hidden = lbItems.length < 2;
      }
      var index = lbItems.indexOf(button);
      lbShow(index < 0 ? 0 : index);
      var thumb = lbCanAnimate() ? lbThumb(button) : null;
      if (thumb) {
        lightbox.classList.add("lb-opening");
      }
      if (typeof lightbox.showModal === "function") {
        lightbox.showModal();
      } else {
        lightbox.setAttribute("open", "");
      }
      document.body.classList.add("lightbox-open");
      if (lbClose) {
        lbClose.focus({ preventScroll: true });
      }
      if (thumb) {
        var target = lbImg.getBoundingClientRect();
        if (target.width > 0 && target.height > 0) {
          lbFly(
            thumb,
            { rect: target, radius: getComputedStyle(lbImg).borderRadius, position: "center" },
            true,
            function () {}
          );
        } else {
          lbStopMotion();
        }
      }
    }
    function lbFinishClose() {
      if (lightbox.open && typeof lightbox.close === "function") {
        lightbox.close();
      } else if (lightbox.hasAttribute("open")) {
        lightbox.removeAttribute("open");
        lbCleanup();
      }
    }
    function lbCloseFn() {
      if (lbClosing || !lightbox.hasAttribute("open")) {
        return;
      }
      ++lbRequest;
      lbPendingIndex = null;
      lbStopSlide();
      if (!lbCanAnimate()) {
        lbFinishClose();
        return;
      }
      var imageRect = lbGhost ? lbGhost.getBoundingClientRect() : lbImg.getBoundingClientRect();
      var imageRadius = lbGhost
        ? getComputedStyle(lbGhost).borderRadius
        : getComputedStyle(lbImg).borderRadius;
      lbStopMotion();
      lbClosing = true;
      if (!imageRect.width || !imageRect.height) {
        lbFinishClose();
        return;
      }
      var thumb = lbThumb(lbItems[lbIndex]);
      if (!thumb) {
        thumb = {
          rect: {
            left: imageRect.left + imageRect.width * 0.035,
            top: imageRect.top + imageRect.height * 0.035,
            width: imageRect.width * 0.93,
            height: imageRect.height * 0.93
          },
          radius: imageRadius,
          fade: true
        };
      }
      lightbox.classList.add("lb-closing");
      lbFly(
        { rect: imageRect, radius: imageRadius, position: "center" },
        thumb,
        false,
        lbFinishClose
      );
    }

    lightbox.addEventListener("close", lbCleanup);
    lightbox.addEventListener("cancel", function (event) {
      event.preventDefault();
      lbCloseFn();
    });
    if (lbClose) {
      lbClose.addEventListener("click", lbCloseFn);
    }
    if (lbPrev) {
      lbPrev.addEventListener("click", function () {
        lbNavigate(-1);
      });
    }
    if (lbNext) {
      lbNext.addEventListener("click", function () {
        lbNavigate(1);
      });
    }
    document.querySelectorAll("[data-lightbox]").forEach(function (button) {
      button.addEventListener("click", function () {
        lbOpen(button);
      });
    });
    lightbox.addEventListener("click", function (event) {
      if (
        event.target === lightbox ||
        (event.target.classList && event.target.classList.contains("lightbox-figure"))
      ) {
        lbCloseFn();
      }
    });
    document.addEventListener("keydown", function (event) {
      if (!lightbox.hasAttribute("open") && !lightbox.open) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        lbNavigate(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        lbNavigate(1);
      } else if (event.key === "Escape" && typeof lightbox.showModal !== "function") {
        event.preventDefault();
        lbCloseFn();
      }
    });
  }
})();
