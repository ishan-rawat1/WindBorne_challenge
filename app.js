const BALLOON_API_BASE = "https://a.windbornesystems.com/treasure/";
const WEATHER_API_KEY = "71a6f953b1b0e51375f65925c34793ef";
const WEATHER_API_BASE = "https://api.openweathermap.org/data/2.5/weather";

let map;
let markers = [];
let currentTimeIndex = 0;

function initMap() {
  map = L.map("map").setView([20, 0], 2);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors",
    maxZoom: 19,
  }).addTo(map);
}

// Fetch balloon data with error handling
async function fetchBalloonData(hoursAgo = 0) {
  const url = `${BALLOON_API_BASE}${String(hoursAgo).padStart(2, "0")}.json`;

  try {
    // Try direct fetch first, use CORS proxy as fallback
    let response;
    try {
      response = await fetch(url, { mode: "cors" });
    } catch (corsError) {
      const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(url)}`;
      response = await fetch(proxyUrl);
    }

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    if (!Array.isArray(data)) {
      throw new Error("Invalid data format: expected array");
    }

    const validData = data.filter((entry) => {
      if (!Array.isArray(entry) || entry.length !== 3) return false;
      const [lat, lon, alt] = entry;

      return (
        typeof lat === "number" &&
        typeof lon === "number" &&
        typeof alt === "number" &&
        lat >= -90 &&
        lat <= 90 &&
        lon >= -180 &&
        lon <= 180 &&
        alt > 0 &&
        alt < 50 &&
        !isNaN(lat) &&
        !isNaN(lon) &&
        !isNaN(alt)
      );
    });

    return validData;
  } catch (error) {
    console.error(`Error fetching balloon data for ${hoursAgo}h ago:`, error);
    return [];
  }
}

async function fetchWeatherData(lat, lon) {
  try {
    const url = `${WEATHER_API_BASE}?lat=${lat}&lon=${lon}&appid=${WEATHER_API_KEY}&units=metric`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Weather API error: ${response.status}`);
    }

    const data = await response.json();

    return {
      temp: Math.round(data.main.temp),
      description: data.weather[0].description,
      windSpeed: Math.round(data.wind.speed * 3.6),
      isMock: false,
    };
  } catch (error) {
    console.error("Error fetching weather data:", error);
    // Return demo data as fallback if API fails
    return {
      temp: Math.round(15 + Math.random() * 15),
      description: "Clear sky",
      windSpeed: Math.round(Math.random() * 20),
      isMock: true,
    };
  }
}

function getAltitudeColor(altitude) {
  if (altitude < 5) return "#3498db";
  if (altitude < 10) return "#2ecc71";
  if (altitude < 15) return "#f39c12";
  return "#e74c3c";
}

function createBalloonIcon(altitude) {
  const color = getAltitudeColor(altitude);
  return L.divIcon({
    className: "balloon-marker",
    html: `<div style="background-color: ${color}; width: 12px; height: 12px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 4px rgba(0,0,0,0.3);"></div>`,
    iconSize: [12, 12],
    iconAnchor: [6, 6],
  });
}

async function updateMap(balloonData) {
  markers.forEach((marker) => map.removeLayer(marker));
  markers = [];

  document.getElementById("balloonCount").textContent = balloonData.length;

  if (balloonData.length === 0) {
    document.getElementById("avgAltitude").textContent = "N/A";
    document.getElementById("dataStatus").textContent = "No valid data";
    return;
  }

  const avgAlt =
    balloonData.reduce((sum, b) => sum + b[2], 0) / balloonData.length;
  document.getElementById("avgAltitude").textContent = `${avgAlt.toFixed(
    2
  )} km`;
  document.getElementById("dataStatus").textContent = "Active";

  const sampleSize = Math.min(20, balloonData.length);
  const sampledIndices = new Set();

  while (sampledIndices.size < sampleSize) {
    sampledIndices.add(Math.floor(Math.random() * balloonData.length));
  }

  for (let i = 0; i < balloonData.length; i++) {
    const [lat, lon, altitude] = balloonData[i];

    const icon = createBalloonIcon(altitude);
    const marker = L.marker([lat, lon], { icon });

    if (sampledIndices.has(i)) {
      const weather = await fetchWeatherData(lat, lon);

      if (weather) {
        const mockNote = weather.isMock
          ? "<br><em>(Demo weather data - add API key for real data)</em>"
          : "";
        marker.bindPopup(`
                    <div class="popup-content">
                        <h4>Balloon #${i + 1}</h4>
                        <p><strong>Position:</strong> ${lat.toFixed(
                          2
                        )}°, ${lon.toFixed(2)}°</p>
                        <p><strong>Altitude:</strong> ${altitude.toFixed(
                          2
                        )} km</p>
                        <hr>
                        <p><strong>Temperature:</strong> ${weather.temp}°C</p>
                        <p><strong>Conditions:</strong> ${
                          weather.description
                        }</p>
                        <p><strong>Wind Speed:</strong> ${
                          weather.windSpeed
                        } km/h</p>
                        ${mockNote}
                    </div>
                `);
      } else {
        marker.bindPopup(`
                    <div class="popup-content">
                        <h4>Balloon #${i + 1}</h4>
                        <p><strong>Position:</strong> ${lat.toFixed(
                          2
                        )}°, ${lon.toFixed(2)}°</p>
                        <p><strong>Altitude:</strong> ${altitude.toFixed(
                          2
                        )} km</p>
                    </div>
                `);
      }
    } else {
      marker.bindPopup(`
                <div class="popup-content">
                    <h4>Balloon #${i + 1}</h4>
                    <p><strong>Position:</strong> ${lat.toFixed(
                      2
                    )}°, ${lon.toFixed(2)}°</p>
                    <p><strong>Altitude:</strong> ${altitude.toFixed(2)} km</p>
                    <p><em>Click a highlighted balloon for weather data</em></p>
                </div>
            `);
    }

    marker.addTo(map);
    markers.push(marker);
  }
}

async function handleTimeChange(hoursAgo) {
  currentTimeIndex = hoursAgo;

  const timeDisplay = hoursAgo === 0 ? "Current (0h)" : `${hoursAgo}h ago`;
  document.getElementById("timeDisplay").textContent = timeDisplay;
  document.getElementById("dataStatus").textContent = "Loading...";

  const balloonData = await fetchBalloonData(hoursAgo);
  await updateMap(balloonData);
}

async function init() {
  initMap();

  const slider = document.getElementById("timeSlider");
  slider.addEventListener("input", (e) => {
    handleTimeChange(parseInt(e.target.value));
  });

  await handleTimeChange(0);

  setInterval(() => {
    if (currentTimeIndex === 0) {
      handleTimeChange(0);
    }
  }, 5 * 60 * 1000);
}

document.addEventListener("DOMContentLoaded", init);
