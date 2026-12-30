(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* reviews carousel: 400ms eased slides, swipe and pausable autoplay */
  var reviewRail = document.querySelector(".review-grid");
  var reviewPrev = document.querySelector("[data-review-prev]");
  var reviewNext = document.querySelector("[data-review-next]");
  if (reviewRail && reviewPrev && reviewNext) {
    var reviewPanel = reviewRail.closest(".reviews > .shell") || reviewRail.parentElement;
    var reviewOriginals = Array.prototype.slice.call(
      reviewRail.querySelectorAll(".review:not([data-review-clone])")
    );
    var reviewCount = reviewOriginals.length;
    var reviewAll = reviewOriginals.slice();
    var REVIEW_SLIDE_MS = 400;
    var REVIEW_SLIDE_REDUCED_MS = 350;
    var REVIEW_AUTO_MS = 7200;
    var reviewCloneCount = reviewCount > 1 ? reviewCount : 0;
    var reviewLogical = 0;
    var reviewTargetIndex = reviewCloneCount;
    var reviewAnimId = null;
    var reviewAutoTimer = null;
    var reviewDrag = null;
    var reviewHoverPaused = false;
    var reviewVisible = false;
    var reviewIgnoreScrollUntil = 0;
    var reviewSettleTimer = null;
    var reviewResizeTimer = null;
    var reviewLastWidth = reviewRail.clientWidth;

    var reviewDialog = document.getElementById("review-dialog");
    var reviewDialogTrigger = null;
    var reviewDialogClosing = false;
    var reviewDialogCloseTimer = null;
    function reviewRefreshTruncation() {
      if (!reviewDialog) {
        return;
      }
      reviewAll.forEach(function (card) {
        var text = card.querySelector(".review-text"),
          more = card.querySelector(".review-more");
        if (!text || !more) {
          return;
        }
        var clipped = text.scrollHeight > text.clientHeight + 2;
        card.classList.toggle("is-truncated", clipped);
        more.hidden = !clipped;
      });
    }
    if (reviewDialog && typeof reviewDialog.showModal === "function") {
      reviewRail.classList.add("reviews-compact");
      reviewOriginals.forEach(function (card) {
        var more = document.createElement("button");
        more.className = "review-more";
        more.type = "button";
        more.textContent = "Читать полностью";
        more.setAttribute("aria-haspopup", "dialog");
        more.setAttribute("aria-controls", "review-dialog");
        card.appendChild(more);
      });
      reviewRail.addEventListener("click", function (event) {
        var more = event.target.closest(".review-more");
        if (!more || more.hidden || reviewDialog.open) {
          return;
        }
        var card = more.closest(".review");
        reviewDialogTrigger = more;
        reviewClearAuto();
        reviewYieldAnimation();
        reviewDialog.querySelector("#review-dialog-title").textContent =
          card.querySelector(".review-author").textContent;
        reviewDialog.querySelector("[data-review-dialog-date]").textContent =
          card.querySelector(".review-date").textContent;
        var stars = card.querySelector(".review-stars");
        var dialogStars = reviewDialog.querySelector("[data-review-dialog-stars]");
        dialogStars.textContent = stars ? stars.textContent : "";
        dialogStars.setAttribute("aria-label", stars ? stars.getAttribute("aria-label") || "" : "");
        var dialogText = reviewDialog.querySelector("[data-review-dialog-text]");
        dialogText.replaceChildren.apply(
          dialogText,
          Array.from(card.querySelector(".review-text").childNodes).map(function (node) {
            return node.cloneNode(true);
          })
        );
        reviewDialogClosing = false;
        reviewDialog.classList.remove("is-visible", "is-closing");
        reviewDialog.showModal();
        dialogText.scrollTop = 0;
        document.body.classList.add("review-dialog-open");
        reviewDialog.querySelector(".review-dialog-close").focus({ preventScroll: true });
        getComputedStyle(reviewDialog).opacity;
        getComputedStyle(reviewDialog, "::backdrop").opacity;
        reviewDialog.classList.add("is-visible");
      });
      function finishReviewDialogClose() {
        clearTimeout(reviewDialogCloseTimer);
        reviewDialogCloseTimer = null;
        if (reviewDialog.open) {
          reviewDialog.close();
        }
      }
      function closeReviewDialog() {
        if (!reviewDialog.open || reviewDialogClosing) {
          return;
        }
        var opacity = Number(getComputedStyle(reviewDialog).opacity);
        reviewDialogClosing = true;
        reviewDialog.classList.add("is-closing");
        reviewDialog.classList.remove("is-visible");
        if (reduce.matches || opacity < 0.001) {
          finishReviewDialogClose();
        } else {
          reviewDialogCloseTimer = setTimeout(finishReviewDialogClose, 900);
        }
      }
      reviewDialog
        .querySelector(".review-dialog-close")
        .addEventListener("click", closeReviewDialog);
      reviewDialog.addEventListener("click", function (event) {
        if (event.target === reviewDialog) {
          closeReviewDialog();
        }
      });
      reviewDialog.addEventListener("cancel", function (event) {
        event.preventDefault();
        closeReviewDialog();
      });
      reviewDialog.addEventListener("transitionend", function (event) {
        if (
          reviewDialogClosing &&
          event.target === reviewDialog &&
          !event.pseudoElement &&
          event.propertyName === "opacity"
        ) {
          finishReviewDialogClose();
        }
      });
      if (reduce.addEventListener) {
        reduce.addEventListener("change", function () {
          if (reduce.matches && reviewDialogClosing) {
            finishReviewDialogClose();
          }
        });
      }
      reviewDialog.addEventListener("close", function () {
        if (reviewDialog.open) {
          return;
        }
        clearTimeout(reviewDialogCloseTimer);
        reviewDialogCloseTimer = null;
        reviewDialogClosing = false;
        reviewDialog.classList.remove("is-visible", "is-closing");
        document.body.classList.remove("review-dialog-open");
        var trigger = reviewDialogTrigger;
        reviewDialogTrigger = null;
        if (trigger && !trigger.closest("[data-review-clone]")) {
          trigger.focus({ preventScroll: true });
        } else {
          reviewNext.focus({ preventScroll: true });
        }
        reviewSchedule();
      });
    }

    function reviewMod(value, size) {
      return ((value % size) + size) % size;
    }
    function reviewSnapPad() {
      var pad = parseFloat(window.getComputedStyle(reviewRail).scrollPaddingLeft);
      return isFinite(pad) ? pad : 0;
    }
    function reviewTargetFor(index) {
      var card = reviewAll[index];
      if (!card) {
        return null;
      }
      return (
        card.getBoundingClientRect().left -
        reviewRail.getBoundingClientRect().left +
        reviewRail.scrollLeft -
        reviewSnapPad()
      );
    }
    function reviewCardWidth() {
      var card = reviewAll[reviewCloneCount] || reviewAll[0];
      return card ? card.getBoundingClientRect().width : reviewRail.clientWidth;
    }
    function reviewNearestIndex() {
      var position = reviewRail.scrollLeft;
      var best = reviewCloneCount;
      var bestDistance = Infinity;
      for (var i = 0; i < reviewAll.length; i++) {
        var target = reviewTargetFor(i);
        if (target === null) {
          continue;
        }
        var distance = Math.abs(target - position);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = i;
        }
      }
      return best;
    }
    function reviewNormalize() {
      if (!reviewCount) {
        return;
      }
      var logical = reviewMod(reviewTargetIndex - reviewCloneCount, reviewCount);
      var canonical = reviewCloneCount + logical;
      if (canonical !== reviewTargetIndex) {
        reviewIgnoreScrollUntil = performance.now() + 120;
        reviewTargetIndex = canonical;
        reviewRail.scrollLeft = reviewTargetFor(canonical);
      }
      reviewLogical = logical;
    }
    function reviewEase(t) {
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }
    function reviewClearAuto() {
      if (reviewAutoTimer !== null) {
        clearTimeout(reviewAutoTimer);
        reviewAutoTimer = null;
      }
    }
    function reviewAutoAllowed() {
      if (!reviewVisible || document.hidden || (reviewDialog && reviewDialog.open)) {
        return false;
      }
      if (reviewHoverPaused || reviewDrag || reviewAnimId !== null) {
        return false;
      }
      return true;
    }
    function reviewSchedule() {
      reviewClearAuto();
      if (!reviewAutoAllowed()) {
        return;
      }
      reviewAutoTimer = window.setTimeout(function () {
        reviewAutoTimer = null;
        if (!reviewAutoAllowed()) {
          return;
        }
        reviewGo(1);
      }, REVIEW_AUTO_MS);
    }
    function reviewFinishSlide(index) {
      if (reviewAnimId !== null) {
        cancelAnimationFrame(reviewAnimId);
        reviewAnimId = null;
      }
      reviewRail.classList.remove("is-animating");
      reviewIgnoreScrollUntil = performance.now() + 100;
      reviewTargetIndex = index;
      reviewNormalize();
      reviewSchedule();
    }
    function reviewAnimateTo(index) {
      if (index < 0 || index >= reviewAll.length) {
        reviewSchedule();
        return;
      }
      reviewClearAuto();
      if (reviewAnimId !== null) {
        cancelAnimationFrame(reviewAnimId);
        reviewAnimId = null;
      }
      reviewRail.classList.remove("is-animating");
      reviewTargetIndex = index;
      var target = reviewTargetFor(index);
      var start = reviewRail.scrollLeft;
      if (target === null) {
        return;
      }
      if (Math.abs(target - start) < 1) {
        reviewIgnoreScrollUntil = performance.now() + 100;
        reviewRail.scrollLeft = target;
        reviewFinishSlide(index);
        return;
      }
      var duration = reduce.matches ? REVIEW_SLIDE_REDUCED_MS : REVIEW_SLIDE_MS;
      reviewRail.classList.add("is-animating");
      var startTime = performance.now();
      var delta = target - start;
      function frame(now) {
        var progress = Math.min(1, Math.max(0, (now - startTime) / duration));
        reviewRail.scrollLeft = start + delta * reviewEase(progress);
        if (progress < 1) {
          reviewAnimId = requestAnimationFrame(frame);
        } else {
          reviewRail.scrollLeft = target;
          reviewAnimId = null;
          reviewFinishSlide(index);
        }
      }
      reviewAnimId = requestAnimationFrame(frame);
    }
    function reviewGo(direction) {
      var base;
      if (reviewAnimId !== null) {
        base = reviewTargetIndex;
      } else {
        base = reviewNearestIndex();
        reviewTargetIndex = base;
      }
      var next = base + direction;
      if (next < 0 || next >= reviewAll.length) {
        reviewSchedule();
        return;
      }
      reviewAnimateTo(next);
    }

    /* Clone the set on both sides for seamless looping. Clones are inert and hidden from AT. */
    if (reviewCount > 1) {
      var reviewBefore = document.createDocumentFragment();
      var reviewAfter = document.createDocumentFragment();
      reviewOriginals.forEach(function (card) {
        var beforeClone = card.cloneNode(true);
        beforeClone.setAttribute("data-review-clone", "true");
        beforeClone.setAttribute("aria-hidden", "true");
        beforeClone.querySelectorAll("button,a").forEach(function (control) {
          control.tabIndex = -1;
        });
        reviewBefore.appendChild(beforeClone);
        var afterClone = card.cloneNode(true);
        afterClone.setAttribute("data-review-clone", "true");
        afterClone.setAttribute("aria-hidden", "true");
        afterClone.querySelectorAll("button,a").forEach(function (control) {
          control.tabIndex = -1;
        });
        reviewAfter.appendChild(afterClone);
      });
      reviewRail.insertBefore(reviewBefore, reviewOriginals[0]);
      reviewRail.appendChild(reviewAfter);
      reviewAll = Array.prototype.slice.call(reviewRail.querySelectorAll(".review"));
    }
    reviewTargetIndex = reviewCloneCount + reviewLogical;
    reviewRail.scrollLeft = reviewTargetFor(reviewTargetIndex) || 0;
    reviewRefreshTruncation();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(reviewRefreshTruncation);
    }
    window.addEventListener("resize", reviewRefreshTruncation);

    function reviewYieldAnimation() {
      if (reviewAnimId !== null) {
        cancelAnimationFrame(reviewAnimId);
        reviewAnimId = null;
        reviewRail.classList.remove("is-animating");
      }
    }

    /* Buttons: next moves content left, previous moves content right. */
    reviewPrev.addEventListener("click", function () {
      reviewGo(-1);
    });
    reviewNext.addEventListener("click", function () {
      reviewGo(1);
    });

    /* Pause on hover, pointer interaction and native scroll. */
    reviewPanel.addEventListener("pointerenter", function (event) {
      if (event.pointerType === "mouse" || event.pointerType === "pen") {
        reviewHoverPaused = true;
        reviewClearAuto();
      }
    });
    reviewPanel.addEventListener("pointerleave", function (event) {
      if (event.pointerType === "mouse" || event.pointerType === "pen") {
        reviewHoverPaused = false;
        reviewSchedule();
      }
    });
    /* Touch and mouse swipe: follow the pointer, then snap one card in the swipe direction. */
    var reviewCanDrag = !!window.PointerEvent && reviewCount > 1;
    if (reviewCanDrag) {
      reviewRail.classList.add("has-drag");
      reviewRail.addEventListener("pointerdown", function (event) {
        if (event.pointerType === "mouse" && event.button !== 0) {
          return;
        }
        if (event.isPrimary === false || reviewDrag) {
          return;
        }
        if (event.target && event.target.closest && event.target.closest("a,button")) {
          return;
        }
        reviewClearAuto();
        reviewDrag = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startScroll: reviewRail.scrollLeft,
          active: false,
          baseIndex: reviewNearestIndex(),
          lastX: event.clientX,
          lastTime: performance.now(),
          velocity: 0
        };
      });
      window.addEventListener(
        "pointermove",
        function (event) {
          if (!reviewDrag || event.pointerId !== reviewDrag.id) {
            return;
          }
          var drag = reviewDrag;
          var dx = event.clientX - drag.startX;
          var dy = event.clientY - drag.startY;
          if (!drag.active) {
            if (Math.abs(dx) < 6 && Math.abs(dy) < 6) {
              return;
            }
            if (Math.abs(dy) > Math.abs(dx)) {
              reviewDrag = null;
              reviewSchedule();
              return;
            }
            drag.active = true;
            reviewYieldAnimation();
            drag.startX = event.clientX;
            drag.startY = event.clientY;
            drag.startScroll = reviewRail.scrollLeft;
            drag.lastX = event.clientX;
            drag.lastTime = performance.now();
            drag.velocity = 0;
            drag.baseIndex = reviewNearestIndex();
            reviewRail.classList.add("is-dragging");
            try {
              reviewRail.setPointerCapture(event.pointerId);
            } catch (err) {}
            try {
              if (window.getSelection) {
                window.getSelection().removeAllRanges();
              }
            } catch (err) {}
            return;
          }
          var now = performance.now();
          var dt = now - drag.lastTime;
          if (dt > 0) {
            var instant = (event.clientX - drag.lastX) / dt;
            drag.velocity = drag.velocity * 0.6 + instant * 0.4;
            drag.lastX = event.clientX;
            drag.lastTime = now;
          }
          reviewRail.scrollLeft = drag.startScroll - (event.clientX - drag.startX);
        },
        { passive: true }
      );
      window.addEventListener(
        "pointerup",
        function (event) {
          if (!reviewDrag || event.pointerId !== reviewDrag.id) {
            return;
          }
          var drag = reviewDrag;
          reviewDrag = null;
          try {
            if (reviewRail.hasPointerCapture && reviewRail.hasPointerCapture(event.pointerId)) {
              reviewRail.releasePointerCapture(event.pointerId);
            }
          } catch (err) {}
          if (!drag.active) {
            reviewSchedule();
            return;
          }
          reviewRail.classList.remove("is-dragging");
          var dx = event.clientX - drag.startX;
          var threshold = Math.max(36, Math.min(72, reviewCardWidth() * 0.18));
          var direction = 0;
          if (dx <= -threshold || drag.velocity <= -0.35) {
            direction = 1;
          } else if (dx >= threshold || drag.velocity >= 0.35) {
            direction = -1;
          }
          var target = direction ? drag.baseIndex + direction : reviewNearestIndex();
          target = Math.max(0, Math.min(reviewAll.length - 1, target));
          reviewAnimateTo(target);
        },
        { passive: true }
      );
      window.addEventListener("pointercancel", function (event) {
        if (!reviewDrag || event.pointerId !== reviewDrag.id) {
          return;
        }
        var drag = reviewDrag;
        reviewDrag = null;
        reviewRail.classList.remove("is-dragging");
        if (drag.active) {
          reviewAnimateTo(reviewNearestIndex());
        } else {
          reviewSchedule();
        }
      });
    }

    /* Trackpads and horizontal wheels still scroll natively; settle to the nearest card. */
    reviewRail.addEventListener(
      "wheel",
      function (event) {
        if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey) {
          reviewYieldAnimation();
          reviewClearAuto();
        }
      },
      { passive: true }
    );
    reviewRail.addEventListener(
      "scroll",
      function () {
        if (reviewAnimId !== null || (reviewDrag && reviewDrag.active)) {
          return;
        }
        if (performance.now() < reviewIgnoreScrollUntil) {
          return;
        }
        reviewClearAuto();
        clearTimeout(reviewSettleTimer);
        reviewSettleTimer = window.setTimeout(function () {
          reviewSettleTimer = null;
          if (reviewAnimId !== null || (reviewDrag && reviewDrag.active)) {
            return;
          }
          reviewTargetIndex = reviewNearestIndex();
          reviewNormalize();
          reviewSchedule();
        }, 140);
      },
      { passive: true }
    );

    /* Autoplay only while the rail is on screen. */
    if ("IntersectionObserver" in window) {
      var reviewObserver = new IntersectionObserver(
        function (entries) {
          reviewVisible = entries[0].isIntersecting;
          if (reviewVisible) {
            reviewSchedule();
          } else {
            reviewClearAuto();
          }
        },
        { threshold: 0.2 }
      );
      reviewObserver.observe(reviewRail);
    } else {
      reviewVisible = true;
      reviewSchedule();
    }
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        reviewClearAuto();
      } else {
        reviewSchedule();
      }
    });

    /* Re-align to the same logical card after a responsive width change. */
    window.addEventListener("resize", function () {
      clearTimeout(reviewResizeTimer);
      reviewResizeTimer = window.setTimeout(function () {
        if (reviewRail.clientWidth === reviewLastWidth) {
          return;
        }
        reviewLastWidth = reviewRail.clientWidth;
        reviewYieldAnimation();
        var logical = reviewLogical;
        reviewIgnoreScrollUntil = performance.now() + 200;
        reviewTargetIndex = reviewCloneCount + logical;
        var target = reviewTargetFor(reviewTargetIndex);
        if (target !== null) {
          reviewRail.scrollLeft = target;
        }
        reviewSchedule();
      }, 140);
    });

    function reviewOnMotionChange() {
      reviewSchedule();
    }
    if (reduce.addEventListener) {
      reduce.addEventListener("change", reviewOnMotionChange);
    } else if (reduce.addListener) {
      reduce.addListener(reviewOnMotionChange);
    }
    reviewSchedule();
  }
})();
