(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  var header = document.getElementById("site-head");
  var hero = document.querySelector(".hero");
  var headerSentinel = document.querySelector(".hero-sentinel");
  var menu = document.getElementById("mobile-menu");
  var menuToggle = document.querySelector(".menu-toggle");
  var menuClose = menu ? menu.querySelector(".menu-close") : null;
  var navLinks = Array.prototype.slice.call(document.querySelectorAll("[data-nav]"));
  var sections = Array.prototype.slice.call(document.querySelectorAll("[data-section]"));

  /* header over hero: transparent, then solid after the photo */
  if (header && hero && "IntersectionObserver" in window) {
    var headerWatcher = new IntersectionObserver(
      function (entries) {
        var entry = entries[0];
        header.classList.toggle("is-solid", !entry.isIntersecting);
      },
      { rootMargin: "-72px 0px 0px 0px", threshold: 0 }
    );
    headerWatcher.observe(headerSentinel || hero);
  } else if (header) {
    header.classList.add("is-solid");
  }

  /* active nav link */
  function setActive(id) {
    navLinks.forEach(function (link) {
      if (link.getAttribute("href") === "#" + id) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }
  setActive("about");
  if ("IntersectionObserver" in window && sections.length) {
    var spy = new IntersectionObserver(
      function (entries) {
        var visible = entries
          .filter(function (entry) {
            return entry.isIntersecting;
          })
          .sort(function (a, b) {
            return b.intersectionRatio - a.intersectionRatio;
          })[0];
        if (visible) {
          setActive(visible.target.id);
        }
      },
      { rootMargin: "-34% 0px -56% 0px", threshold: 0 }
    );
    sections.forEach(function (section) {
      spy.observe(section);
    });
  }

  /* mobile menu dialog */
  var menuMotion = null;
  var menuClosing = false;
  var returnFocusOnClose = true;
  var afterMenuClose = null;

  function stopMenuMotion() {
    var motion = menuMotion;
    menuMotion = null;
    if (motion) {
      motion.cancel();
    }
    menu.classList.remove("menu-opening", "menu-closing");
  }

  function animateMenu(from, to, opening, done) {
    if (reduce.matches || typeof menu.animate !== "function") {
      done();
      return;
    }
    menu.classList.add(opening ? "menu-opening" : "menu-closing");
    try {
      var motion = menu.animate([from, to], {
        duration: opening ? 440 : 300,
        easing: opening ? "cubic-bezier(.22,1,.36,1)" : "cubic-bezier(.4,0,.2,1)",
        fill: "both"
      });
      menuMotion = motion;
      motion.onfinish = function () {
        if (menuMotion !== motion) {
          return;
        }
        stopMenuMotion();
        done();
      };
    } catch (error) {
      stopMenuMotion();
      done();
    }
  }

  function openMenu() {
    if (!menu || menu.hasAttribute("open") || menuClosing) {
      return;
    }
    stopMenuMotion();
    if (typeof menu.showModal === "function") {
      menu.showModal();
    } else {
      menu.setAttribute("open", "");
    }
    document.body.classList.add("menu-open");
    if (menuToggle) {
      menuToggle.setAttribute("aria-expanded", "true");
    }
    if (menuClose) {
      menuClose.focus();
    }
    animateMenu(
      { opacity: 0, transform: "translateY(-12px)" },
      { opacity: 1, transform: "translateY(0)" },
      true,
      function () {}
    );
  }

  function focusToggle() {
    if (!menuToggle) {
      return;
    }
    try {
      menuToggle.focus({ preventScroll: true });
    } catch (err) {
      menuToggle.focus();
    }
  }

  function cleanupMenu() {
    stopMenuMotion();
    menuClosing = false;
    document.body.classList.remove("menu-open");
    if (menuToggle) {
      menuToggle.setAttribute("aria-expanded", "false");
    }
    if (returnFocusOnClose) {
      focusToggle();
    }
    returnFocusOnClose = true;
    var callback = afterMenuClose;
    afterMenuClose = null;
    if (callback) {
      callback();
    }
  }

  function closeMenu(restoreFocus, done) {
    if (!menu || menuClosing || !menu.hasAttribute("open")) {
      return;
    }
    menuClosing = true;
    returnFocusOnClose = restoreFocus !== false;
    afterMenuClose = done || null;
    var style = getComputedStyle(menu);
    var from = { opacity: style.opacity, transform: style.transform };
    stopMenuMotion();
    animateMenu(from, { opacity: 0, transform: "translateY(-10px)" }, false, function () {
      if (menu.open && typeof menu.close === "function") {
        menu.close();
      } else {
        menu.removeAttribute("open");
        cleanupMenu();
      }
    });
  }

  if (menu && menuToggle) {
    menuToggle.addEventListener("click", openMenu);
    menuClose.addEventListener("click", function () {
      closeMenu(true);
    });
    menu.addEventListener("close", cleanupMenu);
    menu.addEventListener("cancel", function (event) {
      event.preventDefault();
      closeMenu(true);
    });
    menu.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function (event) {
        if (menuClosing) {
          event.preventDefault();
          return;
        }
        var href = link.getAttribute("href") || "";
        if (href.charAt(0) !== "#") {
          window.setTimeout(function () {
            closeMenu(false);
          }, 0);
          return;
        }
        var target = document.getElementById(href.slice(1));
        if (!target) {
          closeMenu(false);
          return;
        }
        event.preventDefault();
        closeMenu(false, function () {
          if (window.location.hash !== href) {
            window.location.hash = href;
          }
          target.scrollIntoView({ behavior: reduce.matches ? "auto" : "smooth", block: "start" });
          target.setAttribute("tabindex", "-1");
          try {
            target.focus({ preventScroll: true });
          } catch (err) {
            target.focus();
          }
        });
      });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") {
        return;
      }
      if (menu.open && typeof menu.showModal === "function") {
        return;
      }
      if (menu.hasAttribute("open")) {
        event.preventDefault();
        closeMenu(true);
      }
    });
  }
})();
