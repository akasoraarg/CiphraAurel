/**
 * CIPHRA AUREL — WEATHER VIEW
 * Honest Open-Meteo integration (no API key needed, zero invented data).
 */

const WeatherView = (() => {
    function render(container) {
        const w = WeatherService.getSnapshot();

        container.innerHTML = `
            <div class="aurel-card single-focus">
                <div class="card-head">
                    <span class="card-title">CLIMA — OPEN-METEO</span>
                    <span class="card-tag">${w.status.toUpperCase()}</span>
                </div>

                ${w.status === 'ready' && w.data && w.config
                    ? `<div class="weather-hero">
                        <div class="w-big">${w.data.temperature}°C</div>
                        <div class="w-city">${AurelUtils.escapeHtml(w.config.city)}</div>
                        <div class="w-cond">${AurelUtils.escapeHtml(w.data.condition)}</div>
                        <div class="status-strip">
                            <span>SENSACIÓN: <b>${w.data.apparentTemp}°C</b></span>
                            <span>HUMEDAD: <b>${w.data.humidity}%</b></span>
                            <span>VIENTO: <b>${w.data.windSpeed} km/h</b></span>
                        </div>
                        <div class="controls-row">
                            <button class="btn-accent" id="w-refresh">ACTUALIZAR</button>
                            <button class="btn-ghost" id="w-clear">DESCONECTAR</button>
                        </div>
                    </div>`
                    : `<div class="empty-msg">
                        ${w.status === 'loading'
                            ? 'Consultando Open-Meteo…'
                            : w.status === 'error'
                                ? `Error: ${AurelUtils.escapeHtml(w.error)}`
                                : 'Integración lista pero no configurada. Buscá tu ciudad para consultar datos reales en Open-Meteo.'}
                    </div>`
                }

                <form class="inline-add-form" id="w-city-form">
                    <input type="text" name="city" placeholder="Ej: Buenos Aires, Córdoba, Madrid..." required />
                    <button type="submit" class="btn-accent">CONECTAR CIUDAD</button>
                </form>
            </div>
        `;

        container.querySelector('#w-refresh')?.addEventListener('click', () => WeatherService.refresh());
        container.querySelector('#w-clear')?.addEventListener('click', () => WeatherService.clearConfig());
        container.querySelector('#w-city-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const city = new FormData(e.target).get('city');
            WeatherService.searchCityAndConfigure(city);
        });
    }

    return { render };
})();

window.WeatherView = WeatherView;
