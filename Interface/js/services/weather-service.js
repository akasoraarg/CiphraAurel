/**
 * CIPHRA AUREL — WEATHER SERVICE
 * Explicit weather integration adapter (Open-Meteo API, zero fake data).
 * Starts 'unconfigured' until the user explicitly sets a city/coordinates.
 */

const WeatherService = (() => {
    const STORAGE_KEY = 'weather_config';

    const WMO_LABELS = {
        0: 'Despejado',
        1: 'Mayormente despejado',
        2: 'Parcialmente nublado',
        3: 'Nublado',
        45: 'Niebla',
        48: 'Niebla con escarcha',
        51: 'Llovizna leve',
        53: 'Llovizna moderada',
        55: 'Llovizna intensa',
        61: 'Lluvia leve',
        63: 'Lluvia moderada',
        65: 'Lluvia fuerte',
        71: 'Nieve leve',
        80: 'Chaparrones leves',
        81: 'Chaparrones moderados',
        95: 'Tormenta eléctrica'
    };

    let state = {
        status: 'unconfigured', // 'unconfigured' | 'loading' | 'ready' | 'error'
        config: null,           // { city, latitude, longitude }
        data: null,             // { temperature, apparentTemp, windSpeed, humidity, condition, code, updatedAt }
        error: null
    };

    function emit() {
        EventBus.emit('weather:updated', getSnapshot());
    }

    function init() {
        const savedCfg = StorageService.get(STORAGE_KEY, null);
        if (savedCfg && savedCfg.latitude !== undefined && savedCfg.longitude !== undefined) {
            state.config = savedCfg;
            refresh().catch(() => {});
        } else {
            state.status = 'unconfigured';
            emit();
        }
    }

    async function searchCityAndConfigure(cityName) {
        const q = String(cityName || '').trim();
        if (!q) {
            state.status = 'error';
            state.error = 'Ingresá el nombre de una ciudad.';
            emit();
            return getSnapshot();
        }

        state.status = 'loading';
        state.error = null;
        emit();

        try {
            const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=es&format=json`;
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();

            if (!json.results || json.results.length === 0) {
                throw new Error(`No se encontró la ciudad "${q}".`);
            }

            const loc = json.results[0];
            return await configureCoordinates({
                city: `${loc.name}${loc.admin1 ? ', ' + loc.admin1 : ''}`,
                latitude: loc.latitude,
                longitude: loc.longitude
            });
        } catch (err) {
            state.status = 'error';
            state.error = err.message || 'No se pudo consultar Open-Meteo Geocoding.';
            emit();
            return getSnapshot();
        }
    }

    async function configureCoordinates({ city = 'Ubicación manual', latitude, longitude }) {
        const lat = Number(latitude);
        const lon = Number(longitude);
        if (Number.isNaN(lat) || Number.isNaN(lon)) {
            state.status = 'error';
            state.error = 'Coordenadas inválidas.';
            emit();
            return getSnapshot();
        }
        state.config = { city: String(city).trim() || 'Ubicación manual', latitude: lat, longitude: lon };
        StorageService.set(STORAGE_KEY, state.config);
        return await refresh();
    }

    async function refresh() {
        if (!state.config) {
            state.status = 'unconfigured';
            state.data = null;
            emit();
            return getSnapshot();
        }

        state.status = 'loading';
        state.error = null;
        emit();

        try {
            const { latitude, longitude } = state.config;
            const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`;
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();
            const cur = json.current;
            if (!cur) throw new Error('Respuesta sin datos actuales.');

            state.data = {
                temperature: Math.round(cur.temperature_2m * 10) / 10,
                apparentTemp: Math.round(cur.apparent_temperature * 10) / 10,
                humidity: cur.relative_humidity_2m,
                windSpeed: Math.round(cur.wind_speed_10m),
                code: cur.weather_code,
                condition: WMO_LABELS[cur.weather_code] || `Código ${cur.weather_code}`,
                updatedAt: Date.now()
            };
            state.status = 'ready';
            emit();
            return getSnapshot();
        } catch (err) {
            state.status = 'error';
            state.error = err.message || 'Error consultando el servicio de clima.';
            emit();
            return getSnapshot();
        }
    }

    function clearConfig() {
        StorageService.remove(STORAGE_KEY);
        state = {
            status: 'unconfigured',
            config: null,
            data: null,
            error: null
        };
        emit();
        return getSnapshot();
    }

    function getSnapshot() {
        return {
            status: state.status,
            config: state.config ? { ...state.config } : null,
            data: state.data ? { ...state.data } : null,
            error: state.error
        };
    }

    return {
        init,
        searchCityAndConfigure,
        configureCoordinates,
        refresh,
        clearConfig,
        getSnapshot
    };
})();

window.WeatherService = WeatherService;
