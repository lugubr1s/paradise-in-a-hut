(function () {
  "use strict";

  /* form */
  var form = document.getElementById("booking-form");
  var status = document.getElementById("form-status");
  var dateIn = document.getElementById("date-in");
  var dateOut = document.getElementById("date-out");

  function todayISO() {
    var now = new Date();
    return (
      now.getFullYear() +
      "-" +
      String(now.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(now.getDate()).padStart(2, "0")
    );
  }
  function addDays(iso, days) {
    var parts = iso.split("-").map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2] + days);
    return (
      date.getFullYear() +
      "-" +
      String(date.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(date.getDate()).padStart(2, "0")
    );
  }
  function formatDate(iso) {
    var parts = iso.split("-");
    return parts[2] + "." + parts[1] + "." + parts[0];
  }
  function setError(id, message) {
    var field = document.getElementById(id);
    var error = document.getElementById(id + "-error");
    if (!field || !error) {
      return;
    }
    error.textContent = message;
    error.hidden = false;
    field.setAttribute("aria-invalid", "true");
    field.setAttribute(
      "aria-describedby",
      id === "comment" ? "comment-hint comment-error" : id + "-error"
    );
  }
  function clearError(id) {
    var field = document.getElementById(id);
    var error = document.getElementById(id + "-error");
    if (!field || !error) {
      return;
    }
    error.textContent = "";
    error.hidden = true;
    field.removeAttribute("aria-invalid");
  }

  function bookingDateBounds() {
    var today = todayISO();
    var lastDay = addDays(today, 730);
    var lastArrival = addDays(lastDay, -1);
    var checkIn = dateIn.value;
    var firstDeparture =
      /^\d{4}-\d{2}-\d{2}$/.test(checkIn) && checkIn >= today && checkIn <= lastArrival
        ? addDays(checkIn, 1)
        : addDays(today, 1);
    return {
      today: today,
      lastDay: lastDay,
      lastArrival: lastArrival,
      firstDeparture: firstDeparture
    };
  }
  function updateBookingLimits() {
    var limits = bookingDateBounds();
    [
      [dateIn, "min", limits.today],
      [dateIn, "max", limits.lastArrival],
      [dateOut, "min", limits.firstDeparture],
      [dateOut, "max", limits.lastDay]
    ].forEach(function (entry) {
      if (entry[0].getAttribute(entry[1]) !== entry[2]) {
        entry[0].setAttribute(entry[1], entry[2]);
      }
    });
  }

  function bookingError(id) {
    var field = document.getElementById(id);
    var value = field.value;
    if (id === "name") {
      var trimmed = value.trim();
      if (
        trimmed.length < 2 ||
        trimmed.length > 80 ||
        !/^[\p{L}\p{M}][\p{L}\p{M} .'\u2019-]*$/u.test(trimmed) ||
        (trimmed.match(/\p{L}/gu) || []).length < 2
      ) {
        return "Введите имя (2–80 символов, без цифр и лишних знаков).";
      }
    } else if (id === "date-in" || id === "date-out") {
      var limits = bookingDateBounds();
      if (!value || field.validity.badInput || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return id === "date-in"
          ? "Укажите корректную дату заезда."
          : "Укажите корректную дату выезда.";
      }
      if (value < limits.today) {
        return "Дата не может быть в прошлом.";
      }
      if (value > (id === "date-in" ? limits.lastArrival : limits.lastDay)) {
        return "Выберите дату в пределах ближайших двух лет.";
      }
      if (id === "date-out" && value < limits.firstDeparture) {
        return "Дата выезда должна быть позже даты заезда.";
      }
    } else if (id === "guests") {
      var count = Number(value);
      if (!/^\d+$/.test(value) || !Number.isInteger(count) || count < 1 || count > 20) {
        return "Введите целое число гостей от 1 до 20.";
      }
    } else if (id === "comment" && value.length > 500) {
      return "Комментарий не должен быть длиннее 500 символов.";
    }
    return "";
  }

  function validateBookingField(id) {
    var message = bookingError(id);
    if (message) {
      setError(id, message);
    } else {
      clearError(id);
    }
    return !message;
  }

  if (dateIn && dateOut) {
    updateBookingLimits();
    [dateIn, dateOut].forEach(function (field) {
      field.addEventListener("focus", updateBookingLimits);
    });
    dateIn.addEventListener("blur", function () {
      updateBookingLimits();
      if (dateOut.value || dateOut.hasAttribute("aria-invalid")) {
        validateBookingField("date-out");
      }
    });
    dateOut.addEventListener("blur", updateBookingLimits);
  }

  if (form) {
    var bookingFields = ["name", "date-in", "date-out", "guests", "comment"];
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      updateBookingLimits();
      var name = document.getElementById("name");
      var guests = document.getElementById("guests");
      var comment = document.getElementById("comment");
      var firstInvalid = null;
      bookingFields.forEach(function (id) {
        if (!validateBookingField(id)) {
          firstInvalid = firstInvalid || document.getElementById(id);
        }
      });
      if (firstInvalid) {
        firstInvalid.focus();
        status.hidden = true;
        return;
      }
      var guestCount = Number(guests.value);

      var lines = [
        "Здравствуйте! Пишу с сайта «Рай в Шалаше».",
        "Имя: " + name.value.trim(),
        "Заезд: " + formatDate(dateIn.value),
        "Выезд: " + formatDate(dateOut.value),
        "Гостей: " + guestCount
      ];
      if (comment.value.trim()) {
        lines.push("Комментарий: " + comment.value.trim());
      }
      var url = "https://wa.me/79409539439?text=" + encodeURIComponent(lines.join("\n"));
      window.open(url, "_blank", "noopener");
      status.hidden = false;
      status.innerHTML =
        'Открыли WhatsApp с готовым сообщением. Если окно не появилось, <a href="' +
        url +
        '" target="_blank" rel="noopener">откройте чат вручную</a>.';
    });

    bookingFields.forEach(function (id) {
      var field = document.getElementById(id);
      if (field) {
        field.addEventListener("input", function () {
          status.hidden = true;
          if (field.hasAttribute("aria-invalid")) {
            if (field.type !== "date" || !bookingError(id)) {
              validateBookingField(id);
            }
          }
        });
        field.addEventListener("change", function () {
          status.hidden = true;
          if (field.type !== "date" || document.activeElement !== field || !bookingError(id)) {
            validateBookingField(id);
          }
        });
        if (field.type === "date") {
          field.addEventListener("blur", function () {
            if (field.value || field.validity.badInput || field.hasAttribute("aria-invalid")) {
              validateBookingField(id);
            }
          });
        }
      }
    });
  }
})();
