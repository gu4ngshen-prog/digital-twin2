
const map = L.map('map').setView([65.371, 143.16], 16);

const baseLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; CartoDB',
    subdomains: 'abcd',
    maxZoom: 19,
    minZoom: 12
}).addTo(map);

let buildingsLayer = null;
let polesLayer = null;
let pipeLayer = null;
let gasLayer = null;

let isPolesVisible = true;
let isPipeVisible = true;
let isGasVisible = true;

let tooltipDiv = null;

function initCustomTooltip() {
    tooltipDiv = document.createElement('div');
    tooltipDiv.className = 'custom-tooltip';
    tooltipDiv.style.display = 'none';
    document.body.appendChild(tooltipDiv);
}

function showTooltip(content, mouseX, mouseY) {
    if (!tooltipDiv) return;
    tooltipDiv.innerHTML = content;
    tooltipDiv.style.display = 'block';
    tooltipDiv.style.left = (mouseX + 18) + 'px';
    tooltipDiv.style.top = (mouseY + 12) + 'px';
    
    const rect = tooltipDiv.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    if (rect.right > viewportWidth) {
        tooltipDiv.style.left = (mouseX - rect.width - 10) + 'px';
    }
    if (rect.bottom > viewportHeight) {
        tooltipDiv.style.top = (mouseY - rect.height - 10) + 'px';
    }
}

function hideTooltip() {
    if (tooltipDiv) {
        tooltipDiv.style.display = 'none';
        tooltipDiv.innerHTML = '';
    }
}

function formatBuildingInfo(properties) {
    let buildingType = properties.BUILDING || "Здание";
    let details = [];
    
    let addr = properties.ADDR_CITY;
    if (addr && addr !== null && addr.trim() !== "") {
        details.push(`📍 Адрес: ${addr}`);
    } else {
        if (properties.NAME && properties.NAME !== null && properties.NAME.trim() !== "") {
            details.push(`📛 Название: ${properties.NAME}`);
        } else {
            details.push(`📍 Адрес: не указан`);
        }
    }
    
    let levels = properties.B_LEVELS;
    if (levels && levels !== null && levels !== "") {
        let floorText = parseInt(levels) === 1 ? "этаж" : "этажа";
        details.push(`🏢 Этажность: ${levels} ${floorText}`);
    } else {
        details.push(`🏢 Этажность: не указана`);
    }
    
    let nameField = properties.NAME;
    if (nameField && nameField !== null && nameField.trim() !== "" && buildingType !== nameField) {
        details.push(`📌 Объект: ${nameField}`);
    }
    
    if (buildingType.toLowerCase() === "нефтебаза") details.push(`⛽ Промышленный объект`);
    if (buildingType.toLowerCase() === "порт") details.push(`⚓ Транспортный узел`);
    if (buildingType.toLowerCase() === "гсм") details.push(`🛢️ Топливный склад`);
    if (buildingType.toLowerCase() === "школа") details.push(`🎓 Учебное заведение`);
    if (buildingType.toLowerCase() === "котельная") details.push(`🔥 Теплоснабжение`);
    
    let html = `<div style="font-weight:600; border-bottom:1px solid rgba(255,255,255,0.3); margin-bottom:6px; padding-bottom:4px;">🏠 ${buildingType}</div>`;
    html += `<div style="font-size:0.8rem; line-height:1.4;">${details.join('<br>')}</div>`;
    return html;
}

const buildingStyle = {
    color: "#2c5e3f",
    weight: 2,
    opacity: 0.9,
    fillColor: "#6aab7a",
    fillOpacity: 0.65,
    smoothFactor: 1
};

const pipeStyle = {
    color: "#1E90FF",
    weight: 3,
    opacity: 0.8,
    smoothFactor: 1
};

const gasStyle = {
    color: "#FF6B35",
    weight: 2.5,
    opacity: 0.8,
    dashArray: "5, 5",
    smoothFactor: 1
};

async function loadBuildings() {
    try {
        const response = await fetch('buildings.geojson');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const buildingsData = await response.json();
        
        function onEachFeature(feature, layer) {
            const props = feature.properties;
            const tooltipContent = formatBuildingInfo(props);
            
            layer.on('mouseover', function(e) {
                layer.setStyle({ weight: 4, fillOpacity: 0.85, color: "#f4a261" });
                showTooltip(tooltipContent, e.originalEvent.clientX, e.originalEvent.clientY);
                if (!L.Browser.ie && !L.Browser.opera) layer.bringToFront();
            });
            
            layer.on('mousemove', function(e) {
                if (tooltipDiv && tooltipDiv.style.display === 'block') {
                    showTooltip(tooltipContent, e.originalEvent.clientX, e.originalEvent.clientY);
                }
            });
            
            layer.on('mouseout', function(e) {
                layer.setStyle({ weight: 2, fillOpacity: 0.65, color: "#2c5e3f" });
                hideTooltip();
            });
        }
        
        buildingsLayer = L.geoJSON(buildingsData, {
            style: buildingStyle,
            onEachFeature: onEachFeature,
            coordsToLatLng: function(coords) {
                return L.latLng(coords[1], coords[0]);
            }
        }).addTo(map);
        
        return buildingsLayer;
    } catch (error) {
        console.error('Ошибка загрузки зданий:', error);
        document.getElementById('loader').innerHTML = 'Ошибка загрузки данных зданий';
        return null;
    }
}

async function loadPoles() {
    try {
        const response = await fetch('poles.geojson');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const polesData = await response.json();
        
        const poleIcon = L.divIcon({
            className: 'pole-marker',
            html: '<div></div>',
            iconSize: [12, 12],
            popupAnchor: [0, -6]
        });
        
        polesLayer = L.geoJSON(polesData, {
            pointToLayer: function(feature, latlng) {
                const marker = L.marker(latlng, { icon: poleIcon });
                
                marker.on('mouseover', function(e) {
                    const poleName = feature.properties.name || 'Столб';
                    showTooltip(`⚡ ${poleName}<br>📍 Электроопора`, e.originalEvent.clientX, e.originalEvent.clientY);
                });
                
                marker.on('mousemove', function(e) {
                    if (tooltipDiv && tooltipDiv.style.display === 'block') {
                        const poleName = feature.properties.name || 'Столб';
                        showTooltip(`⚡ ${poleName}<br>📍 Электроопора`, e.originalEvent.clientX, e.originalEvent.clientY);
                    }
                });
                
                marker.on('mouseout', function() {
                    hideTooltip();
                });
                
                return marker;
            }
        }).addTo(map);
        
        return polesLayer;
    } catch (error) {
        console.error('Ошибка загрузки столбов:', error);
        return null;
    }
}

async function loadPipes() {
    try {
        const response = await fetch('pipe.geojson');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const pipeData = await response.json();
        
        pipeLayer = L.geoJSON(pipeData, {
            style: pipeStyle,
            onEachFeature: function(feature, layer) {
                const props = feature.properties;
                const pipeInfo = props.name || props.type || "Водопровод";
                
                layer.on('mouseover', function(e) {
                    layer.setStyle({ weight: 5, color: "#A0522D" });
                    showTooltip(`🔧 ${pipeInfo}<br>📏 Инженерная сеть`, e.originalEvent.clientX, e.originalEvent.clientY);
                });
                
                layer.on('mousemove', function(e) {
                    if (tooltipDiv && tooltipDiv.style.display === 'block') {
                        showTooltip(`🔧 ${pipeInfo}<br>📏 Инженерная сеть`, e.originalEvent.clientX, e.originalEvent.clientY);
                    }
                });
                
                layer.on('mouseout', function(e) {
                    layer.setStyle(pipeStyle);
                    hideTooltip();
                });
            }
        }).addTo(map);
        
        return pipeLayer;
    } catch (error) {
        console.error('Ошибка загрузки труб:', error);
        return null;
    }
}

async function loadGas() {
    try {
        const response = await fetch('gas.geojson');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const gasData = await response.json();
        
        gasLayer = L.geoJSON(gasData, {
            style: gasStyle,
            onEachFeature: function(feature, layer) {
                const props = feature.properties;
                const gasInfo = props.name || props.type || "Газопровод";
                
                layer.on('mouseover', function(e) {
                    layer.setStyle({ weight: 4, color: "#FF4500", dashArray: null });
                    showTooltip(`🔥 ${gasInfo}<br>📏 Газораспределительная сеть`, e.originalEvent.clientX, e.originalEvent.clientY);
                });
                
                layer.on('mousemove', function(e) {
                    if (tooltipDiv && tooltipDiv.style.display === 'block') {
                        showTooltip(`🔥 ${gasInfo}<br>📏 Газораспределительная сеть`, e.originalEvent.clientX, e.originalEvent.clientY);
                    }
                });
                
                layer.on('mouseout', function(e) {
                    layer.setStyle(gasStyle);
                    hideTooltip();
                });
            }
        }).addTo(map);
        
        return gasLayer;
    } catch (error) {
        console.error('Ошибка загрузки газовых линий:', error);
        return null;
    }
}

function togglePolesLayer() {
    if (polesLayer) {
        if (isPolesVisible) {
            map.removeLayer(polesLayer);
            isPolesVisible = false;
        } else {
            map.addLayer(polesLayer);
            isPolesVisible = true;
        }
        updateLayerCheckboxes();
    }
}

function togglePipeLayer() {
    if (pipeLayer) {
        if (isPipeVisible) {
            map.removeLayer(pipeLayer);
            isPipeVisible = false;
        } else {
            map.addLayer(pipeLayer);
            isPipeVisible = true;
        }
        updateLayerCheckboxes();
    }
}

function toggleGasLayer() {
    if (gasLayer) {
        if (isGasVisible) {
            map.removeLayer(gasLayer);
            isGasVisible = false;
        } else {
            map.addLayer(gasLayer);
            isGasVisible = true;
        }
        updateLayerCheckboxes();
    }
}

function updateLayerCheckboxes() {
    const polesCheckbox = document.getElementById('polesCheckbox');
    const pipeCheckbox = document.getElementById('pipeCheckbox');
    const gasCheckbox = document.getElementById('gasCheckbox');
    
    if (polesCheckbox) polesCheckbox.checked = isPolesVisible;
    if (pipeCheckbox) pipeCheckbox.checked = isPipeVisible;
    if (gasCheckbox) gasCheckbox.checked = isGasVisible;
}

function createLayerControl() {
    const controlDiv = document.createElement('div');
    controlDiv.className = 'layer-control';
    controlDiv.innerHTML = `
        <div class="layer-control-title">📂 Управление слоями</div>
        <div class="layer-control-item">
            <input type="checkbox" id="buildingsCheckbox" checked disabled>
            <label for="buildingsCheckbox">🏠 Архитектура (основной)</label>
        </div>
        <div class="layer-control-item">
            <input type="checkbox" id="polesCheckbox" checked>
            <label for="polesCheckbox">⚡ Столбы (электроопоры)</label>
        </div>
        <div class="layer-control-item">
            <input type="checkbox" id="pipeCheckbox" checked>
            <label for="pipeCheckbox">🔧 Водопроводы</label>
        </div>
        <div class="layer-control-item">
            <input type="checkbox" id="gasCheckbox" checked>
            <label for="gasCheckbox">🔥 Газовые линии</label>
        </div>
    `;
    
    const style = document.createElement('style');
    style.textContent = `
        .layer-control {
            position: absolute;
            top: 20px;
            right: 20px;
            background: rgba(30, 30, 35, 0.95);
            backdrop-filter: blur(10px);
            border-radius: 12px;
            padding: 12px 16px;
            color: white;
            font-family: 'Inter', sans-serif;
            font-size: 0.85rem;
            z-index: 1000;
            box-shadow: 0 4px 15px rgba(0,0,0,0.2);
            border: 1px solid rgba(255,255,255,0.2);
            min-width: 190px;
        }
        
        .layer-control-title {
            font-weight: 600;
            margin-bottom: 10px;
            padding-bottom: 6px;
            border-bottom: 1px solid rgba(255,255,255,0.2);
            font-size: 0.9rem;
        }
        
        .layer-control-item {
            margin: 8px 0;
            display: flex;
            align-items: center;
            gap: 10px;
            cursor: pointer;
        }
        
        .layer-control-item:hover {
            background: rgba(255,255,255,0.1);
            border-radius: 6px;
            padding: 4px 8px;
            margin: 4px -8px;
        }
        
        .layer-control-item input[type="checkbox"] {
            width: 18px;
            height: 18px;
            cursor: pointer;
            accent-color: #6aab7a;
        }
        
        .layer-control-item input[type="checkbox"]:disabled {
            opacity: 0.6;
            cursor: not-allowed;
        }
        
        .layer-control-item label {
            cursor: pointer;
            user-select: none;
        }
        
        .layer-control-item label:has(+ input:disabled) {
            opacity: 0.6;
            cursor: not-allowed;
        }
        
        @media (max-width: 600px) {
            .layer-control {
                top: 80px;
                right: 10px;
                padding: 8px 12px;
                font-size: 0.75rem;
                min-width: 150px;
            }
        }
    `;
    document.head.appendChild(style);
    
    const container = document.querySelector('.map-container');
    container.appendChild(controlDiv);
    
    const polesCheckbox = document.getElementById('polesCheckbox');
    const pipeCheckbox = document.getElementById('pipeCheckbox');
    const gasCheckbox = document.getElementById('gasCheckbox');
    
    if (polesCheckbox) {
        polesCheckbox.addEventListener('change', function(e) {
            if (e.target.checked) {
                if (polesLayer && !isPolesVisible) {
                    map.addLayer(polesLayer);
                    isPolesVisible = true;
                }
            } else {
                if (polesLayer && isPolesVisible) {
                    map.removeLayer(polesLayer);
                    isPolesVisible = false;
                }
            }
        });
    }
    
    if (pipeCheckbox) {
        pipeCheckbox.addEventListener('change', function(e) {
            if (e.target.checked) {
                if (pipeLayer && !isPipeVisible) {
                    map.addLayer(pipeLayer);
                    isPipeVisible = true;
                }
            } else {
                if (pipeLayer && isPipeVisible) {
                    map.removeLayer(pipeLayer);
                    isPipeVisible = false;
                }
            }
        });
    }
    
    if (gasCheckbox) {
        gasCheckbox.addEventListener('change', function(e) {
            if (e.target.checked) {
                if (gasLayer && !isGasVisible) {
                    map.addLayer(gasLayer);
                    isGasVisible = true;
                }
            } else {
                if (gasLayer && isGasVisible) {
                    map.removeLayer(gasLayer);
                    isGasVisible = false;
                }
            }
        });
    }
}

async function loadAllData() {
    const loader = document.getElementById('loader');
    loader.style.display = 'block';
    loader.innerHTML = 'Загрузка данных зданий, столбов, труб и газовых линий...';
    
    try {
        const [buildings, poles, pipes, gas] = await Promise.all([
            loadBuildings(),
            loadPoles(),
            loadPipes(),
            loadGas()
        ]);
        
        if (buildingsLayer && buildingsLayer.getBounds().isValid()) {
            map.fitBounds(buildingsLayer.getBounds().pad(0.1));
        }
        
        createLayerControl();
        
        loader.style.display = 'none';
        
        L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(map);
        
        console.log('Все данные успешно загружены');
        
    } catch (error) {
        console.error('Ошибка загрузки данных:', error);
        loader.innerHTML = 'Ошибка загрузки данных. Проверьте наличие файлов: buildings.geojson, poles.geojson, pipe.geojson, gas.geojson';
        setTimeout(() => {
            loader.style.display = 'none';
        }, 5000);
    }
}

initCustomTooltip();
loadAllData();

window.addEventListener('resize', () => { hideTooltip(); });