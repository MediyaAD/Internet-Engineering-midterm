// آدرس پایه سرویس‌های جست‌وجو و پیش‌بینی آب‌وهوا
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const CACHE_KEY = "weatherCityCache";
const CACHE_DURATION = 30 * 60 * 1000;
const UNIT_KEY = "weatherTemperatureUnit";
const RECENT_CITIES_KEY = "recentWeatherCities";
const MAX_RECENT_CITIES = 5;

// نگهداری واحد انتخاب‌شده و آخرین داده نمایش‌داده‌شده
let temperatureUnit = localStorage.getItem(UNIT_KEY) === "F" ? "F" : "C";
let displayedWeather = null;

// نگهداری عناصر صفحه برای دسترسی ساده‌تر در توابع
const elements = {
  form: document.getElementById("search-form"),
  input: document.getElementById("city-input"),
  searchButton: document.getElementById("search-button"),
  unitToggle: document.getElementById("unit-toggle"),
  searchMessage: document.getElementById("search-message"),
  searchResults: document.getElementById("search-results"),
  recentCities: document.getElementById("recent-cities"),
  recentCitiesSection: document.getElementById("recent-cities-section"),
  weatherSection: document.getElementById("weather-section"),
  pageMessage: document.getElementById("page-message"),
  cityLocation: document.getElementById("city-location"),
  currentIcon: document.getElementById("current-icon"),
  currentDescription: document.getElementById("current-description"),
  currentTemperature: document.getElementById("current-temperature"),
  currentTemperatureUnit: document.getElementById("current-temperature-unit"),
  feelsLikeTemperature: document.getElementById("feels-like-temperature"),
  feelsLikeUnit: document.getElementById("feels-like-unit"),
  humidityValue: document.getElementById("humidity-value"),
  windValue: document.getElementById("wind-value"),
  updatedAt: document.getElementById("updated-at"),
  forecastList: document.getElementById("forecast-list")
};

// نگاشت کدهای آب‌وهوا به توضیح فارسی و نماد بر اساس جدول 1
const weatherCodes = {
  0: { description: "صاف", icon: "☀️" },
  1: { description: "کمی ابری", icon: "🌤️" },
  2: { description: "نیمه‌ابری", icon: "⛅" },
  3: { description: "ابری", icon: "☁️" },
  45: { description: "مه", icon: "🌫️" },
  48: { description: "مه یخ‌زده", icon: "🌫️" },
  51: { description: "نم‌نم باران", icon: "🌦️" },
  53: { description: "نم‌نم باران", icon: "🌦️" },
  55: { description: "نم‌نم باران", icon: "🌧️" },
  56: { description: "باران یخ‌زده", icon: "🌧️" },
  57: { description: "باران یخ‌زده", icon: "🌧️" },
  61: { description: "باران", icon: "🌧️" },
  63: { description: "باران", icon: "🌧️" },
  65: { description: "باران شدید", icon: "🌧️" },
  66: { description: "باران یخ‌زده", icon: "🌧️" },
  67: { description: "باران یخ‌زده شدید", icon: "🌧️" },
  71: { description: "برف", icon: "🌨️" },
  73: { description: "برف", icon: "🌨️" },
  75: { description: "برف شدید", icon: "❄️" },
  77: { description: "دانه‌های برف", icon: "❄️" },
  80: { description: "رگبار باران", icon: "🌦️" },
  81: { description: "رگبار باران", icon: "🌧️" },
  82: { description: "رگبار شدید", icon: "🌧️" },
  85: { description: "رگبار برف", icon: "🌨️" },
  86: { description: "رگبار شدید برف", icon: "❄️" },
  95: { description: "رعدوبرق", icon: "⛈️" },
  96: { description: "رعدوبرق و تگرگ", icon: "⛈️" },
  99: { description: "رعدوبرق و تگرگ شدید", icon: "⛈️" }
};

// ثبت رویدادهای جست‌وجو و تغییر واحد دما
elements.form.addEventListener("submit", handleSearch);
elements.unitToggle.addEventListener("click", toggleTemperatureUnit);
updateUnitButton();
renderRecentCities();

// بازیابی آخرین شهر ذخیره‌شده هنگام باز شدن صفحه
window.addEventListener("DOMContentLoaded", restoreLastCity);

// ارسال درخواست جست‌وجوی شهر و نمایش نتایج
async function handleSearch(event) {
  event.preventDefault();

  const cityName = elements.input.value.trim();
  if (!cityName) {
    showSearchMessage("لطفاً نام شهر را وارد کنید.", true);
    return;
  }

  setSearchLoading(true);
  clearSearchResults();
  showSearchMessage("در حال جست‌وجوی شهر...");
  hidePageMessage();

  try {
    const url = `${GEOCODING_URL}?name=${encodeURIComponent(cityName)}&count=5&language=fa&format=json`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("جست‌وجوی شهر با خطا مواجه شد.");
    }

    const data = await response.json();

    if (!data.results || data.results.length === 0) {
      showSearchMessage("شهری با این نام پیدا نشد.", true);
      return;
    }

    showSearchMessage(data.results.length > 1
      ? "شهر موردنظر را از فهرست زیر انتخاب کنید."
      : "شهر پیدا شد.");

    if (data.results.length === 1) {
      await selectCity(data.results[0]);
      return;
    }

    renderSearchResults(data.results);
  } catch (error) {
    showSearchMessage("ارتباط با سرویس جست‌وجو برقرار نشد. لطفاً دوباره تلاش کنید.", true);
  } finally {
    setSearchLoading(false);
  }
}

// ساخت فهرست شهرهای پیدا شده برای انتخاب کاربر
function renderSearchResults(cities) {
  clearSearchResults();

  cities.forEach((city) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "result-button";

    const name = document.createElement("span");
    name.className = "result-name";
    name.textContent = city.name;

    const location = document.createElement("span");
    location.className = "result-location";
    location.textContent = [city.admin1, city.country].filter(Boolean).join("، ");

    button.append(name, location);
    button.addEventListener("click", () => selectCity(city));
    elements.searchResults.appendChild(button);
  });
}

// انتخاب شهر، بررسی حافظه موقت و دریافت اطلاعات آب‌وهوا
async function selectCity(city) {
  clearSearchResults();
  showSearchMessage("");
  hidePageMessage();

  const selectedCity = {
    id: city.id,
    name: city.name,
    country: city.country || "",
    admin1: city.admin1 || "",
    latitude: city.latitude,
    longitude: city.longitude,
    timezone: city.timezone || "auto"
  };

  // شهر انتخاب‌شده را برای دسترسی سریع در جست‌وجوهای بعدی ثبت می‌کنیم.
  saveRecentCity(selectedCity);

  const cachedData = getCachedData(selectedCity.id);

  if (cachedData && Date.now() - cachedData.savedAt < CACHE_DURATION) {
    renderWeather(selectedCity, cachedData.weather, true);
    return;
  }

  await loadWeather(selectedCity);
}

// دریافت اطلاعات آب‌وهوا از سرویس Open-Meteo
async function loadWeather(city) {
  setSearchLoading(true);
  showSearchMessage("در حال دریافت اطلاعات آب‌وهوا...");
  elements.weatherSection.hidden = true;

  try {
    const parameters = new URLSearchParams({
      latitude: city.latitude,
      longitude: city.longitude,
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      timezone: "auto",
      forecast_days: "7"
    });

    const response = await fetch(`${FORECAST_URL}?${parameters.toString()}`);

    if (!response.ok) {
      throw new Error("دریافت اطلاعات آب‌وهوا با خطا مواجه شد.");
    }

    const weather = await response.json();

    if (!weather.current || !weather.daily) {
      throw new Error("اطلاعات دریافتی کامل نیست.");
    }

    saveCachedData(city, weather);
    renderWeather(city, weather, false);
    showSearchMessage("");
  } catch (error) {
    // اگر درخواست ناموفق بود، در صورت وجود نسخه قبلی همان شهر آن را نمایش می‌دهیم.
    const olderData = getCachedData(city.id);

    if (olderData && olderData.weather) {
      renderWeather(city, olderData.weather, true, true);
      showPageMessage(
        "ارتباط با سرویس برقرار نشد؛ اطلاعات ذخیره‌شده قبلی این شهر نمایش داده شده است.",
        true
      );
      showSearchMessage("به دلیل مشکل ارتباط، داده قدیمی نمایش داده می‌شود.", true);
    } else {
      showPageMessage("دریافت اطلاعات آب‌وهوا امکان‌پذیر نیست. لطفاً اتصال اینترنت را بررسی و دوباره تلاش کنید.", true);
      showSearchMessage("دریافت اطلاعات آب‌وهوا ناموفق بود.", true);
    }
  } finally {
    setSearchLoading(false);
  }
}

// نمایش اطلاعات فعلی و پیش‌بینی هفت روزه در صفحه
function renderWeather(city, weather, fromCache, isStale = false) {
  const current = weather.current;
  const currentCondition = getWeatherInfo(current.weather_code);

  elements.cityLocation.textContent = [city.name, city.admin1, city.country]
    .filter(Boolean)
    .join("، ");
  elements.currentIcon.textContent = currentCondition.icon;
  elements.currentDescription.textContent = currentCondition.description;
  displayedWeather = weather;
  updateTemperatureDisplay(weather);
  elements.humidityValue.textContent = `${formatNumber(current.relative_humidity_2m)}٪`;
  elements.windValue.textContent = `${formatNumber(current.wind_speed_10m)} کیلومتر بر ساعت`;

  const isDay = Number(current.is_day) === 1;
  document.body.classList.toggle("is-day", isDay);
  document.body.classList.toggle("is-night", !isDay);

  const updateTime = current.time
    ? new Date(current.time).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" })
    : "";
  let updateLabel = "";
  if (isStale) {
    updateLabel = " — داده قدیمی (به‌روزرسانی ناموفق)";
  } else if (fromCache) {
    updateLabel = " — از حافظه موقت";
  }

  elements.updatedAt.textContent = updateTime
    ? `آخرین به‌روزرسانی: ${updateTime}${updateLabel}`
    : (isStale ? "داده قدیمی (به‌روزرسانی ناموفق)" : "");

  elements.weatherSection.hidden = false;
  hidePageMessage();
}

// تبدیل مقدار دما بر اساس واحد انتخاب‌شده بدون درخواست دوباره از سرویس
function convertTemperature(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return null;
  return temperatureUnit === "F" ? (numericValue * 9 / 5) + 32 : numericValue;
}

// قالب‌بندی دمای فعلی، دمای احساسی و پیش‌بینی روزانه
function formatTemperature(value) {
  const convertedValue = convertTemperature(value);
  return convertedValue === null ? "—" : formatNumber(convertedValue);
}

// به‌روزرسانی تمام دماهای صفحه با واحد انتخاب‌شده
function updateTemperatureDisplay(weather) {
  if (!weather) return;

  const unitLabel = `°${temperatureUnit}`;
  elements.currentTemperature.textContent = formatTemperature(weather.current.temperature_2m);
  elements.feelsLikeTemperature.textContent = formatTemperature(weather.current.apparent_temperature);
  elements.currentTemperatureUnit.textContent = unitLabel;
  elements.feelsLikeUnit.textContent = unitLabel;
  renderForecast(weather.daily);
}

// تغییر واحد دما و ذخیره انتخاب کاربر در مرورگر
function toggleTemperatureUnit() {
  temperatureUnit = temperatureUnit === "C" ? "F" : "C";
  try {
    localStorage.setItem(UNIT_KEY, temperatureUnit);
  } catch (error) {
    // تغییر واحد در همین نوبت نیز بدون ذخیره‌سازی قابل استفاده است.
  }

  updateUnitButton();
  updateTemperatureDisplay(displayedWeather);
}

// نمایش واحد مقصد روی دکمه تبدیل
function updateUnitButton() {
  const nextUnit = temperatureUnit === "C" ? "F" : "C";
  elements.unitToggle.textContent = `تبدیل به °${nextUnit}`;
  elements.unitToggle.setAttribute("aria-label", `تبدیل واحد دما به ${nextUnit === "F" ? "فارنهایت" : "سلسیوس"}`);
}

// ساخت کارت‌های پیش‌بینی روزانه از داده‌های دریافتی
function renderForecast(daily) {
  elements.forecastList.replaceChildren();

  daily.time.forEach((date, index) => {
    const condition = getWeatherInfo(daily.weather_code[index]);
    const isToday = index === 0;
    const dayName = isToday
      ? "امروز"
      : new Date(`${date}T12:00:00`).toLocaleDateString("fa-IR", { weekday: "long" });

    const card = document.createElement("article");
    card.className = "forecast-card";

    const day = document.createElement("span");
    day.className = "forecast-day";
    day.textContent = dayName;

    const icon = document.createElement("span");
    icon.className = "forecast-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = condition.icon;

    const description = document.createElement("span");
    description.className = "forecast-description";
    description.textContent = condition.description;

    const temperatures = document.createElement("div");
    temperatures.className = "forecast-temperatures";

    const max = document.createElement("span");
    max.className = "forecast-max";
    max.textContent = `${formatTemperature(daily.temperature_2m_max[index])}°${temperatureUnit}`;

    const min = document.createElement("span");
    min.className = "forecast-min";
    min.textContent = `${formatTemperature(daily.temperature_2m_min[index])}°${temperatureUnit}`;

    temperatures.append(max, min);

    const rain = document.createElement("span");
    rain.className = "forecast-rain";
    rain.textContent = `احتمال بارش: ${formatNumber(daily.precipitation_probability_max[index])}٪`;

    card.append(day, icon, description, temperatures, rain);
    elements.forecastList.appendChild(card);
  });
}

// برگرداندن توضیح و نماد متناظر با کد وضعیت آب‌وهوا
function getWeatherInfo(code) {
  return weatherCodes[code] || { description: "نامشخص", icon: "❔" };
}

// تبدیل اعداد به قالب فارسی با یک رقم اعشار
function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "—";
  }

  return new Intl.NumberFormat("fa-IR", {
    maximumFractionDigits: 1
  }).format(value);
}

// خواندن داده ذخیره‌شده برای یک شناسه مشخص شهر
function getCachedData(cityId) {
  try {
    const savedData = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
    return savedData[cityId] || null;
  } catch (error) {
    return null;
  }
}

// ذخیره مشخصات شهر، پاسخ آب‌وهوا و زمان دریافت آن
function saveCachedData(city, weather) {
  try {
    const savedData = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
    savedData[city.id] = {
      city,
      weather,
      savedAt: Date.now()
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(savedData));
    localStorage.setItem("lastWeatherCityId", String(city.id));
  } catch (error) {
    // در صورت پر بودن حافظه مرورگر، نمایش اطلاعات همچنان ادامه پیدا می‌کند.
  }
}

// ذخیره حداکثر پنج شهر اخیر در حافظه مرورگر
function saveRecentCity(city) {
  try {
    const savedCities = JSON.parse(localStorage.getItem(RECENT_CITIES_KEY) || "[]");
    const updatedCities = [
      city,
      ...savedCities.filter((item) => String(item.id) !== String(city.id))
    ].slice(0, MAX_RECENT_CITIES);

    localStorage.setItem(RECENT_CITIES_KEY, JSON.stringify(updatedCities));
    renderRecentCities(updatedCities);
  } catch (error) {
    // در صورت در دسترس نبودن حافظه مرورگر، عملکرد جست‌وجوی اصلی ادامه پیدا می‌کند.
  }
}

// نمایش دکمه‌های شهرهای اخیر زیر فرم جست‌وجو
function renderRecentCities(cities = null) {
  if (!elements.recentCities) return;

  let recentCities = cities;
  if (!recentCities) {
    try {
      recentCities = JSON.parse(localStorage.getItem(RECENT_CITIES_KEY) || "[]");
    } catch (error) {
      recentCities = [];
    }
  }

  if (!Array.isArray(recentCities)) recentCities = [];
  elements.recentCities.replaceChildren();
  elements.recentCitiesSection.hidden = !recentCities.length;

  recentCities.forEach((city) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "recent-city-button";
    button.textContent = [city.name, city.country].filter(Boolean).join("، ");
    button.title = `نمایش آب‌وهوای ${city.name}`;
    button.addEventListener("click", () => {
      elements.input.value = city.name;
      selectCity(city);
    });
    elements.recentCities.appendChild(button);
  });
}

// بازیابی آخرین شهر و نمایش داده معتبر ذخیره‌شده یا دریافت اطلاعات تازه
async function restoreLastCity() {
  try {
    const lastCityId = localStorage.getItem("lastWeatherCityId");
    if (!lastCityId) return;

    const cachedData = getCachedData(lastCityId);
    if (!cachedData || !cachedData.city) return;

    elements.input.value = cachedData.city.name;

    if (Date.now() - cachedData.savedAt < CACHE_DURATION) {
      renderWeather(cachedData.city, cachedData.weather, true);
    } else {
      await loadWeather(cachedData.city);
    }
  } catch (error) {
    showPageMessage("بازیابی اطلاعات قبلی انجام نشد. نام شهر را جست‌وجو کنید.", true);
  }
}

// نمایش پیام مربوط به جست‌وجو
function showSearchMessage(message, isError = false) {
  elements.searchMessage.textContent = message;
  elements.searchMessage.classList.toggle("error", isError);
}

// نمایش پیام عمومی صفحه
function showPageMessage(message, isError = false) {
  elements.pageMessage.textContent = message;
  elements.pageMessage.classList.toggle("error", isError);
  elements.pageMessage.hidden = false;
}

// پنهان کردن پیام عمومی صفحه پس از نمایش اطلاعات
function hidePageMessage() {
  elements.pageMessage.hidden = true;
}

// حذف نتایج جست‌وجوی قبلی
function clearSearchResults() {
  elements.searchResults.replaceChildren();
}

// غیرفعال کردن دکمه جست‌وجو هنگام انتظار برای پاسخ
function setSearchLoading(isLoading) {
  elements.searchButton.disabled = isLoading;
  elements.searchButton.textContent = isLoading ? "لطفاً صبر کنید..." : "جست‌وجو";
}
