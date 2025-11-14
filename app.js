// Configuration
const BALLOON_API_BASE = 'https://a.windbornesystems.com/treasure/';
const WEATHER_API_KEY = 'YOUR_OPENWEATHERMAP_API_KEY'; // User will need to add their own
const WEATHER_API_BASE = 'https://api.openweathermap.org/data/2.5/weather';

// Global state
let map;
let markers = [];
let currentTimeIndex = 0;

// Initialize the map
function initMap() {
    map = L.map('map').setView([20, 0], 2);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);
}

// Fetch balloon data with error handling
async function fetchBalloonData(hoursAgo = 0) {
    const url = `${BALLOON_API_BASE}${String(hoursAgo).padStart(2, '0')}.json`;

    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();

        // Validate and clean data
        if (!Array.isArray(data)) {
            throw new Error('Invalid data format: expected array');
        }

        // Filter out corrupted entries
        const validData = data.filter(entry => {
            if (!Array.isArray(entry) || entry.length !== 3) return false;
            const [lat, lon, alt] = entry;

            // Validate lat/lon ranges and check for reasonable values
            return (
                typeof lat === 'number' &&
                typeof lon === 'number' &&
                typeof alt === 'number' &&
                lat >= -90 && lat <= 90 &&
                lon >= -180 && lon <= 180 &&
                alt > 0 && alt < 50 &&
                !isNaN(lat) && !isNaN(lon) && !isNaN(alt)
            );
        });

        return validData;
    } catch (error) {
        console.error(`Error fetching balloon data for ${hoursAgo}h ago:`, error);
        return [];
    }
}

// Fetch weather data for a location
async function fetchWeatherData(lat, lon) {
    // If no API key, return mock data
    if (WEATHER_API_KEY === 'YOUR_OPENWEATHERMAP_API_KEY') {
        return {
            temp: Math.round(15 + Math.random() * 15),
            description: 'Clear sky',
            windSpeed: Math.round(Math.random() * 20),
            isMock: true
        };
    }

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
            windSpeed: Math.round(data.wind.speed * 3.6), // Convert m/s to km/h
            isMock: false
        };
    } catch (error) {
        console.error('Error fetching weather data:', error);
        return null;
    }
}

// Get color based on altitude
function getAltitudeColor(altitude) {
    if (altitude < 5) return '#3498db'; // Low - Blue
    if (altitude < 10) return '#2ecc71'; // Medium - Green
    if (altitude < 15) return '#f39c12'; // High - Orange
    return '#e74c3c'; // Very high - Red
}

// Create custom marker icon
function createBalloonIcon(altitude) {
    const color = getAltitudeColor(altitude);
    return L.divIcon({
        className: 'balloon-marker',
        html: `<div style="background-color: ${color}; width: 12px; height: 12px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 4px rgba(0,0,0,0.3);"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6]
    });
}

// Update map with balloon data
async function updateMap(balloonData) {
    // Clear existing markers
    markers.forEach(marker => map.removeLayer(marker));
    markers = [];

    // Update stats
    document.getElementById('balloonCount').textContent = balloonData.length;

    if (balloonData.length === 0) {
        document.getElementById('avgAltitude').textContent = 'N/A';
        document.getElementById('dataStatus').textContent = 'No valid data';
        return;
    }

    const avgAlt = balloonData.reduce((sum, b) => sum + b[2], 0) / balloonData.length;
    document.getElementById('avgAltitude').textContent = `${avgAlt.toFixed(2)} km`;
    document.getElementById('dataStatus').textContent = 'Active';

    // Sample balloons for weather data (to avoid rate limits)
    const sampleSize = Math.min(20, balloonData.length);
    const sampledIndices = new Set();

    while (sampledIndices.size < sampleSize) {
        sampledIndices.add(Math.floor(Math.random() * balloonData.length));
    }

    // Add markers for all balloons
    for (let i = 0; i < balloonData.length; i++) {
        const [lat, lon, altitude] = balloonData[i];

        const icon = createBalloonIcon(altitude);
        const marker = L.marker([lat, lon], { icon });

        // Fetch weather data for sampled balloons
        if (sampledIndices.has(i)) {
            const weather = await fetchWeatherData(lat, lon);

            if (weather) {
                const mockNote = weather.isMock ? '<br><em>(Demo weather data - add API key for real data)</em>' : '';
                marker.bindPopup(`
                    <div class="popup-content">
                        <h4>Balloon #${i + 1}</h4>
                        <p><strong>Position:</strong> ${lat.toFixed(2)}°, ${lon.toFixed(2)}°</p>
                        <p><strong>Altitude:</strong> ${altitude.toFixed(2)} km</p>
                        <hr>
                        <p><strong>Temperature:</strong> ${weather.temp}°C</p>
                        <p><strong>Conditions:</strong> ${weather.description}</p>
                        <p><strong>Wind Speed:</strong> ${weather.windSpeed} km/h</p>
                        ${mockNote}
                    </div>
                `);
            } else {
                marker.bindPopup(`
                    <div class="popup-content">
                        <h4>Balloon #${i + 1}</h4>
                        <p><strong>Position:</strong> ${lat.toFixed(2)}°, ${lon.toFixed(2)}°</p>
                        <p><strong>Altitude:</strong> ${altitude.toFixed(2)} km</p>
                    </div>
                `);
            }
        } else {
            marker.bindPopup(`
                <div class="popup-content">
                    <h4>Balloon #${i + 1}</h4>
                    <p><strong>Position:</strong> ${lat.toFixed(2)}°, ${lon.toFixed(2)}°</p>
                    <p><strong>Altitude:</strong> ${altitude.toFixed(2)} km</p>
                    <p><em>Click a highlighted balloon for weather data</em></p>
                </div>
            `);
        }

        marker.addTo(map);
        markers.push(marker);
    }
}

// Handle time slider change
async function handleTimeChange(hoursAgo) {
    currentTimeIndex = hoursAgo;

    const timeDisplay = hoursAgo === 0 ? 'Current (0h)' : `${hoursAgo}h ago`;
    document.getElementById('timeDisplay').textContent = timeDisplay;
    document.getElementById('dataStatus').textContent = 'Loading...';

    const balloonData = await fetchBalloonData(hoursAgo);
    await updateMap(balloonData);
}

// Initialize the application
async function init() {
    initMap();

    // Set up time slider
    const slider = document.getElementById('timeSlider');
    slider.addEventListener('input', (e) => {
        handleTimeChange(parseInt(e.target.value));
    });

    // Load initial data
    await handleTimeChange(0);

    // Auto-refresh current data every 5 minutes
    setInterval(() => {
        if (currentTimeIndex === 0) {
            handleTimeChange(0);
        }
    }, 5 * 60 * 1000);
}

// Start the app when DOM is ready
document.addEventListener('DOMContentLoaded', init);
